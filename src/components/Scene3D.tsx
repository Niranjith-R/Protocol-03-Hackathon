import React, { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Grid,
  OrbitControls,
  PointerLockControls,
  TransformControls,
  useGLTF,
} from '@react-three/drei';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  ArrowDownToLine,
  Camera,
  Compass,
  Footprints,
  Globe,
  Hand,
  Magnet,
  Maximize2,
  Move,
  RotateCcw,
  RotateCw,
  Scaling,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
  X,
  Armchair,
  Trash2,
} from 'lucide-react';
import { CameraPermissionStatus, GestureDelta, HandGesturePanel } from './HandGesturePanel';
import { AssetEntry, PbrMaps } from '../types/assets';
import { useDownloadingAssets, useResolvedAsset } from '../utils/assetLoader';
import {
  FloorPlanProject,
  LightingSettings,
  Opening,
  RenderMode,
  Room,
  SceneObject,
  SelectedElement,
  ShaderStyle,
  ToneMappingMode,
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
import {
  createWorldAlignedBoxGeometry,
  getCachedPbrMapSet,
  loadPbrMapSet,
} from '../utils/pbrMaterials';
import {
  applyStylizedShaderToMaterial,
  createDepthShaderMaterial,
  createMaterialForRenderMode,
  createStylizedHdriTexture,
  createStylizedSkyShaderMaterial,
  getStylizedHdriPreset,
  RENDER_MODE_OPTIONS,
  resolveThreeToneMapping,
  SHADER_OPTIONS,
  StylizedHdriPreset,
} from '../utils/stylizedShaders';

export type CameraPreset = 'isometric' | 'top' | 'front' | 'reset';
export type GizmoMode = 'translate' | 'rotate' | 'scale';

interface Scene3DProps {
  project: FloorPlanProject;
  assetById: Map<string, AssetEntry>;
  selected: SelectedElement;
  onSelect: (sel: SelectedElement) => void;
  onToggleCeiling: () => void;
  onToggleHdriBackdrop?: () => void;
  onUpdateLighting?: (patch: Partial<LightingSettings>) => void;
  onUpdateObject?: (id: string, patch: Partial<SceneObject>) => void;
  onPlaceFurniture?: () => void;
  onRemoveAllFurniture?: () => void;
  handGesturesEnabled?: boolean;
  onSetHandGesturesEnabled?: (enabled: boolean) => void;
  deferCameraPrompt?: boolean;
  onCameraPermissionChange?: (status: CameraPermissionStatus) => void;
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
  } | null>(() => getCachedPbrMapSet(maps));

  const mapUrl = maps?.map;
  const normalUrl = maps?.normalMap;
  const roughUrl = maps?.roughnessMap;
  const aoUrl = maps?.aoMap;

  useEffect(() => {
    let active = true;
    if (!mapUrl) {
      setLoaded(null);
      return;
    }
    const spec: PbrMaps = {
      map: mapUrl,
      normalMap: normalUrl,
      roughnessMap: roughUrl,
      aoMap: aoUrl,
    };
    const sync = getCachedPbrMapSet(spec);
    if (sync) {
      setLoaded(sync);
      return;
    }
    loadPbrMapSet(spec)
      .then((res) => {
        if (active) setLoaded(res);
      })
      .catch(() => {
        if (active) setLoaded(null);
      });
    return () => {
      active = false;
    };
  }, [mapUrl, normalUrl, roughUrl, aoUrl]);

  return loaded;
}

const StylizedStandardMaterial: React.FC<
  React.ComponentProps<'meshStandardMaterial'> & {
    shaderStyle: ShaderStyle;
    renderMode?: RenderMode;
    maxDepthDist?: number;
  }
> = ({ shaderStyle, renderMode = 'shaded', maxDepthDist = 28, ...props }) => {
  const matRef = useRef<THREE.MeshStandardMaterial>(null);

  const depthMat = useMemo(
    () => (renderMode === 'depth' ? createDepthShaderMaterial(maxDepthDist) : null),
    [renderMode, maxDepthDist],
  );

  useEffect(() => {
    return () => {
      depthMat?.dispose();
    };
  }, [depthMat]);

  const effectiveShader: ShaderStyle = renderMode === 'clay-wire' ? 'maquette' : shaderStyle;
  const hasMap = Boolean(props.map);
  const hasNormal = Boolean(props.normalMap);
  const hasRough = Boolean(props.roughnessMap);
  const hasAo = Boolean(props.aoMap);
  const mapFlags = `${hasMap ? 1 : 0}${hasNormal ? 1 : 0}${hasRough ? 1 : 0}${hasAo ? 1 : 0}`;

  useEffect(() => {
    if (matRef.current && (renderMode === 'shaded' || renderMode === 'clay-wire')) {
      applyStylizedShaderToMaterial(matRef.current, effectiveShader);
    }
  }, [effectiveShader, renderMode, mapFlags, props.map, props.normalMap, props.roughnessMap, props.aoMap]);

  if (renderMode === 'normals') {
    return <meshNormalMaterial />;
  }
  if (renderMode === 'depth' && depthMat) {
    return <primitive object={depthMat} attach="material" />;
  }
  if (renderMode === 'xray') {
    return (
      <meshStandardMaterial
        color="#60a5fa"
        transparent
        opacity={0.24}
        depthWrite={false}
        roughness={0.35}
        metalness={0.1}
      />
    );
  }
  if (renderMode === 'wireframe') {
    return <meshStandardMaterial color="#334155" wireframe roughness={0.6} />;
  }

  return (
    <meshStandardMaterial
      key={`${effectiveShader}-${renderMode}-${mapFlags}`}
      ref={matRef}
      {...props}
      wireframe={renderMode === 'clay-wire'}
    />
  );
};

