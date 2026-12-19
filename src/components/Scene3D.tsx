import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Grid, OrbitControls, PointerLockControls, useGLTF } from '@react-three/drei';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  Camera,
  Compass,
  Footprints,
  Maximize2,
  RotateCcw,
  Eye,
  EyeOff,
  Sparkles,
  X,
  Armchair,
  Trash2,
} from 'lucide-react';
import { AssetEntry, PbrMaps } from '../types/assets';
import {
  FloorPlanProject,
  Opening,
  Room,
  SceneObject,
  SelectedElement,
  Wall,
} from '../types/floorplan';
import {
  buildWallBlocks,
  distancePointToSegment,
  kelvinToHex,
  polygonCentroid,
  projectBounds,
  wallAngle,
  wallLength,
} from '../utils/geometry';
import { createWorldAlignedBoxGeometry, loadPbrMapSet } from '../utils/pbrMaterials';

export type CameraPreset = 'isometric' | 'top' | 'front' | 'reset';

interface Scene3DProps {
  project: FloorPlanProject;
  assetById: Map<string, AssetEntry>;
  selected: SelectedElement;
  onSelect: (sel: SelectedElement) => void;
  onToggleCeiling: () => void;
  onToggleHdriBackdrop?: () => void;
  onPlaceFurniture?: () => void;
  onRemoveAllFurniture?: () => void;
}

class ModelErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

/**
 * Loads a cached PBR texture set asynchronously without StrictMode premature disposal.
 */
function useAsyncPbrMaps(maps?: PbrMaps) {
  const [loaded, setLoaded] = useState<{
    map: THREE.Texture;
    normalMap?: THREE.Texture;
    roughnessMap?: THREE.Texture;
    aoMap?: THREE.Texture;
  } | null>(null);

  useEffect(() => {
    let active = true;
    if (!maps?.map) {
      setLoaded(null);
      return;
    }
    loadPbrMapSet(maps)
      .then((res) => {
        if (active) setLoaded(res);
      })
      .catch(() => {
        if (active) setLoaded(null);
      });
    return () => {
      active = false;
    };
  }, [maps]);

  return loaded;
}

const CachedPbrMaterial: React.FC<{
  asset?: AssetEntry;
  fallbackColor: string;
  roughness?: number;
  envMapIntensity?: number;
  normalScale?: number;
  aoMapIntensity?: number;
}> = ({
  asset,
  fallbackColor,
  roughness = 0.78,
  envMapIntensity = 0.9,
  normalScale = 0.75,
  aoMapIntensity = 0.65,
}) => {
  const maps = useAsyncPbrMaps(asset?.maps);

  if (!maps) {
    return (
      <meshStandardMaterial
        color={fallbackColor}
        roughness={roughness}
        envMapIntensity={envMapIntensity}
      />
    );
  }

  return (
    <meshStandardMaterial
      map={maps.map}
      normalMap={maps.normalMap}
      normalScale={maps.normalMap ? new THREE.Vector2(normalScale, normalScale) : undefined}
      roughnessMap={maps.roughnessMap}
      aoMap={maps.aoMap}
      aoMapIntensity={aoMapIntensity}
      roughness={maps.roughnessMap ? 0.95 : roughness}
      envMapIntensity={envMapIntensity}
    />
  );
};

const RoomMesh: React.FC<{
  room: Room;
  floorThickness: number;
  showCeiling: boolean;
  wallHeight: number;
  materialAsset?: AssetEntry;
  selected: boolean;
  onSelect: () => void;
}> = ({ room, floorThickness, showCeiling, wallHeight, materialAsset, selected, onSelect }) => {
  const geometry = useMemo(() => {
    if (room.polygon.length < 3) return null;
    const shape = new THREE.Shape();
    room.polygon.forEach(([x, z], idx) => {
      if (idx === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: floorThickness,
      bevelEnabled: false,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -floorThickness, 0);

    // Apply proper UV mapping for floor textures
    // Use world-space UVs so textures are consistent across rooms
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    if (pos && uv) {
      // UV scale of 1 means 1 meter = 1 texture tile
      // Use 0.5 for more reasonable tiling (2m per tile)
      const uvScale = 0.5;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, pos.getX(i) * uvScale, pos.getZ(i) * uvScale);
      }
      uv.needsUpdate = true;
      geo.setAttribute('uv2', uv.clone());
    }
    return geo;
  }, [room.polygon, floorThickness]);

  useEffect(() => {
    return () => {
      geometry?.dispose();
    };
  }, [geometry]);

  if (!geometry) return null;

  return (
    <group>
      <mesh
        geometry={geometry}
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <CachedPbrMaterial
          asset={materialAsset}
          fallbackColor={selected ? '#cbd5e1' : '#d8cfc2'}
          roughness={0.62}
          envMapIntensity={1.05}
          normalScale={0.85}
        />
      </mesh>
      {selected && (
        <mesh geometry={geometry} position={[0, 0.005, 0]}>
          <meshBasicMaterial color="#2563eb" wireframe transparent opacity={0.35} />
        </mesh>
      )}
      {showCeiling && (
        <mesh geometry={geometry} position={[0, wallHeight + floorThickness, 0]} receiveShadow>
          <meshStandardMaterial color="#f5f3ee" roughness={0.9} envMapIntensity={0.6} />
        </mesh>
      )}
    </group>
  );
};

