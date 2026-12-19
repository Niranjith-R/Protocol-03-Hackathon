import * as THREE from 'three';
import { PbrMaps } from '../types/assets';

const textureCache = new Map<string, THREE.Texture>();
const promiseCache = new Map<string, Promise<THREE.Texture>>();
const loader = new THREE.TextureLoader();

function cacheKey(url: string, isColor: boolean): string {
  return `${url}|${isColor ? 'srgb' : 'lin'}`;
}

/**
 * Loads and caches a PBR texture globally (deduplicating in-flight requests)
 * without disposing shared GPU textures across React StrictMode double-renders.
 */
export function loadCachedTexture(url: string, isColor = false): Promise<THREE.Texture> {
  const key = cacheKey(url, isColor);
  const existing = textureCache.get(key);
  if (existing) return Promise.resolve(existing);

  const inFlight = promiseCache.get(key);
  if (inFlight) return inFlight;

  const p = new Promise<THREE.Texture>((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 8;
        tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.needsUpdate = true;
        textureCache.set(key, tex);
        promiseCache.delete(key);
        resolve(tex);
      },
      undefined,
      (err) => {
        promiseCache.delete(key);
        reject(err);
      },
    );
  });

  promiseCache.set(key, p);
  return p;
}

export function getCachedPbrMapSet(maps?: PbrMaps): {
  map: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
  aoMap?: THREE.Texture;
} | null {
  if (!maps?.map) return null;
  const map = textureCache.get(cacheKey(maps.map, true));
  if (!map) return null;
  const normalMap = maps.normalMap ? textureCache.get(cacheKey(maps.normalMap, false)) : undefined;
  if (maps.normalMap && !normalMap) return null;
  const roughnessMap = maps.roughnessMap
    ? textureCache.get(cacheKey(maps.roughnessMap, false))
    : undefined;
  if (maps.roughnessMap && !roughnessMap) return null;
  const aoMap = maps.aoMap ? textureCache.get(cacheKey(maps.aoMap, false)) : undefined;
  if (maps.aoMap && !aoMap) return null;
  return { map, normalMap, roughnessMap, aoMap };
}

export async function loadPbrMapSet(maps: PbrMaps): Promise<{
  map: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
  aoMap?: THREE.Texture;
}> {
  const [map, normalMap, roughnessMap, aoMap] = await Promise.all([
    loadCachedTexture(maps.map, true),
    maps.normalMap ? loadCachedTexture(maps.normalMap, false) : Promise.resolve(undefined),
    maps.roughnessMap ? loadCachedTexture(maps.roughnessMap, false) : Promise.resolve(undefined),
    maps.aoMap ? loadCachedTexture(maps.aoMap, false) : Promise.resolve(undefined),
  ]);
  return { map, normalMap, roughnessMap, aoMap };
}

/**
 * Builds a BoxGeometry with world-meter aligned UVs so adjacent wall segments,
 * window sills, and lintels share seamless texture scale with zero stretching.
 */
export function createWorldAlignedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  offsetX = 0,
  offsetY = 0,
  uvScale = 0.45,
): THREE.BoxGeometry {
  // Create geometry centered at origin for proper positioning
  const geo = new THREE.BoxGeometry(width, height, depth);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));

    // UVs are relative to world position - the offset is added when positioning the mesh
    if (ny > 0.5) {
      // Top / bottom cap - use X/Z plane for floor/ceiling textures
      uv.setXY(i, x * uvScale + offsetX * uvScale, z * uvScale);
    } else if (nx > 0.5) {
      // Left / right jamb face (side of wall) - use Z/Y
      uv.setXY(i, z * uvScale, (y + offsetY) * uvScale);
    } else {
      // Front / back main wall face - use local X (along wall length) and Y (vertical)
      // Note: for walls, the mesh will be positioned, so we don't add offsetX here
      uv.setXY(i, x * uvScale, y * uvScale);
    }
  }

  uv.needsUpdate = true;
  // Duplicate uv into uv2 for aoMap support
  geo.setAttribute('uv2', uv.clone());
  return geo;
}