const CachedPbrMaterial: React.FC<{
  asset?: AssetEntry;
  fallbackColor: string;
  shaderStyle: ShaderStyle;
  renderMode?: RenderMode;
  maxDepthDist?: number;
  roughness?: number;
  envMapIntensity?: number;
  normalScale?: number;
  aoMapIntensity?: number;
}> = ({
  asset,
  fallbackColor,
  shaderStyle,
  renderMode = 'shaded',
  maxDepthDist = 28,
  roughness = 0.82,
  envMapIntensity = 0.4,
  normalScale = 0.75,
  aoMapIntensity = 0.65,
}) => {
  const { resolved } = useResolvedAsset(asset);
  const maps = useAsyncPbrMaps(resolved?.maps);

  if (!maps) {
    return (
      <StylizedStandardMaterial
        shaderStyle={shaderStyle}
        renderMode={renderMode}
        maxDepthDist={maxDepthDist}
        color={fallbackColor}
        roughness={roughness}
        envMapIntensity={envMapIntensity}
      />
    );
  }

  return (
    <StylizedStandardMaterial
      shaderStyle={shaderStyle}
      renderMode={renderMode}
      maxDepthDist={maxDepthDist}
      color="#ffffff"
      map={maps.map}
      normalMap={maps.normalMap}
      normalScale={maps.normalMap ? new THREE.Vector2(normalScale, normalScale) : undefined}
      roughnessMap={maps.roughnessMap}
      aoMap={maps.aoMap}
      aoMapIntensity={aoMapIntensity}
      roughness={maps.roughnessMap ? 1.0 : roughness}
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
  shaderStyle: ShaderStyle;
  renderMode: RenderMode;
  maxDepthDist: number;
  selected: boolean;
  onSelect: () => void;
}> = ({
  room,
  floorThickness,
  showCeiling,
  wallHeight,
  materialAsset,
  shaderStyle,
  renderMode,
  maxDepthDist,
  selected,
  onSelect,
}) => {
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
          shaderStyle={shaderStyle}
          renderMode={renderMode}
          maxDepthDist={maxDepthDist}
          roughness={0.68}
          envMapIntensity={0.42}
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
          <StylizedStandardMaterial
            shaderStyle={shaderStyle}
            renderMode={renderMode}
            maxDepthDist={maxDepthDist}
            color="#f5f3ee"
            roughness={0.92}
            envMapIntensity={0.28}
          />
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
  shaderStyle: ShaderStyle;
  renderMode: RenderMode;
  maxDepthDist: number;
  selected: boolean;
  onSelect: () => void;
}> = ({
  width,
  height,
  depth,
  localX,
  localY,
  materialAsset,
  shaderStyle,
  renderMode,
  maxDepthDist,
  selected,
  onSelect,
}) => {
  // Create box geometry centered at origin with world-aligned UVs
  const geometry = useMemo(
    () => createWorldAlignedBoxGeometry(width, height, depth, 0, 0, 0.42),
    [width, height, depth],
  );

  const edgeGeometry = useMemo(
    () => new THREE.EdgesGeometry(geometry, 25),
    [geometry],
  );

  useEffect(() => {
    return () => {
      edgeGeometry.dispose();
      geometry.dispose();
    };
  }, [edgeGeometry, geometry]);

  const isTexturedAccent =
    materialAsset?.subcategory === 'brick' ||
    materialAsset?.subcategory === 'concrete' ||
    materialAsset?.subcategory === 'wood' ||
    materialAsset?.subcategory === 'stone';

  const showEdgeLines =
    selected ||
    renderMode === 'xray' ||
    renderMode === 'clay-wire' ||
    (renderMode === 'shaded' &&
      (shaderStyle === 'cel' ||
        shaderStyle === 'stylized' ||
        shaderStyle === 'blueprint' ||
        shaderStyle === 'halftone'));

  const edgeColor = selected
    ? '#2563eb'
    : renderMode === 'xray'
      ? '#93c5fd'
      : shaderStyle === 'blueprint'
        ? '#7dd3fc'
        : '#2f2924';

  const edgeOpacity = selected
    ? 1
    : renderMode === 'xray'
      ? 0.55
      : shaderStyle === 'cel' || shaderStyle === 'halftone' || shaderStyle === 'blueprint'
        ? 0.48
        : 0.16;

  return (
    <mesh
      geometry={geometry}
      position={[localX, localY, 0]}
      castShadow={renderMode !== 'xray'}
      receiveShadow
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      <CachedPbrMaterial
        asset={materialAsset}
        fallbackColor={selected ? '#bfdbfe' : '#ebe7de'}
        shaderStyle={shaderStyle}
        renderMode={renderMode}
        maxDepthDist={maxDepthDist}
        roughness={isTexturedAccent ? 0.92 : 0.88}
        envMapIntensity={0.28}
        normalScale={isTexturedAccent ? 0.98 : 0.6}
      />
      {showEdgeLines && (
        <lineSegments geometry={edgeGeometry} scale={[1.001, 1.001, 1.001]}>
          <lineBasicMaterial
            color={edgeColor}
            transparent={!selected}
            opacity={edgeOpacity}
          />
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
  shaderStyle: ShaderStyle;
  renderMode: RenderMode;
  maxDepthDist: number;
  selected: boolean;
}> = ({ assetId, width, height, wallThickness, shaderStyle, renderMode, maxDepthDist, selected }) => {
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
        <StylizedStandardMaterial shaderStyle={shaderStyle} renderMode={renderMode} maxDepthDist={maxDepthDist} color={frameColor} roughness={0.5} metalness={isPicture ? 0.45 : 0.05} envMapIntensity={0.55} />
      </mesh>
      <mesh position={[0, frameT / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, frameT, frameD]} />
        <StylizedStandardMaterial shaderStyle={shaderStyle} renderMode={renderMode} maxDepthDist={maxDepthDist} color={frameColor} roughness={0.5} metalness={isPicture ? 0.45 : 0.05} envMapIntensity={0.55} />
      </mesh>

      {/* Left & right jambs */}
      <mesh position={[-width / 2 + frameT / 2, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[frameT, innerH, frameD]} />
        <StylizedStandardMaterial shaderStyle={shaderStyle} renderMode={renderMode} maxDepthDist={maxDepthDist} color={frameColor} roughness={0.5} metalness={isPicture ? 0.45 : 0.05} envMapIntensity={0.55} />
      </mesh>
      <mesh position={[width / 2 - frameT / 2, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[frameT, innerH, frameD]} />
        <StylizedStandardMaterial shaderStyle={shaderStyle} renderMode={renderMode} maxDepthDist={maxDepthDist} color={frameColor} roughness={0.5} metalness={isPicture ? 0.45 : 0.05} envMapIntensity={0.55} />
      </mesh>

      {/* Vertical mullions */}
      {Array.from({ length: panes - 1 }).map((_, idx) => {
        const mx = -innerW / 2 + (innerW / panes) * (idx + 1);
        return (
          <mesh key={idx} position={[mx, height / 2, 0]} castShadow>
            <boxGeometry args={[0.032, innerH, frameD * 0.75]} />
            <StylizedStandardMaterial shaderStyle={shaderStyle} renderMode={renderMode} maxDepthDist={maxDepthDist} color={frameColor} roughness={0.48} metalness={isPicture ? 0.45 : 0.05} envMapIntensity={0.55} />
          </mesh>
        );
      })}

      {/* Projecting window sill */}
      <mesh position={[0, -0.012, 0]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.08, 0.036, wallThickness + 0.07]} />
        <StylizedStandardMaterial shaderStyle={shaderStyle} renderMode={renderMode} maxDepthDist={maxDepthDist} color={sillColor} roughness={0.62} envMapIntensity={0.42} />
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
  shaderStyle: ShaderStyle;
  renderMode: RenderMode;
  maxDepthDist: number;
  selected: boolean;
}> = ({ url, width, height, depth, shaderStyle, renderMode, maxDepthDist, selected }) => {
  const gltf = useGLTF(url);

  const { scene, scaleVec, offsetVec, createdMats } = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    const matsToDispose: THREE.Material[] = [];
    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.castShadow = renderMode !== 'xray';
        m.receiveShadow = true;
        const matName = !Array.isArray(m.material) ? m.material?.name?.toLowerCase() || '' : '';
        if (matName.includes('glass') && renderMode === 'shaded') {
          const glassMat = new THREE.MeshPhysicalMaterial({
            color: '#dbeafe',
            transparent: true,
            opacity: 0.34,
            roughness: 0.05,
            metalness: 0.1,
            clearcoat: 1,
            envMapIntensity: 2.2,
          });
          matsToDispose.push(glassMat);
          m.material = glassMat;
        } else if (m.material) {
          const convert = (mat: THREE.Material) => {
            const next = createMaterialForRenderMode(mat, renderMode, shaderStyle, maxDepthDist);
            if ('envMapIntensity' in next && renderMode === 'shaded') {
              (next as THREE.MeshStandardMaterial).envMapIntensity = 0.5;
            }
            matsToDispose.push(next);
            return next;
          };
          m.material = Array.isArray(m.material) ? m.material.map(convert) : convert(m.material);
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
      createdMats: matsToDispose,
    };
  }, [gltf.scene, width, height, depth, shaderStyle, renderMode, maxDepthDist]);

  useEffect(() => {
    return () => {
      createdMats.forEach((m) => m.dispose());
    };
  }, [createdMats]);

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

/**
 * Smoothly swings a hinged door leaf open (~86 deg) away from the user when walking
 * within 1.9 m in Walkthrough mode, and closes it when walking away or exiting walkthrough.
 */
function useDoorProximityHinge(walkthrough: boolean) {
  const doorRootRef = useRef<THREE.Group>(null);
  const hingeRef = useRef<THREE.Group>(null);
  const openProgressRef = useRef(0);
  const swingSignRef = useRef(1);
  const worldPosRef = useRef(new THREE.Vector3());
  const worldQuatRef = useRef(new THREE.Quaternion());
  const normalRef = useRef(new THREE.Vector3());

  useFrame((state, delta) => {
    const root = doorRootRef.current;
    const hinge = hingeRef.current;
    if (!root || !hinge) return;

    let targetOpen = 0;
    if (walkthrough) {
      root.getWorldPosition(worldPosRef.current);
      const wp = worldPosRef.current;
      const dx = state.camera.position.x - wp.x;
      const dz = state.camera.position.z - wp.z;
      const distXZ = Math.hypot(dx, dz);

      if (distXZ < 1.9) {
        targetOpen = 1;
        // Choose swing direction before the door opens so it swings away from the walker
        if (openProgressRef.current < 0.05) {
          root.getWorldQuaternion(worldQuatRef.current);
          normalRef.current.set(0, 0, 1).applyQuaternion(worldQuatRef.current);
          const dot = normalRef.current.x * dx + normalRef.current.z * dz;
          swingSignRef.current = dot >= 0 ? 1 : -1;
        }
      }
    }

    openProgressRef.current = THREE.MathUtils.damp(
      openProgressRef.current,
      targetOpen,
      7.0,
      Math.min(delta, 0.05),
    );
    hinge.rotation.y = openProgressRef.current * (Math.PI * 0.48) * swingSignRef.current;
  });

  return { doorRootRef, hingeRef };
}

const NormalizedDoorModel: React.FC<{
  url: string;
  width: number;
  height: number;
  depth: number;
  shaderStyle: ShaderStyle;
  renderMode: RenderMode;
  maxDepthDist: number;
  selected: boolean;
  walkthrough: boolean;
}> = ({ url, width, height, depth, shaderStyle, renderMode, maxDepthDist, selected, walkthrough }) => {
  const gltf = useGLTF(url);
  const { doorRootRef, hingeRef } = useDoorProximityHinge(walkthrough);
  const hingeX = -width / 2 + 0.04;

  const { scene, scaleVec, offsetVec, createdMats } = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    const matsToDispose: THREE.Material[] = [];
    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.castShadow = renderMode !== 'xray';
        m.receiveShadow = true;
        if (m.material) {
          const convert = (mat: THREE.Material) => {
            const next = createMaterialForRenderMode(mat, renderMode, shaderStyle, maxDepthDist);
            if ('envMapIntensity' in next && renderMode === 'shaded') {
              (next as THREE.MeshStandardMaterial).envMapIntensity = 0.45;
            }
            matsToDispose.push(next);
            return next;
          };
          m.material = Array.isArray(m.material) ? m.material.map(convert) : convert(m.material);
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
      createdMats: matsToDispose,
    };
  }, [gltf.scene, width, height, depth, shaderStyle, renderMode, maxDepthDist]);

  useEffect(() => {
    return () => {
      createdMats.forEach((m) => m.dispose());
    };
  }, [createdMats]);

  return (
    <group ref={doorRootRef}>
      {/* Subtle architectural door casing */}
      <mesh position={[-width / 2 + 0.02, height / 2, 0]} castShadow={renderMode !== 'xray'} receiveShadow>
        <boxGeometry args={[0.04, height, depth + 0.03]} />
        <StylizedStandardMaterial shaderStyle={shaderStyle} renderMode={renderMode} maxDepthDist={maxDepthDist} color="#e6e1d7" roughness={0.62} envMapIntensity={0.35} />
      </mesh>
      <mesh position={[width / 2 - 0.02, height / 2, 0]} castShadow={renderMode !== 'xray'} receiveShadow>
        <boxGeometry args={[0.04, height, depth + 0.03]} />
        <StylizedStandardMaterial shaderStyle={shaderStyle} renderMode={renderMode} maxDepthDist={maxDepthDist} color="#e6e1d7" roughness={0.62} envMapIntensity={0.35} />
      </mesh>
      <mesh position={[0, height - 0.02, 0]} castShadow={renderMode !== 'xray'} receiveShadow>
        <boxGeometry args={[width, 0.04, depth + 0.03]} />
        <StylizedStandardMaterial shaderStyle={shaderStyle} renderMode={renderMode} maxDepthDist={maxDepthDist} color="#e6e1d7" roughness={0.62} envMapIntensity={0.35} />
      </mesh>

      <group ref={hingeRef} position={[hingeX, 0, 0]}>
        <group position={[-hingeX, 0, 0]}>
          <primitive object={scene} position={offsetVec} scale={scaleVec} />
        </group>
      </group>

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
  shaderStyle: ShaderStyle;
  renderMode: RenderMode;
  maxDepthDist: number;
  walkthrough: boolean;
  selectedId: string | null;
  selectedKind: 'wall' | 'opening' | null;
  onSelectWall: () => void;
  onSelectOpening: (id: string) => void;
}> = ({
  wall,
  openings,
  materialAsset,
  assetById,
  shaderStyle,
  renderMode,
  maxDepthDist,
  walkthrough,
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
          shaderStyle={shaderStyle}
          renderMode={renderMode}
          maxDepthDist={maxDepthDist}
          selected={isWallSelected}
          onSelect={onSelectWall}
        />
      ))}

      {/* Subtle architectural baseboard trim along floor-touching wall runs */}
      {baseboardSpans.map((b, idx) => (
        <mesh key={`bb-${idx}`} position={[b.localX, 0.04, 0]} receiveShadow>
          <boxGeometry args={[b.width, 0.08, wall.thickness + 0.018]} />
          <StylizedStandardMaterial
            shaderStyle={shaderStyle}
            renderMode={renderMode}
            maxDepthDist={maxDepthDist}
            color={baseboardColor}
            roughness={0.6}
            envMapIntensity={0.32}
          />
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
              op.assetId === 'window-bay' ? (
                <OpeningBayWindowSlot
                  asset={asset}
                  assetId={op.assetId}
                  width={op.width}
                  height={op.height}
                  wallThickness={wall.thickness}
                  shaderStyle={shaderStyle}
                  renderMode={renderMode}
                  maxDepthDist={maxDepthDist}
                  selected={isOpSelected}
                />
              ) : (
                <ArchitecturalWindowAssembly
                  assetId={op.assetId}
                  width={op.width}
                  height={op.height}
                  wallThickness={wall.thickness}
                  shaderStyle={shaderStyle}
                  renderMode={renderMode}
                  maxDepthDist={maxDepthDist}
                  selected={isOpSelected}
                />
              )
            ) : (
              <OpeningDoorSlot
                asset={asset}
                width={op.width}
                height={op.height}
                depth={Math.max(0.08, wall.thickness * 0.85)}
                shaderStyle={shaderStyle}
                renderMode={renderMode}
                maxDepthDist={maxDepthDist}
                selected={isOpSelected}
                walkthrough={walkthrough}
              />
            )}
          </group>
        );
      })}
    </group>
  );
};