const WallBlockMesh: React.FC<{
  width: number;
  height: number;
  depth: number;
  localX: number;
  localY: number;
  materialAsset?: AssetEntry;
  selected: boolean;
  onSelect: () => void;
}> = ({ width, height, depth, localX, localY, materialAsset, selected, onSelect }) => {
  // Create box geometry centered at origin with world-aligned UVs
  const geometry = useMemo(
    () => createWorldAlignedBoxGeometry(width, height, depth, 0, 0, 0.42),
    [width, height, depth],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const isTexturedAccent =
    materialAsset?.subcategory === 'brick' ||
    materialAsset?.subcategory === 'concrete' ||
    materialAsset?.subcategory === 'wood' ||
    materialAsset?.subcategory === 'stone';

  return (
    <mesh
      geometry={geometry}
      position={[localX, localY, 0]}
      castShadow
      receiveShadow
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      <CachedPbrMaterial
        asset={materialAsset}
        fallbackColor={selected ? '#bfdbfe' : '#ebe7de'}
        roughness={isTexturedAccent ? 0.9 : 0.84}
        envMapIntensity={0.85}
        normalScale={isTexturedAccent ? 0.98 : 0.6}
      />
      {selected && (
        <lineSegments>
          <edgesGeometry
            args={[new THREE.BoxGeometry(width + 0.006, height + 0.006, depth + 0.006)]}
          />
          <lineBasicMaterial color="#2563eb" />
        </lineSegments>
      )}
    </mesh>
  );
};

/**
 * Architectural framed window assembly with deep sill, mullions, and HDRI-reflective glass.
 */
const ArchitecturalWindowAssembly: React.FC<{
  assetId: string;
  width: number;
  height: number;
  wallThickness: number;
  selected: boolean;
}> = ({ assetId, width, height, wallThickness, selected }) => {
  const isPicture = assetId === 'window-wide-4m';
  const frameColor = isPicture ? '#2b303a' : '#f3f1eb';
  const sillColor = isPicture ? '#b68d5e' : '#e7e2d8';
  const frameT = isPicture ? 0.045 : 0.055;
  const frameD = wallThickness * 0.72;
  const panes = isPicture ? 3 : 2;
  const innerW = Math.max(0.2, width - frameT * 2);
  const innerH = Math.max(0.2, height - frameT * 2);

  return (
    <group>
      {/* Top & bottom frame rails */}
      <mesh position={[0, height - frameT / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, frameT, frameD]} />
        <meshStandardMaterial color={frameColor} roughness={0.42} metalness={isPicture ? 0.55 : 0.05} envMapIntensity={1.1} />
      </mesh>
      <mesh position={[0, frameT / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, frameT, frameD]} />
        <meshStandardMaterial color={frameColor} roughness={0.42} metalness={isPicture ? 0.55 : 0.05} envMapIntensity={1.1} />
      </mesh>

      {/* Left & right jambs */}
      <mesh position={[-width / 2 + frameT / 2, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[frameT, innerH, frameD]} />
        <meshStandardMaterial color={frameColor} roughness={0.42} metalness={isPicture ? 0.55 : 0.05} envMapIntensity={1.1} />
      </mesh>
      <mesh position={[width / 2 - frameT / 2, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[frameT, innerH, frameD]} />
        <meshStandardMaterial color={frameColor} roughness={0.42} metalness={isPicture ? 0.55 : 0.05} envMapIntensity={1.1} />
      </mesh>

      {/* Vertical mullions */}
      {Array.from({ length: panes - 1 }).map((_, idx) => {
        const mx = -innerW / 2 + (innerW / panes) * (idx + 1);
        return (
          <mesh key={idx} position={[mx, height / 2, 0]} castShadow>
            <boxGeometry args={[0.032, innerH, frameD * 0.75]} />
            <meshStandardMaterial color={frameColor} roughness={0.4} metalness={isPicture ? 0.55 : 0.05} envMapIntensity={1.1} />
          </mesh>
        );
      })}

      {/* Projecting window sill */}
      <mesh position={[0, -0.012, 0]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.08, 0.036, wallThickness + 0.07]} />
        <meshStandardMaterial color={sillColor} roughness={0.48} envMapIntensity={0.95} />
      </mesh>

      {/* Physical HDRI-reflective glass */}
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[innerW, innerH, 0.016]} />
        <meshPhysicalMaterial
          color={selected ? '#bfdbfe' : '#e0f2fe'}
          transparent
          opacity={0.32}
          roughness={0.04}
          metalness={0.12}
          reflectivity={0.95}
          clearcoat={1}
          clearcoatRoughness={0.04}
          envMapIntensity={2.2}
        />
      </mesh>

      {selected && (
        <mesh position={[0, height / 2, 0]}>
          <boxGeometry args={[width + 0.04, height + 0.04, wallThickness + 0.08]} />
          <meshBasicMaterial color="#2563eb" wireframe transparent opacity={0.65} />
        </mesh>
      )}
    </group>
  );
};

const BayWindowAssembly: React.FC<{
  url: string;
  width: number;
  height: number;
  depth: number;
  selected: boolean;
}> = ({ url, width, height, depth, selected }) => {
  const gltf = useGLTF(url);

  const { scene, scaleVec, offsetVec } = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
        const matName = !Array.isArray(m.material) ? m.material?.name?.toLowerCase() || '' : '';
        if (matName.includes('glass')) {
          m.material = new THREE.MeshPhysicalMaterial({
            color: '#dbeafe',
            transparent: true,
            opacity: 0.34,
            roughness: 0.05,
            metalness: 0.1,
            clearcoat: 1,
            envMapIntensity: 2.2,
          });
        } else if (!Array.isArray(m.material) && m.material && 'envMapIntensity' in m.material) {
          (m.material as THREE.MeshStandardMaterial).envMapIntensity = 1.05;
        }
      }
    });
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const sx = size.x > 0.01 ? width / size.x : 1;
    const sy = size.y > 0.01 ? height / size.y : 1;
    const sz = size.z > 0.01 ? Math.min((depth * 2.2) / size.z, 1.1) : 1;

    return {
      scene: cloned,
      scaleVec: [sx, sy, sz] as [number, number, number],
      offsetVec: [-center.x * sx, -box.min.y * sy, -center.z * sz] as [number, number, number],
    };
  }, [gltf.scene, width, height, depth]);

  return (
    <group>
      <primitive object={scene} position={offsetVec} scale={scaleVec} />
      {selected && (
        <mesh position={[0, height / 2, 0]}>
          <boxGeometry args={[width + 0.04, height + 0.04, depth + 0.08]} />
          <meshBasicMaterial color="#2563eb" wireframe transparent opacity={0.65} />
        </mesh>
      )}
    </group>
  );
};