const OpeningBayWindowSlot: React.FC<{
  asset?: AssetEntry;
  assetId: string;
  width: number;
  height: number;
  wallThickness: number;
  shaderStyle: ShaderStyle;
  renderMode: RenderMode;
  maxDepthDist: number;
  selected: boolean;
}> = ({
  asset,
  assetId,
  width,
  height,
  wallThickness,
  shaderStyle,
  renderMode,
  maxDepthDist,
  selected,
}) => {
  const { resolved } = useResolvedAsset(asset);
  const fallback = (
    <ArchitecturalWindowAssembly
      assetId={assetId}
      width={width}
      height={height}
      wallThickness={wallThickness}
      shaderStyle={shaderStyle}
      renderMode={renderMode}
      maxDepthDist={maxDepthDist}
      selected={selected}
    />
  );

  if (!resolved?.path) return fallback;

  return (
    <ModelErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <BayWindowAssembly
          url={resolved.path}
          width={width}
          height={height}
          depth={wallThickness}
          shaderStyle={shaderStyle}
          renderMode={renderMode}
          maxDepthDist={maxDepthDist}
          selected={selected}
        />
      </Suspense>
    </ModelErrorBoundary>
  );
};

const OpeningDoorSlot: React.FC<{
  asset?: AssetEntry;
  width: number;
  height: number;
  depth: number;
  shaderStyle: ShaderStyle;
  renderMode: RenderMode;
  maxDepthDist: number;
  selected: boolean;
  walkthrough: boolean;
}> = ({
  asset,
  width,
  height,
  depth,
  shaderStyle,
  renderMode,
  maxDepthDist,
  selected,
  walkthrough,
}) => {
  const { resolved } = useResolvedAsset(asset);
  const { doorRootRef, hingeRef } = useDoorProximityHinge(walkthrough);
  const hingeX = -width / 2 + 0.04;
  const fallback = (
    <group ref={doorRootRef}>
      <group ref={hingeRef} position={[hingeX, 0, 0]}>
        <mesh position={[-hingeX, height / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[width - 0.04, height - 0.02, 0.05]} />
          <StylizedStandardMaterial
            shaderStyle={shaderStyle}
            renderMode={renderMode}
            maxDepthDist={maxDepthDist}
            color="#8b5e3c"
            roughness={0.65}
          />
        </mesh>
      </group>
    </group>
  );

  if (!resolved?.path) {
    return asset ? fallback : null;
  }

  return (
    <ModelErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <NormalizedDoorModel
          url={resolved.path}
          width={width}
          height={height}
          depth={depth}
          shaderStyle={shaderStyle}
          renderMode={renderMode}
          maxDepthDist={maxDepthDist}
          selected={selected}
          walkthrough={walkthrough}
        />
      </Suspense>
    </ModelErrorBoundary>
  );
};

const round3 = (n: number) => Number(n.toFixed(3));

const FurnitureObjectMesh: React.FC<{
  obj: SceneObject;
  asset?: AssetEntry;
  shaderStyle: ShaderStyle;
  renderMode: RenderMode;
  maxDepthDist: number;
  selected: boolean;
  gizmoActive: boolean;
  gizmoMode: GizmoMode;
  gizmoSpace: 'world' | 'local';
  gizmoSnap: boolean;
  onSelect: () => void;
  onCommitTransform?: (patch: Partial<SceneObject>) => void;
  onGizmoDraggingChange?: (dragging: boolean) => void;
}> = ({
  obj,
  asset,
  shaderStyle,
  renderMode,
  maxDepthDist,
  selected,
  gizmoActive,
  gizmoMode,
  gizmoSpace,
  gizmoSnap,
  onSelect,
  onCommitTransform,
  onGizmoDraggingChange,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const draggingRef = useRef(false);
  const { resolved } = useResolvedAsset(asset);

  // Sync external state (initial mount, Inspector inputs, Undo/Redo) onto the Three.js Group when not actively dragging
  useLayoutEffect(() => {
    const grp = groupRef.current;
    if (!grp || draggingRef.current) return;
    grp.position.set(obj.position[0], obj.position[1], obj.position[2]);
    grp.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
    grp.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
  }, [obj.position, obj.rotation, obj.scale]);

  const fallbackBox = (
    <mesh position={[0, 0.4, 0]} castShadow={renderMode !== 'xray'} receiveShadow>
      <boxGeometry args={[0.8, 0.8, 0.8]} />
      <StylizedStandardMaterial
        shaderStyle={shaderStyle}
        renderMode={renderMode}
        maxDepthDist={maxDepthDist}
        color={selected ? '#60a5fa' : '#94a3b8'}
        roughness={0.7}
      />
    </mesh>
  );

  const commitFromGroup = () => {
    const grp = groupRef.current;
    if (!grp || !onCommitTransform) return;
    const clampScale = (v: number) => Math.max(0.15, Math.min(5.0, round3(v)));
    const clampedY = Math.max(-0.5, Math.min(5.0, round3(grp.position.y)));
    grp.position.y = clampedY;
    onCommitTransform({
      position: [round3(grp.position.x), clampedY, round3(grp.position.z)],
      rotation: [round3(grp.rotation.x), round3(grp.rotation.y), round3(grp.rotation.z)],
      scale: [
        clampScale(grp.scale.x),
        clampScale(grp.scale.y),
        clampScale(grp.scale.z),
      ],
    });
  };

  return (
    <>
      <group
        ref={groupRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        {resolved?.path ? (
          <ModelErrorBoundary fallback={fallbackBox}>
            <Suspense fallback={fallbackBox}>
              <NormalizedFurnitureModel
                url={resolved.path}
                colorTint={obj.colorTint}
                shaderStyle={shaderStyle}
                renderMode={renderMode}
                maxDepthDist={maxDepthDist}
                selected={selected}
              />
            </Suspense>
          </ModelErrorBoundary>
        ) : (
          fallbackBox
        )}
      </group>

      {selected && gizmoActive && onCommitTransform && (
        <TransformControls
          object={groupRef as React.MutableRefObject<THREE.Object3D>}
          mode={gizmoMode}
          space={gizmoSpace}
          size={0.85}
          translationSnap={gizmoSnap ? 0.1 : null}
          rotationSnap={gizmoSnap ? Math.PI / 12 : null}
          scaleSnap={gizmoSnap ? 0.05 : null}
          onMouseDown={() => {
            draggingRef.current = true;
            onGizmoDraggingChange?.(true);
          }}
          onMouseUp={() => {
            draggingRef.current = false;
            commitFromGroup();
            window.setTimeout(() => {
              onGizmoDraggingChange?.(false);
            }, 60);
          }}
        />
      )}
    </>
  );
};

const NormalizedFurnitureModel: React.FC<{
  url: string;
  colorTint?: string | null;
  shaderStyle: ShaderStyle;
  renderMode: RenderMode;
  maxDepthDist: number;
  selected: boolean;
}> = ({ url, colorTint, shaderStyle, renderMode, maxDepthDist, selected }) => {
  const gltf = useGLTF(url);

  const { scene, offset, size, createdMats } = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    const matsToDispose: THREE.Material[] = [];
    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = renderMode !== 'xray';
        mesh.receiveShadow = true;
        const applyMaterialTuning = (m: THREE.Material) => {
          const next = createMaterialForRenderMode(m, renderMode, shaderStyle, maxDepthDist);
          if ('envMapIntensity' in next && renderMode === 'shaded') {
            (next as THREE.MeshStandardMaterial).envMapIntensity = 0.52;
          }
          if (colorTint && renderMode === 'shaded' && 'color' in next && next.color instanceof THREE.Color) {
            next.color.lerp(new THREE.Color(colorTint), 0.55);
          }
          matsToDispose.push(next);
          return next;
        };
        if (mesh.material) {
          mesh.material = Array.isArray(mesh.material)
            ? mesh.material.map(applyMaterialTuning)
            : applyMaterialTuning(mesh.material);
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
      createdMats: matsToDispose,
    };
  }, [gltf.scene, colorTint, shaderStyle, renderMode, maxDepthDist]);

  useEffect(() => {
    return () => {
      createdMats.forEach((m) => m.dispose());
    };
  }, [createdMats]);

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

const StylizedSkyDome: React.FC<{
  preset: StylizedHdriPreset;
  intensity: number;
  center: [number, number];
  span: number;
}> = ({ preset, intensity, center, span }) => {
  const material = useMemo(
    () => createStylizedSkyShaderMaterial(preset, intensity),
    [preset, intensity],
  );

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  const radius = Math.max(120, span * 7);

  return (
    <mesh position={[center[0], 0, center[1]]} material={material} renderOrder={-10}>
      <sphereGeometry args={[radius, 48, 32]} />
    </mesh>
  );
};

/**
 * Compiles either a procedural Stylized HDR environment or a local 1K .hdr file
 * via PMREMGenerator and binds it to scene.environment (and backdrop).
 */
const LocalHdriEnvironment: React.FC<{
  stylizedPreset?: StylizedHdriPreset;
  hdriAsset?: AssetEntry;
  intensity: number;
  showBackdrop: boolean;
  center: [number, number];
  span: number;
}> = ({ stylizedPreset, hdriAsset, intensity, showBackdrop, center, span }) => {
  const { resolved } = useResolvedAsset(stylizedPreset ? undefined : hdriAsset);
  const url = resolved?.path;
  const { gl, scene } = useThree();
  const envTargetRef = useRef<THREE.WebGLRenderTarget | null>(null);
  const pmremRef = useRef<THREE.PMREMGenerator | null>(null);
  const intensityRef = useRef(intensity);
  const showBackdropRef = useRef(showBackdrop);
  intensityRef.current = intensity;
  showBackdropRef.current = showBackdrop;

  useEffect(() => {
    // Create PMREMGenerator once
    if (!pmremRef.current) {
      pmremRef.current = new THREE.PMREMGenerator(gl);
      pmremRef.current.compileEquirectangularShader();
    }
    const pmrem = pmremRef.current;

    if (stylizedPreset) {
      const hdrTex = createStylizedHdriTexture(stylizedPreset);
      const nextTarget = pmrem.fromEquirectangular(hdrTex);
      hdrTex.dispose();

      if (envTargetRef.current) {
        envTargetRef.current.dispose();
      }
      envTargetRef.current = nextTarget;

      scene.environment = nextTarget.texture;
      scene.environmentIntensity = intensityRef.current;
      scene.background = new THREE.Color('#E3DFD6');
      return;
    }

    if (!url) {
      scene.environment = null;
      scene.background = new THREE.Color('#E3DFD6');
      return;
    }

    let cancelled = false;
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
        scene.environmentIntensity = intensityRef.current;
        if (showBackdropRef.current) {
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
  }, [gl, scene, stylizedPreset, url]);

  // Update intensity and backdrop without reloading HDRI
  useEffect(() => {
    if (envTargetRef.current) {
      scene.environmentIntensity = intensity;
      if (!stylizedPreset && showBackdrop) {
        scene.background = envTargetRef.current.texture;
        scene.backgroundBlurriness = 0.72;
        scene.backgroundIntensity = 0.78;
      } else {
        scene.background = new THREE.Color('#E3DFD6');
      }
    }
  }, [intensity, showBackdrop, stylizedPreset, scene]);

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

  if (stylizedPreset && showBackdrop) {
    return (
      <StylizedSkyDome
        preset={stylizedPreset}
        intensity={intensity}
        center={center}
        span={span}
      />
    );
  }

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
  const startCenterRef = useRef(startCenter);
  startCenterRef.current = startCenter;

  useEffect(() => {
    if (!active) return;
    // Position camera at eye level (1.62m is average eye height) when entering walkthrough
    const [sx, sz] = startCenterRef.current;
    camera.position.set(sx, 1.62, sz);
    camera.lookAt(sx + 1, 1.58, sz);
  }, [active, camera]);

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
  gestureHandlerRef?: React.MutableRefObject<((delta: GestureDelta) => void) | null>;
}> = ({ presetTrigger, bounds, projectId, focalLengthMm, walkthrough, gestureHandlerRef }) => {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;

  // Bind webcam hand gesture handler directly to camera & OrbitControls without React re-renders
  useEffect(() => {
    if (!gestureHandlerRef) return;
    gestureHandlerRef.current = (delta: GestureDelta) => {
      const controls = controlsRef.current;
      if (!controls || walkthrough) return;

      const offset = new THREE.Vector3().subVectors(camera.position, controls.target);

      if (delta.mode === 'orbit') {
        const spherical = new THREE.Spherical().setFromVector3(offset);
        spherical.theta -= delta.dx * 3.6;
        spherical.phi = Math.max(0.08, Math.min(Math.PI / 2 - 0.03, spherical.phi - delta.dy * 2.4));
        offset.setFromSpherical(spherical);
        camera.position.copy(controls.target).add(offset);
        controls.update();
      } else if (delta.mode === 'pan') {
        const dist = Math.max(1.2, offset.length());
        const forward = new THREE.Vector3().subVectors(controls.target, camera.position).normalize();
        const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
        const camUp = new THREE.Vector3().crossVectors(right, forward).normalize();
        const shift = new THREE.Vector3()
          .addScaledVector(right, -delta.dx * dist * 1.15)
          .addScaledVector(camUp, delta.dy * dist * 1.15);
        camera.position.add(shift);
        controls.target.add(shift);
        controls.update();
      } else if (delta.mode === 'zoom') {
        const dist = Math.max(0.5, offset.length());
        const maxDist = Math.max(60, boundsRef.current.span * 5);
        const nextDist = Math.max(1.2, Math.min(maxDist, dist * Math.exp(delta.dz * 2.0)));
        offset.setLength(nextDist);
        camera.position.copy(controls.target).add(offset);
        controls.update();
      }
    };
    return () => {
      gestureHandlerRef.current = null;
    };
  }, [camera, walkthrough, gestureHandlerRef]);

  // Update focal length and far plane when bounds change
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.setFocalLength(focalLengthMm);
      camera.far = Math.max(180, bounds.span * 12);
      camera.updateProjectionMatrix();
    }
  }, [camera, focalLengthMm, bounds.span]);

  // Position camera only on initial mount, project switch, explicit preset trigger, or exiting walkthrough
  useEffect(() => {
    if (walkthrough) return;
    const { centerX, centerZ, span } = boundsRef.current;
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
  }, [presetTrigger, projectId, camera, walkthrough]);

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

const RendererConfigController: React.FC<{
  toneMapping: ToneMappingMode;
  exposure: number;
}> = ({ toneMapping, exposure }) => {
  const { gl } = useThree();

  useEffect(() => {
    gl.toneMapping = resolveThreeToneMapping(toneMapping);
    gl.toneMappingExposure = exposure;
  }, [gl, toneMapping, exposure]);

  return null;
};

const SceneSunLight: React.FC<{
  bounds: ReturnType<typeof projectBounds>;
  intensity: number;
  color: string;
  shadowsEnabled: boolean;
  azimuthDeg: number;
  elevationDeg: number;
}> = ({ bounds, intensity, color, shadowsEnabled, azimuthDeg, elevationDeg }) => {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const shadowHalf = Math.max(12, bounds.span * 0.82);

  const sunPos = useMemo<[number, number, number]>(() => {
    const az = (azimuthDeg * Math.PI) / 180;
    const el = (Math.max(8, Math.min(85, elevationDeg)) * Math.PI) / 180;
    const dist = Math.max(16, bounds.span * 1.45);
    const horiz = dist * Math.cos(el);
    return [
      bounds.centerX + horiz * Math.cos(az),
      dist * Math.sin(el),
      bounds.centerZ + horiz * Math.sin(az),
    ];
  }, [azimuthDeg, elevationDeg, bounds.centerX, bounds.centerZ, bounds.span]);

  useEffect(() => {
    const light = lightRef.current;
    if (!light) return;
    light.target.position.set(bounds.centerX, 0, bounds.centerZ);
    light.target.updateMatrixWorld();
    light.shadow.camera.left = -shadowHalf;
    light.shadow.camera.right = shadowHalf;
    light.shadow.camera.top = shadowHalf;
    light.shadow.camera.bottom = -shadowHalf;
    light.shadow.camera.far = Math.max(55, bounds.span * 3.8);
    light.shadow.camera.updateProjectionMatrix();
  }, [bounds.centerX, bounds.centerZ, bounds.span, shadowHalf]);

  return (
    <directionalLight
      ref={lightRef}
      position={sunPos}
      intensity={intensity}
      color={color}
      castShadow={shadowsEnabled}
      shadow-mapSize-width={2048}
      shadow-mapSize-height={2048}
      shadow-camera-near={1}
      shadow-camera-far={Math.max(55, bounds.span * 3.8)}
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
  onUpdateLighting,
  onUpdateObject,
  onPlaceFurniture,
  onRemoveAllFurniture,
  handGesturesEnabled,
  onSetHandGesturesEnabled,
  deferCameraPrompt = false,
  onCameraPermissionChange,
}) => {
  const [walkthrough, setWalkthrough] = useState(false);
  const [localHandGestures, setLocalHandGestures] = useState(true);
  const handGesturesActive = handGesturesEnabled ?? localHandGestures;
  const setHandGesturesActive = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(handGesturesActive) : next;
    if (onSetHandGesturesEnabled) onSetHandGesturesEnabled(resolved);
    else setLocalHandGestures(resolved);
  };
  const { active: downloadingAssets } = useDownloadingAssets();
  const [focalLengthMm, setFocalLengthMm] = useState(18);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [gizmoSpace, setGizmoSpace] = useState<'world' | 'local'>('world');
  const [gizmoSnap, setGizmoSnap] = useState(false);
  const [gizmoEnabled, setGizmoEnabled] = useState(true);
  const gizmoDraggingRef = useRef(false);
  const gestureHandlerRef = useRef<((delta: GestureDelta) => void) | null>(null);
  const [presetTrigger, setPresetTrigger] = useState<{ preset: CameraPreset; seq: number }>({
    preset: 'isometric',
    seq: 0,
  });

  // Keyboard shortcuts for 3D transform gizmos when not in walkthrough or typing in inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (walkthrough) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'g') {
        setGizmoEnabled(true);
        setGizmoMode('translate');
      } else if (k === 'e') {
        setGizmoEnabled(true);
        setGizmoMode('rotate');
      } else if (k === 'r') {
        setGizmoEnabled(true);
        setGizmoMode('scale');
      } else if (k === 'x') {
        setGizmoSpace((s) => (s === 'world' ? 'local' : 'world'));
      } else if (k === 'q') {
        setGizmoEnabled((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [walkthrough]);

  const selectedObject = useMemo(
    () => (selected?.kind === 'object' ? project.objects.find((o) => o.id === selected.id) : undefined),
    [project.objects, selected],
  );

  const bounds = useMemo(() => projectBounds(project), [project]);
  const lightColor = useMemo(
    () => kelvinToHex(project.lighting.colorTemperature),
    [project.lighting.colorTemperature],
  );
  const stylizedHdriPreset = useMemo(
    () => getStylizedHdriPreset(project.lighting.hdriId),
    [project.lighting.hdriId],
  );
  const hdriAsset = assetById.get(project.lighting.hdriId);
  const hdriIntensity = project.lighting.hdriIntensity ?? 1.0;
  const interiorGlow = project.lighting.interiorGlow ?? 0.75;
  const showHdriBackdrop = project.lighting.showHdriBackdrop ?? true;
  const shaderStyle: ShaderStyle = project.lighting.shaderStyle ?? 'stylized';
  const renderMode: RenderMode = project.lighting.renderMode ?? 'shaded';
  const toneMapping: ToneMappingMode = project.lighting.toneMapping ?? 'aces';
  const exposure = project.lighting.exposure ?? 1.08;
  const sunAzimuth = project.lighting.sunAzimuth ?? 42;
  const sunElevation = project.lighting.sunElevation ?? 48;
  const hemisphereIntensity = project.lighting.hemisphereIntensity ?? 0.45;
  const rimFillIntensity = project.lighting.rimFillIntensity ?? 0.38;
  const contactShadowsEnabled = project.lighting.contactShadowsEnabled ?? true;
  const interiorLightColor = project.lighting.interiorLightColor ?? '#ffd6a0';
  const maxDepthDist = Math.max(18, bounds.span * 1.9);

  const rimFillPos = useMemo<[number, number, number]>(() => {
    const oppAz = ((sunAzimuth + 180) * Math.PI) / 180;
    const dist = Math.max(10, bounds.span * 0.95);
    return [
      bounds.centerX + dist * Math.cos(oppAz),
      Math.max(6, bounds.span * 0.6),
      bounds.centerZ + dist * Math.sin(oppAz),
    ];
  }, [sunAzimuth, bounds.centerX, bounds.centerZ, bounds.span]);

  const roomCenters = useMemo(
    () => project.rooms.map((r) => ({ id: r.id, center: polygonCentroid(r.polygon) })),
    [project.rooms],
  );

  // Practical lights placed at lamp/chandelier fixtures in addition to room centers
  const fixtureLights = useMemo(
    () =>
      project.objects.filter((obj) => {
        const asset = assetById.get(obj.assetId);
        return asset?.category === 'lighting' || obj.assetId.includes('lamp');
      }),
    [project.objects, assetById],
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
          toneMappingExposure: 1.08,
        }}
        camera={{ fov: 62, near: 0.08, far: 160, position: [9, 6.2, 9] }}
        onPointerMissed={() => {
          if (!gizmoDraggingRef.current) onSelect(null);
        }}
      >
        <RendererConfigController toneMapping={toneMapping} exposure={exposure} />

        <LocalHdriEnvironment
          stylizedPreset={stylizedHdriPreset}
          hdriAsset={hdriAsset}
          intensity={hdriIntensity}
          showBackdrop={showHdriBackdrop}
          center={[bounds.centerX, bounds.centerZ]}
          span={bounds.span}
        />

        {/* Ambient + Sky/Ground Bounce Fill */}
        <ambientLight intensity={project.lighting.ambientIntensity} color={lightColor} />
        <hemisphereLight
          args={[
            stylizedHdriPreset?.midSkyColor ?? '#fffaf0',
            stylizedHdriPreset?.groundColor ?? '#7f7465',
            hemisphereIntensity,
          ]}
        />

        {/* Key Sun Directional Light (dynamically expands shadow frustum & target to match scene) */}
        <SceneSunLight
          bounds={bounds}
          intensity={project.lighting.directionalIntensity}
          color={lightColor}
          shadowsEnabled={project.lighting.shadowsEnabled && renderMode !== 'xray'}
          azimuthDeg={sunAzimuth}
          elevationDeg={sunElevation}
        />

        {/* Cool Sky Counter-Fill opposite sun azimuth for sculptural wall contrast */}
        {rimFillIntensity > 0.01 && (
          <directionalLight
            position={rimFillPos}
            intensity={rimFillIntensity}
            color={stylizedHdriPreset?.rimColor ?? '#dce8ff'}
          />
        )}

        {/* Practical Interior Room & Lamp Fixture Lights */}
        {interiorGlow > 0.02 &&
          roomCenters.map((rc) => (
            <pointLight
              key={`pl-${rc.id}`}
              position={[rc.center[0], Math.max(2.1, project.settings.wallHeight - 0.35), rc.center[1]]}
              intensity={interiorGlow * 3.0}
              distance={Math.max(11, bounds.span * 0.75)}
              decay={2}
              color={interiorLightColor}
            />
          ))}
        {interiorGlow > 0.02 &&
          fixtureLights.map((fx) => (
            <pointLight
              key={`fx-${fx.id}`}
              position={[fx.position[0], Math.max(1.2, fx.position[1] + 1.35), fx.position[2]]}
              intensity={interiorGlow * 1.8}
              distance={5.5}
              decay={2}
              color={interiorLightColor}
            />
          ))}

        {/* Soft Contact Shadows grounding furniture on the floor */}
        {project.lighting.shadowsEnabled && contactShadowsEnabled && renderMode === 'shaded' && (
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
            shaderStyle={shaderStyle}
            renderMode={renderMode}
            maxDepthDist={maxDepthDist}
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
            shaderStyle={shaderStyle}
            renderMode={renderMode}
            maxDepthDist={maxDepthDist}
            walkthrough={walkthrough}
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
            shaderStyle={shaderStyle}
            renderMode={renderMode}
            maxDepthDist={maxDepthDist}
            selected={selected?.kind === 'object' && selected.id === obj.id}
            gizmoActive={gizmoEnabled && !walkthrough}
            gizmoMode={gizmoMode}
            gizmoSpace={gizmoSpace}
            gizmoSnap={gizmoSnap}
            onSelect={() => onSelect({ kind: 'object', id: obj.id })}
            onCommitTransform={
              onUpdateObject ? (patch) => onUpdateObject(obj.id, patch) : undefined
            }
            onGizmoDraggingChange={(dragging) => {
              gizmoDraggingRef.current = dragging;
            }}
          />
        ))}

        <CameraRig
          presetTrigger={presetTrigger}
          bounds={bounds}
          projectId={project.project.id}
          focalLengthMm={focalLengthMm}
          walkthrough={walkthrough}
          gestureHandlerRef={gestureHandlerRef}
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
              title={`Active HDRI: ${stylizedHdriPreset?.name ?? hdriAsset?.name ?? project.lighting.hdriId}`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              HDRI Sky
            </button>
          )}
          {onUpdateLighting && (
            <>
              <div className="mx-1 h-4 w-px bg-stone-200" />
              <label className="flex items-center gap-1 px-1 text-[11px] text-zinc-600" title="Surface shader">
                <span className="font-medium">Shader</span>
                <select
                  value={shaderStyle}
                  onChange={(e) =>
                    onUpdateLighting({
                      shaderStyle: e.target.value as ShaderStyle,
                      renderMode: 'shaded',
                    })
                  }
                  className="rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[11px] font-medium text-zinc-800 focus:border-blue-500 focus:outline-none"
                >
                  {SHADER_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.short}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1 px-1 text-[11px] text-zinc-600" title="Viewport rendering mode">
                <span className="font-medium">Mode</span>
                <select
                  value={renderMode}
                  onChange={(e) =>
                    onUpdateLighting({ renderMode: e.target.value as RenderMode })
                  }
                  className="rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[11px] font-medium text-zinc-800 focus:border-blue-500 focus:outline-none"
                >
                  {RENDER_MODE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.short}
                    </option>
                  ))}
                </select>
              </label>
            </>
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

          {!walkthrough && (
            <button
              type="button"
              onClick={() => setHandGesturesActive((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium shadow-sm transition ${
                handGesturesActive
                  ? 'border-amber-500 bg-amber-500 text-zinc-950'
                  : 'border-stone-200/90 bg-white/95 text-zinc-800 hover:bg-stone-100'
              }`}
              title="Control 3D camera using webcam MediaPipe hand gestures (Pinch: Orbit, Palm: Pan, V-Sign: Zoom)"
            >
              <Hand className="h-3.5 w-3.5" />
              <span>Hand Gestures</span>
            </button>
          )}

          {!walkthrough ? (
            <button
              type="button"
              onClick={() => {
                setHandGesturesActive(false);
                setWalkthrough(true);
              }}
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

      {/* Bottom-Left 3D Transform Gizmo Controls */}
      {!walkthrough && onUpdateObject && (
        <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-2">
          <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-stone-200/90 bg-white/95 p-1 shadow-sm backdrop-blur-xs">
            {(
              [
                { id: 'translate', label: 'Move', keyHint: 'W', icon: <Move className="h-3.5 w-3.5" /> },
                { id: 'rotate', label: 'Rotate', keyHint: 'E', icon: <RotateCw className="h-3.5 w-3.5" /> },
                { id: 'scale', label: 'Scale', keyHint: 'R', icon: <Scaling className="h-3.5 w-3.5" /> },
              ] as const
            ).map((btn) => {
              const active = gizmoEnabled && gizmoMode === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => {
                    if (active) {
                      setGizmoEnabled(false);
                    } else {
                      setGizmoEnabled(true);
                      setGizmoMode(btn.id);
                    }
                  }}
                  title={`${btn.label} gizmo (${btn.keyHint})`}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-zinc-700 hover:bg-stone-100'
                  }`}
                >
                  {btn.icon}
                  <span>{btn.label}</span>
                  <kbd
                    className={`rounded px-1 text-[10px] font-mono ${
                      active ? 'bg-blue-500 text-white' : 'bg-stone-100 text-zinc-500'
                    }`}
                  >
                    {btn.keyHint}
                  </kbd>
                </button>
              );
            })}

            <div className="mx-0.5 h-4 w-px bg-stone-200" />

            <button
              type="button"
              onClick={() => setGizmoSpace((s) => (s === 'world' ? 'local' : 'world'))}
              title="Toggle World / Local gizmo axes (X)"
              className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-stone-100"
            >
              <Globe className="h-3.5 w-3.5 text-zinc-500" />
              <span>{gizmoSpace === 'world' ? 'World' : 'Local'}</span>
            </button>

            <button
              type="button"
              onClick={() => setGizmoSnap((s) => !s)}
              title="Snap (0.1m translate / 15° rotate / 0.05× scale)"
              className={`inline-flex items-center gap-1 rounded px-2 py-1.5 text-[11px] font-medium transition ${
                gizmoSnap
                  ? 'bg-amber-100 text-amber-900'
                  : 'text-zinc-700 hover:bg-stone-100'
              }`}
            >
              <Magnet className="h-3.5 w-3.5" />
              <span>Snap</span>
            </button>

            {selectedObject && (
              <>
                <div className="mx-0.5 h-4 w-px bg-stone-200" />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateObject(selectedObject.id, {
                      position: [selectedObject.position[0], 0, selectedObject.position[2]],
                    })
                  }
                  title="Drop selected object onto floor level (Y = 0)"
                  className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-stone-100"
                >
                  <ArrowDownToLine className="h-3.5 w-3.5 text-zinc-500" />
                  <span>Floor</span>
                </button>
              </>
            )}
          </div>

          <div className="rounded-lg border border-stone-200/80 bg-white/90 px-2.5 py-1.5 text-[11px] text-zinc-600 shadow-2xs backdrop-blur-xs">
            {selectedObject ? (
              <span>
                Gizmo attached to <strong className="font-medium text-zinc-900">{selectedObject.name}</strong>
                {!gizmoEnabled && ' (hidden — press Q or W/E/R)'}
              </span>
            ) : (
              <span>Click any 3D object to show Translate / Rotate / Scale gizmo</span>
            )}
          </div>
        </div>
      )}

      {/* MediaPipe Webcam Hand Gesture PIP */}
      <HandGesturePanel
        active={handGesturesActive && !walkthrough}
        deferCamera={deferCameraPrompt}
        onClose={() => setHandGesturesActive(false)}
        onGestureDelta={(delta) => gestureHandlerRef.current?.(delta)}
        onPermissionStatusChange={onCameraPermissionChange}
      />

      {/* Floating Download Status Banner */}
      {downloadingAssets.length > 0 && (
        <div className="pointer-events-none absolute top-14 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-blue-200 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-blue-900 shadow-md backdrop-blur-xs">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
          <span>
            Downloading <strong>{downloadingAssets[0].name}</strong>
            {downloadingAssets.length > 1 ? ` (+${downloadingAssets.length - 1} more)` : ''}…
          </span>
        </div>
      )}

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