const NormalizedDoorModel: React.FC<{
  url: string;
  width: number;
  height: number;
  depth: number;
  selected: boolean;
}> = ({ url, width, height, depth, selected }) => {
  const gltf = useGLTF(url);

  const { scene, scaleVec, offsetVec } = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
        if (!Array.isArray(m.material) && m.material && 'envMapIntensity' in m.material) {
          (m.material as THREE.MeshStandardMaterial).envMapIntensity = 1.0;
        }
      }
    });
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const sx = size.x > 0.01 ? width / size.x : 1;
    const sy = size.y > 0.01 ? height / size.y : 1;
    const sz = size.z > 0.01 ? Math.min(depth / size.z, 1.35) : 1;

    return {
      scene: cloned,
      scaleVec: [sx, sy, sz] as [number, number, number],
      offsetVec: [-center.x * sx, -box.min.y * sy, -center.z * sz] as [number, number, number],
    };
  }, [gltf.scene, width, height, depth]);

  return (
    <group>
      {/* Subtle architectural door casing */}
      <mesh position={[-width / 2 + 0.02, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.04, height, depth + 0.03]} />
        <meshStandardMaterial color="#e6e1d7" roughness={0.55} envMapIntensity={0.85} />
      </mesh>
      <mesh position={[width / 2 - 0.02, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.04, height, depth + 0.03]} />
        <meshStandardMaterial color="#e6e1d7" roughness={0.55} envMapIntensity={0.85} />
      </mesh>
      <mesh position={[0, height - 0.02, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, 0.04, depth + 0.03]} />
        <meshStandardMaterial color="#e6e1d7" roughness={0.55} envMapIntensity={0.85} />
      </mesh>

      <primitive object={scene} position={offsetVec} scale={scaleVec} />

      {selected && (
        <mesh position={[0, height / 2, 0]}>
          <boxGeometry args={[width + 0.04, height + 0.04, depth + 0.06]} />
          <meshBasicMaterial color="#2563eb" wireframe transparent opacity={0.65} />
        </mesh>
      )}
    </group>
  );
};

const WallMesh: React.FC<{
  wall: Wall;
  openings: Opening[];
  materialAsset?: AssetEntry;
  assetById: Map<string, AssetEntry>;
  selectedId: string | null;
  selectedKind: 'wall' | 'opening' | null;
  onSelectWall: () => void;
  onSelectOpening: (id: string) => void;
}> = ({
  wall,
  openings,
  materialAsset,
  assetById,
  selectedId,
  selectedKind,
  onSelectWall,
  onSelectOpening,
}) => {
  const len = wallLength(wall);
  const angle = wallAngle(wall);
  const blocks = useMemo(() => buildWallBlocks(wall, openings), [wall, openings]);
  const wallOpenings = useMemo(
    () => openings.filter((o) => o.wallId === wall.id),
    [openings, wall.id],
  );
  const isWallSelected = selectedKind === 'wall' && selectedId === wall.id;

  // Baseboard spans along floor-touching blocks (sills or full-height segments)
  const baseboardSpans = useMemo(
    () => blocks.filter((b) => b.localY - b.height / 2 < 0.05 && b.width > 0.12),
    [blocks],
  );
  const darkBaseboard =
    materialAsset?.subcategory === 'brick' ||
    materialAsset?.subcategory === 'concrete' ||
    materialAsset?.id.includes('dark') ||
    materialAsset?.id.includes('black') ||
    materialAsset?.id.includes('blue');
  const baseboardColor = darkBaseboard ? '#3b3733' : '#f0ede6';

  if (len < 0.05) return null;

  return (
    <group position={[wall.start[0], 0, wall.start[1]]} rotation={[0, -angle, 0]}>
      {blocks.map((b, idx) => (
        <WallBlockMesh
          key={idx}
          width={b.width}
          height={b.height}
          depth={wall.thickness}
          localX={b.localX}
          localY={b.localY}
          materialAsset={materialAsset}
          selected={isWallSelected}
          onSelect={onSelectWall}
        />
      ))}

      {/* Subtle architectural baseboard trim along floor-touching wall runs */}
      {baseboardSpans.map((b, idx) => (
        <mesh key={`bb-${idx}`} position={[b.localX, 0.04, 0]} receiveShadow>
          <boxGeometry args={[b.width, 0.08, wall.thickness + 0.018]} />
          <meshStandardMaterial color={baseboardColor} roughness={0.52} envMapIntensity={0.85} />
        </mesh>
      ))}

      {/* Door & Window Assemblies */}
      {wallOpenings.map((op) => {
        const asset = assetById.get(op.assetId);
        const isOpSelected = selectedKind === 'opening' && selectedId === op.id;
        const cx = op.offset + op.width / 2;
        const cy = op.sillHeight;

        return (
          <group
            key={op.id}
            position={[cx, cy, 0]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectOpening(op.id);
            }}
          >
            {op.type === 'window' ? (
              op.assetId === 'window-bay' && asset?.path ? (
                <ModelErrorBoundary
                  fallback={
                    <ArchitecturalWindowAssembly
                      assetId={op.assetId}
                      width={op.width}
                      height={op.height}
                      wallThickness={wall.thickness}
                      selected={isOpSelected}
                    />
                  }
                >
                  <Suspense
                    fallback={
                      <ArchitecturalWindowAssembly
                        assetId={op.assetId}
                        width={op.width}
                        height={op.height}
                        wallThickness={wall.thickness}
                        selected={isOpSelected}
                      />
                    }
                  >
                    <BayWindowAssembly
                      url={asset.path}
                      width={op.width}
                      height={op.height}
                      depth={wall.thickness}
                      selected={isOpSelected}
                    />
                  </Suspense>
                </ModelErrorBoundary>
              ) : (
                <ArchitecturalWindowAssembly
                  assetId={op.assetId}
                  width={op.width}
                  height={op.height}
                  wallThickness={wall.thickness}
                  selected={isOpSelected}
                />
              )
            ) : asset?.path ? (
              <ModelErrorBoundary
                fallback={
                  <mesh position={[0, op.height / 2, 0]} castShadow receiveShadow>
                    <boxGeometry args={[op.width - 0.04, op.height - 0.02, 0.05]} />
                    <meshStandardMaterial color="#8b5e3c" roughness={0.65} />
                  </mesh>
                }
              >
                <Suspense
                  fallback={
                    <mesh position={[0, op.height / 2, 0]} castShadow receiveShadow>
                      <boxGeometry args={[op.width - 0.04, op.height - 0.02, 0.05]} />
                      <meshStandardMaterial color="#8b5e3c" roughness={0.65} />
                    </mesh>
                  }
                >
                  <NormalizedDoorModel
                    url={asset.path}
                    width={op.width}
                    height={op.height}
                    depth={Math.max(0.08, wall.thickness * 0.85)}
                    selected={isOpSelected}
                  />
                </Suspense>
              </ModelErrorBoundary>
            ) : null}
          </group>
        );
      })}
    </group>
  );
};

const FurnitureObjectMesh: React.FC<{
  obj: SceneObject;
  asset?: AssetEntry;
  selected: boolean;
  onSelect: () => void;
}> = ({ obj, asset, selected, onSelect }) => {
  const fallbackBox = (
    <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
      <boxGeometry args={[0.8, 0.8, 0.8]} />
      <meshStandardMaterial color={selected ? '#60a5fa' : '#94a3b8'} roughness={0.7} />
    </mesh>
  );

  return (
    <group
      position={obj.position}
      rotation={obj.rotation}
      scale={obj.scale}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {asset?.path ? (
        <ModelErrorBoundary fallback={fallbackBox}>
          <Suspense fallback={fallbackBox}>
            <NormalizedFurnitureModel
              url={asset.path}
              colorTint={obj.colorTint}
              selected={selected}
            />
          </Suspense>
        </ModelErrorBoundary>
      ) : (
        fallbackBox
      )}
    </group>
  );
};

const NormalizedFurnitureModel: React.FC<{
  url: string;
  colorTint?: string | null;
  selected: boolean;
}> = ({ url, colorTint, selected }) => {
  const gltf = useGLTF(url);

  const { scene, offset, size } = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const applyMaterialTuning = (m: THREE.Material) => {
          if ('envMapIntensity' in m) {
            (m as THREE.MeshStandardMaterial).envMapIntensity = 1.1;
          }
          if (colorTint && 'color' in m && m.color instanceof THREE.Color) {
            m.color.lerp(new THREE.Color(colorTint), 0.55);
          }
        };
        if (mesh.material) {
          const mat = Array.isArray(mesh.material)
            ? mesh.material.map((m) => m.clone())
            : mesh.material.clone();
          if (Array.isArray(mat)) mat.forEach(applyMaterialTuning);
          else applyMaterialTuning(mat);
          mesh.material = mat;
        }
      }
    });

    const box = new THREE.Box3().setFromObject(cloned);
    const sz = new THREE.Vector3();
    const ctr = new THREE.Vector3();
    box.getSize(sz);
    box.getCenter(ctr);

    return {
      scene: cloned,
      offset: [-ctr.x, -box.min.y, -ctr.z] as [number, number, number],
      size: sz,
    };
  }, [gltf.scene, colorTint]);

  return (
    <group>
      <primitive object={scene} position={offset} />
      {selected && (
        <mesh position={[0, Math.max(0.2, size.y / 2), 0]}>
          <boxGeometry
            args={[
              Math.max(0.3, size.x + 0.06),
              Math.max(0.3, size.y + 0.04),
              Math.max(0.3, size.z + 0.06),
            ]}
          />
          <meshBasicMaterial color="#2563eb" wireframe transparent opacity={0.65} />
        </mesh>
      )}
    </group>
  );
};

/**
 * Directly compiles the local 1K .hdr file via PMREMGenerator and binds it to
 * scene.environment (and optionally scene.background with blur) so HDRI IBL and
 * reflections work visibly and reliably offline.
 */
const LocalHdriEnvironment: React.FC<{
  url?: string;
  intensity: number;
  showBackdrop: boolean;
}> = ({ url, intensity, showBackdrop }) => {
  const { gl, scene } = useThree();
  const envTargetRef = useRef<THREE.WebGLRenderTarget | null>(null);
  const pmremRef = useRef<THREE.PMREMGenerator | null>(null);

  useEffect(() => {
    if (!url) {
      scene.environment = null;
      scene.background = new THREE.Color('#E3DFD6');
      return;
    }

    let cancelled = false;
    
    // Create PMREMGenerator once
    if (!pmremRef.current) {
      pmremRef.current = new THREE.PMREMGenerator(gl);
      pmremRef.current.compileEquirectangularShader();
    }
    const pmrem = pmremRef.current;

    const loader = new RGBELoader();
    loader.load(
      url,
      (hdrTex) => {
        if (cancelled) {
          hdrTex.dispose();
          return;
        }
        hdrTex.mapping = THREE.EquirectangularReflectionMapping;
        const nextTarget = pmrem.fromEquirectangular(hdrTex);
        hdrTex.dispose();

        // Dispose previous target
        if (envTargetRef.current) {
          envTargetRef.current.dispose();
        }
        envTargetRef.current = nextTarget;

        scene.environment = nextTarget.texture;
        scene.environmentIntensity = intensity;
        if (showBackdrop) {
          scene.background = nextTarget.texture;
          scene.backgroundBlurriness = 0.72;
          scene.backgroundIntensity = 0.78;
        } else {
          scene.background = new THREE.Color('#E3DFD6');
        }
      },
      undefined,
      (err) => {
        console.warn('Failed to load HDRI:', url, err);
        scene.background = new THREE.Color('#E3DFD6');
      },
    );

    return () => {
      cancelled = true;
    };
  }, [gl, scene, url, intensity, showBackdrop]);

  // Update intensity and backdrop without reloading HDRI
  useEffect(() => {
    if (envTargetRef.current) {
      scene.environmentIntensity = intensity;
      if (showBackdrop) {
        scene.background = envTargetRef.current.texture;
        scene.backgroundBlurriness = 0.72;
        scene.backgroundIntensity = 0.78;
      } else {
        scene.background = new THREE.Color('#E3DFD6');
      }
    }
  }, [intensity, showBackdrop, scene]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (envTargetRef.current) {
        envTargetRef.current.dispose();
        envTargetRef.current = null;
      }
      if (pmremRef.current) {
        pmremRef.current.dispose();
        pmremRef.current = null;
      }
    };
  }, []);

  return null;
};

const WalkthroughController: React.FC<{
  active: boolean;
  walls: Wall[];
  openings: Opening[];
  startCenter: [number, number];
}> = ({ active, walls, openings, startCenter }) => {
  const { camera } = useThree();
  const keys = useRef<Record<string, boolean>>({});
  const forward = useRef(new THREE.Vector3());
  const right = useRef(new THREE.Vector3());
  const velocity = useRef(new THREE.Vector3());

  useEffect(() => {
    if (!active) return;
    // Position camera at eye level (1.62m is average eye height)
    camera.position.set(startCenter[0], 1.62, startCenter[1]);
    camera.lookAt(startCenter[0] + 1, 1.58, startCenter[1]);
  }, [active, camera, startCenter]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keys.current[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.current[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useFrame((_, delta) => {
    if (!active) return;
    const dt = Math.min(delta, 0.05);
    // Walking speed: 2.5 m/s, sprint: 4.2 m/s
    const speed = keys.current['ShiftLeft'] ? 4.2 : 2.5;

    // Turn with Q/E keys
    if (keys.current['KeyQ']) camera.rotation.y += 1.6 * dt;
    if (keys.current['KeyE']) camera.rotation.y -= 1.6 * dt;

    // Get camera forward direction (flattened to XZ plane)
    camera.getWorldDirection(forward.current);
    forward.current.y = 0;
    forward.current.normalize();
    right.current.crossVectors(forward.current, camera.up).normalize();

    // Calculate movement
    velocity.current.set(0, 0, 0);
    if (keys.current['KeyW'] || keys.current['ArrowUp']) velocity.current.add(forward.current);
    if (keys.current['KeyS'] || keys.current['ArrowDown']) velocity.current.sub(forward.current);
    if (keys.current['KeyD'] || keys.current['ArrowRight']) velocity.current.add(right.current);
    if (keys.current['KeyA'] || keys.current['ArrowLeft']) velocity.current.sub(right.current);

    if (velocity.current.lengthSq() > 0) {
      velocity.current.normalize().multiplyScalar(speed * dt);
      const nextX = camera.position.x + velocity.current.x;
      const nextZ = camera.position.z + velocity.current.z;

      // Collision detection: check against each wall
      let blocked = false;
      for (const w of walls) {
        const hit = distancePointToSegment([nextX, nextZ], w.start, w.end);
        // Player radius + half wall thickness for collision
        const playerRadius = 0.25;
        const collisionDist = w.thickness * 0.5 + playerRadius;
        
        if (hit.dist < collisionDist) {
          const len = wallLength(w);
          const posAlong = hit.t * len;
          
          // Check if we're inside a doorway (can pass through)
          const insideDoor = openings.some(
            (op) =>
              op.wallId === w.id &&
              op.type === 'door' &&
              posAlong >= op.offset + 0.15 &&
              posAlong <= op.offset + op.width - 0.15,
          );
          
          if (!insideDoor) {
            blocked = true;
            break;
          }
        }
      }
      
      if (!blocked) {
        camera.position.x = nextX;
        camera.position.z = nextZ;
      }
    }
    // Lock eye height
    camera.position.y = 1.62;
  });

  return active ? <PointerLockControls /> : null;
};

const CameraRig: React.FC<{
  presetTrigger: { preset: CameraPreset; seq: number };
  bounds: ReturnType<typeof projectBounds>;
  projectId: string;
  focalLengthMm: number;
  walkthrough: boolean;
}> = ({ presetTrigger, bounds, projectId, focalLengthMm, walkthrough }) => {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);

  // Update focal length and far plane when bounds change
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.setFocalLength(focalLengthMm);
      camera.far = Math.max(180, bounds.span * 12);
      camera.updateProjectionMatrix();
    }
  }, [camera, focalLengthMm, bounds.span]);

  // Position camera based on preset
  useEffect(() => {
    if (walkthrough) return;
    const { centerX, centerZ, span } = bounds;
    const controls = controlsRef.current;

    // Calculate camera positions based on preset
    let camX: number, camY: number, camZ: number;
    
    if (presetTrigger.preset === 'top') {
      // Top-down view: camera directly above, looking down
      camX = centerX;
      camY = Math.max(8, span * 1.2);
      camZ = centerZ + 0.01; // Slight offset to avoid singularities
    } else if (presetTrigger.preset === 'front') {
      // Front view: camera in front of the scene
      camX = centerX;
      camY = Math.max(2.5, span * 0.35);
      camZ = centerZ + Math.max(6, span * 0.9);
    } else {
      // Isometric/default view: camera at 45-degree angle
      camX = centerX + Math.max(5.0, span * 0.7);
      camY = Math.max(4.5, span * 0.6);
      camZ = centerZ + Math.max(5.0, span * 0.7);
    }

    camera.position.set(camX, camY, camZ);

    // Set orbit controls target
    if (controls) {
      controls.target.set(centerX, 0.85, centerZ);
      controls.update();
    } else {
      camera.lookAt(centerX, 0.85, centerZ);
    }
  }, [presetTrigger, bounds, projectId, camera, walkthrough]);

  if (walkthrough) return null;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={1.2}
      maxDistance={Math.max(60, bounds.span * 5)}
      maxPolarAngle={Math.PI / 2 - 0.02}
    />
  );
};

const SceneSunLight: React.FC<{
  bounds: ReturnType<typeof projectBounds>;
  intensity: number;
  color: string;
  shadowsEnabled: boolean;
}> = ({ bounds, intensity, color, shadowsEnabled }) => {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const shadowHalf = Math.max(12, bounds.span * 0.82);

  useEffect(() => {
    const light = lightRef.current;
    if (!light) return;
    light.target.position.set(bounds.centerX, 0, bounds.centerZ);
    light.target.updateMatrixWorld();
    light.shadow.camera.left = -shadowHalf;
    light.shadow.camera.right = shadowHalf;
    light.shadow.camera.top = shadowHalf;
    light.shadow.camera.bottom = -shadowHalf;
    light.shadow.camera.far = Math.max(50, bounds.span * 3.5);
    light.shadow.camera.updateProjectionMatrix();
  }, [bounds.centerX, bounds.centerZ, bounds.span, shadowHalf]);

  return (
    <directionalLight
      ref={lightRef}
      position={[
        bounds.centerX + Math.max(9, bounds.span * 0.95),
        Math.max(12, bounds.span * 1.15),
        bounds.centerZ + Math.max(7, bounds.span * 0.75),
      ]}
      intensity={intensity}
      color={color}
      castShadow={shadowsEnabled}
      shadow-mapSize-width={2048}
      shadow-mapSize-height={2048}
      shadow-camera-near={1}
      shadow-camera-far={Math.max(50, bounds.span * 3.5)}
      shadow-camera-left={-shadowHalf}
      shadow-camera-right={shadowHalf}
      shadow-camera-top={shadowHalf}
      shadow-camera-bottom={-shadowHalf}
      shadow-normalBias={0.02}
    />
  );
};

export const Scene3D: React.FC<Scene3DProps> = ({
  project,
  assetById,
  selected,
  onSelect,
  onToggleCeiling,
  onToggleHdriBackdrop,
  onPlaceFurniture,
  onRemoveAllFurniture,
}) => {
  const [walkthrough, setWalkthrough] = useState(false);
  const [focalLengthMm, setFocalLengthMm] = useState(18);
  const [presetTrigger, setPresetTrigger] = useState<{ preset: CameraPreset; seq: number }>({
    preset: 'isometric',
    seq: 0,
  });

  const bounds = useMemo(() => projectBounds(project), [project]);
  const lightColor = useMemo(
    () => kelvinToHex(project.lighting.colorTemperature),
    [project.lighting.colorTemperature],
  );
  const hdriAsset = assetById.get(project.lighting.hdriId);
  const hdriIntensity = project.lighting.hdriIntensity ?? 1.0;
  const interiorGlow = project.lighting.interiorGlow ?? 0.75;
  const showHdriBackdrop = project.lighting.showHdriBackdrop ?? true;

  const roomCenters = useMemo(
    () => project.rooms.map((r) => ({ id: r.id, center: polygonCentroid(r.polygon) })),
    [project.rooms],
  );

  const triggerPreset = (preset: CameraPreset) => {
    setWalkthrough(false);
    setPresetTrigger((prev) => ({ preset, seq: prev.seq + 1 }));
  };

  const walkthroughStart: [number, number] = useMemo(() => {
    if (roomCenters.length > 0) return roomCenters[0].center;
    return [bounds.centerX, bounds.centerZ];
  }, [bounds.centerX, bounds.centerZ, roomCenters]);

  return (
    <div className="relative h-full w-full bg-[#E3DFD6]">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
        camera={{ fov: 62, near: 0.08, far: 160, position: [9, 6.2, 9] }}
        onPointerMissed={() => onSelect(null)}
      >
        <LocalHdriEnvironment
          url={hdriAsset?.path}
          intensity={hdriIntensity}
          showBackdrop={showHdriBackdrop}
        />

        {/* Ambient + Sky/Ground Bounce Fill */}
        <ambientLight intensity={project.lighting.ambientIntensity} color={lightColor} />
        <hemisphereLight args={['#fffaf0', '#7f7465', 0.42]} />

        {/* Key Sun Directional Light (dynamically expands shadow frustum & target to match scene) */}
        <SceneSunLight
          bounds={bounds}
          intensity={project.lighting.directionalIntensity}
          color={lightColor}
          shadowsEnabled={project.lighting.shadowsEnabled}
        />

        {/* Cool Sky Counter-Fill for sculptural wall contrast */}
        <directionalLight
          position={[
            bounds.centerX - Math.max(8, bounds.span * 0.8),
            Math.max(6, bounds.span * 0.6),
            bounds.centerZ - Math.max(6, bounds.span * 0.6),
          ]}
          intensity={0.35}
          color="#dce8ff"
        />

        {/* Warm Practical Interior Room & Lamp Lights */}
        {interiorGlow > 0.02 &&
          roomCenters.map((rc) => (
            <pointLight
              key={`pl-${rc.id}`}
              position={[rc.center[0], Math.max(2.1, project.settings.wallHeight - 0.35), rc.center[1]]}
              intensity={interiorGlow * 3.2}
              distance={Math.max(11, bounds.span * 0.75)}
              decay={2}
              color="#ffd6a0"
            />
          ))}

        {/* Soft Contact Shadows grounding furniture on the floor */}
        {project.lighting.shadowsEnabled && (
          <ContactShadows
            position={[bounds.centerX, 0.002, bounds.centerZ]}
            opacity={0.36}
            scale={Math.max(16, bounds.span * 2.0)}
            blur={2.1}
            far={2.6}
            resolution={512}
            color="#1c1917"
          />
        )}

        {/* Architectural Ground Grid expanding with scene bounds */}
        <Grid
          position={[bounds.centerX, -project.settings.floorThickness - 0.01, bounds.centerZ]}
          args={[Math.max(64, Math.ceil(bounds.span * 3)), Math.max(64, Math.ceil(bounds.span * 3))]}
          cellSize={1}
          cellThickness={0.6}
          cellColor="#C9C4B8"
          sectionSize={5}
          sectionThickness={1}
          sectionColor="#A39D90"
          fadeDistance={Math.max(48, bounds.span * 2.6)}
          infiniteGrid
        />

        {/* Rooms (Floors & optional Ceiling) */}
        {project.rooms.map((room) => (
          <RoomMesh
            key={room.id}
            room={room}
            floorThickness={project.settings.floorThickness}
            showCeiling={project.settings.showCeiling}
            wallHeight={project.settings.wallHeight}
            materialAsset={assetById.get(room.floorMaterialId)}
            selected={selected?.kind === 'room' && selected.id === room.id}
            onSelect={() => onSelect({ kind: 'room', id: room.id })}
          />
        ))}

        {/* Walls & Openings */}
        {project.walls.map((wall) => (
          <WallMesh
            key={wall.id}
            wall={wall}
            openings={project.openings}
            materialAsset={assetById.get(wall.materialId)}
            assetById={assetById}
            selectedId={selected?.id ?? null}
            selectedKind={
              selected?.kind === 'wall' || selected?.kind === 'opening' ? selected.kind : null
            }
            onSelectWall={() => onSelect({ kind: 'wall', id: wall.id })}
            onSelectOpening={(id) => onSelect({ kind: 'opening', id })}
          />
        ))}

        {/* Furniture & Lighting Objects */}
        {project.objects.map((obj) => (
          <FurnitureObjectMesh
            key={obj.id}
            obj={obj}
            asset={assetById.get(obj.assetId)}
            selected={selected?.kind === 'object' && selected.id === obj.id}
            onSelect={() => onSelect({ kind: 'object', id: obj.id })}
          />
        ))}

        <CameraRig
          presetTrigger={presetTrigger}
          bounds={bounds}
          projectId={project.project.id}
          focalLengthMm={focalLengthMm}
          walkthrough={walkthrough}
        />
        <WalkthroughController
          active={walkthrough}
          walls={project.walls}
          openings={project.openings}
          startCenter={walkthroughStart}
        />
      </Canvas>

      {/* Top Floating Viewport Controls */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-stone-200/90 bg-white/95 p-1 shadow-sm backdrop-blur-xs">
          <button
            type="button"
            onClick={() => triggerPreset('isometric')}
            className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100"
          >
            <Compass className="h-3.5 w-3.5" />
            Isometric
          </button>
          <button
            type="button"
            onClick={() => triggerPreset('top')}
            className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Top
          </button>
          <button
            type="button"
            onClick={() => triggerPreset('front')}
            className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100"
          >
            <Camera className="h-3.5 w-3.5" />
            Front
          </button>
          <button
            type="button"
            onClick={() => triggerPreset('reset')}
            className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100"
            title="Reset camera"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <div className="mx-1 h-4 w-px bg-stone-200" />
          <button
            type="button"
            onClick={onToggleCeiling}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition ${
              project.settings.showCeiling
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-700 hover:bg-stone-100'
            }`}
          >
            {project.settings.showCeiling ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" />
            )}
            Ceiling
          </button>
          {onToggleHdriBackdrop && (
            <button
              type="button"
              onClick={onToggleHdriBackdrop}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition ${
                showHdriBackdrop
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-700 hover:bg-stone-100'
              }`}
              title={`Active HDRI: ${hdriAsset?.name ?? project.lighting.hdriId}`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              HDRI Sky
            </button>
          )}
          <div className="mx-1 h-4 w-px bg-stone-200" />
          <label className="flex items-center gap-1.5 px-2 text-xs text-zinc-700" title="Camera focal length (lower = wider angle)">
            <span className="font-medium">Lens</span>
            <input
              type="range"
              min={12}
              max={35}
              step={1}
              value={focalLengthMm}
              onChange={(e) => setFocalLengthMm(Number(e.target.value))}
              className="w-16 accent-blue-600"
            />
            <span className="w-9 font-mono text-[11px] tabular-nums">{focalLengthMm}mm</span>
          </label>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {(onRemoveAllFurniture || onPlaceFurniture) && !walkthrough && (
            <div className="flex items-center gap-1 rounded-lg border border-stone-200/90 bg-white/95 p-1 shadow-sm backdrop-blur-xs">
              {onRemoveAllFurniture && (
                <button
                  type="button"
                  onClick={onRemoveAllFurniture}
                  disabled={project.objects.length === 0}
                  className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-red-50 hover:text-red-700 disabled:opacity-45"
                  title="Remove all furniture from the current plan"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove all furniture</span>
                </button>
              )}
              {onPlaceFurniture && (
                <button
                  type="button"
                  onClick={onPlaceFurniture}
                  className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-stone-100"
                  title="Place furniture automatically across rooms in the current plan"
                >
                  <Armchair className="h-3.5 w-3.5 text-blue-600" />
                  <span>Place furnitures</span>
                </button>
              )}
            </div>
          )}

          {!walkthrough ? (
            <button
              type="button"
              onClick={() => setWalkthrough(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-zinc-800"
            >
              <Footprints className="h-3.5 w-3.5 text-amber-400" />
              Enter First-Person Walkthrough
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (document.pointerLockElement) document.exitPointerLock();
                setWalkthrough(false);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-red-700"
            >
              <X className="h-3.5 w-3.5" />
              Exit Walkthrough Mode
            </button>
          )}
        </div>
      </div>

      {/* Walkthrough HUD */}
      {walkthrough && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-lg border border-zinc-700 bg-zinc-900/90 px-4 py-2 text-center text-xs text-zinc-100 shadow-md">
          Click inside the 3D view to lock mouse look · <span className="font-mono">WASD</span> / Arrows to walk ·{' '}
          <span className="font-mono">Q / E</span> to turn · <span className="font-mono">ESC</span> to unlock
        </div>
      )}
    </div>
  );
};
