import { useEffect, useState } from 'react';
import { AssetCategory, AssetEntry, PbrMaps } from '../types/assets';
import { loadPbrMapSet } from './pbrMaterials';

export interface ResolvedAssetData {
  path: string;
  maps?: PbrMaps;
}

export interface DownloadingAssetInfo {
  id: string;
  name: string;
  category: AssetCategory;
}

export interface DownloadStateSnapshot {
  active: DownloadingAssetInfo[];
  errors: Record<string, string>;
}

const resolvedCache = new Map<string, ResolvedAssetData>();
const inflightMap = new Map<string, Promise<ResolvedAssetData>>();
const activeDownloads = new Map<string, DownloadingAssetInfo>();
const errorDownloads = new Map<string, string>();
const listeners = new Set<() => void>();

let cachedSnapshot: DownloadStateSnapshot = { active: [], errors: {} };

function emitChange() {
  cachedSnapshot = {
    active: Array.from(activeDownloads.values()),
    errors: Object.fromEntries(errorDownloads.entries()),
  };
  for (const fn of listeners) {
    fn();
  }
}

function subscribeDownloads(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function isAssetReady(asset?: AssetEntry): boolean {
  if (!asset) return true;
  if (asset.storage !== 'remote') return true;
  return resolvedCache.has(asset.id);
}

export function getCachedResolvedAsset(asset?: AssetEntry): ResolvedAssetData | null {
  if (!asset) return null;
  if (asset.storage !== 'remote') {
    return { path: asset.path, maps: asset.maps };
  }
  return resolvedCache.get(asset.id) ?? null;
}

function getPolyHavenSlug(asset: AssetEntry): string | null {
  if (asset.sourceId.startsWith('polyhaven:')) {
    return asset.sourceId.slice('polyhaven:'.length);
  }
  if (asset.remoteApiUrl) {
    const parts = asset.remoteApiUrl.split('/').filter(Boolean);
    return parts[parts.length - 1] ?? null;
  }
  return null;
}

function findUrlRecursive(node: unknown, predicate: (url: string) => boolean): string | null {
  if (!node || typeof node !== 'object') return null;
  if ('url' in node && typeof (node as { url?: unknown }).url === 'string') {
    const url = (node as { url: string }).url;
    if (predicate(url)) return url;
  }
  for (const val of Object.values(node as Record<string, unknown>)) {
    const found = findUrlRecursive(val, predicate);
    if (found) return found;
  }
  return null;
}

function extractPolyHavenMapUrl(
  filesJson: Record<string, unknown>,
  candidateKeys: string[],
): string | undefined {
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(filesJson)) {
    lowerMap.set(k.toLowerCase(), v);
  }

  for (const key of candidateKeys) {
    const section = lowerMap.get(key.toLowerCase()) as Record<string, unknown> | undefined;
    if (!section || typeof section !== 'object') continue;
    const res1k = (section['1k'] ?? section['2k'] ?? section) as Record<string, unknown>;
    const jpgUrl =
      (res1k?.jpg as { url?: string } | undefined)?.url ??
      (res1k?.png as { url?: string } | undefined)?.url;
    if (jpgUrl) return jpgUrl;
    const fallback = findUrlRecursive(
      res1k,
      (u) => u.endsWith('.jpg') || u.endsWith('.jpeg') || u.endsWith('.png'),
    );
    if (fallback) return fallback;
  }
  return undefined;
}

async function resolvePolyHavenAsset(asset: AssetEntry): Promise<ResolvedAssetData> {
  const slug = getPolyHavenSlug(asset);
  const apiUrl = asset.remoteApiUrl || (slug ? `https://api.polyhaven.com/files/${slug}` : '');
  if (!apiUrl) {
    throw new Error(`No remote link configured for "${asset.name}".`);
  }

  const res = await fetch(apiUrl, { mode: 'cors' });
  if (!res.ok) {
    throw new Error(`Failed to reach Poly Haven API (HTTP ${res.status}).`);
  }
  const filesJson = (await res.json()) as Record<string, unknown>;

  if (asset.type === 'model') {
    const gltfRoot = (filesJson.gltf ?? filesJson.GLTF) as Record<string, unknown> | undefined;
    const tier = (gltfRoot?.['1k'] ?? gltfRoot?.['2k'] ?? gltfRoot) as
      | Record<string, unknown>
      | undefined;
    const modelUrl =
      (tier?.gltf as { url?: string } | undefined)?.url ??
      (tier as { url?: string } | undefined)?.url ??
      findUrlRecursive(tier ?? filesJson, (u) => u.endsWith('.gltf') || u.endsWith('.glb'));

    if (!modelUrl) {
      throw new Error(`No glTF download URL returned for "${asset.name}".`);
    }

    // Fetch .gltf and warm its referenced .bin & texture URIs in browser HTTP cache
    // so the downloading indicator reflects the full model download cleanly.
    const modelRes = await fetch(modelUrl, { mode: 'cors' });
    if (!modelRes.ok) {
      throw new Error(`Failed to download 3D model (HTTP ${modelRes.status}).`);
    }
    if (modelUrl.toLowerCase().endsWith('.gltf')) {
      try {
        const gltfJson = (await modelRes.json()) as {
          buffers?: { uri?: string }[];
          images?: { uri?: string }[];
        };
        const depUris = [
          ...(gltfJson.buffers ?? []).map((b) => b.uri),
          ...(gltfJson.images ?? []).map((img) => img.uri),
        ].filter((u): u is string => Boolean(u && !u.startsWith('data:')));

        await Promise.all(
          depUris.map(async (rel) => {
            const abs = new URL(rel, modelUrl).href;
            const depRes = await fetch(abs, { mode: 'cors' });
            if (depRes.ok) {
              await depRes.arrayBuffer();
            }
          }),
        );
      } catch {
        // Non-fatal: GLTFLoader inside Suspense will still fetch relative assets directly
      }
    } else {
      await modelRes.arrayBuffer();
    }

    return { path: modelUrl };
  }

  if (asset.type === 'hdri') {
    const hdriRoot = (filesJson.hdri ?? filesJson.HDRI) as Record<string, unknown> | undefined;
    const tier = (hdriRoot?.['1k'] ?? hdriRoot?.['2k'] ?? hdriRoot) as
      | Record<string, unknown>
      | undefined;
    const hdrUrl =
      (tier?.hdr as { url?: string } | undefined)?.url ??
      findUrlRecursive(tier ?? filesJson, (u) => u.endsWith('.hdr'));

    if (!hdrUrl) {
      throw new Error(`No HDRI download URL returned for "${asset.name}".`);
    }

    const hdrRes = await fetch(hdrUrl, { mode: 'cors' });
    if (!hdrRes.ok) {
      throw new Error(`Failed to download HDRI (HTTP ${hdrRes.status}).`);
    }
    await hdrRes.arrayBuffer();
    return { path: hdrUrl };
  }

  // PBR material maps
  const diffuse = extractPolyHavenMapUrl(filesJson, [
    'Diffuse',
    'col',
    'albedo',
    'BaseColor',
  ]);
  if (!diffuse) {
    throw new Error(`No diffuse texture returned for "${asset.name}".`);
  }
  const normalMap = extractPolyHavenMapUrl(filesJson, ['nor_gl', 'Normal', 'nor_dx']);
  const roughnessMap = extractPolyHavenMapUrl(filesJson, ['Rough', 'roughness']);
  const aoMap = extractPolyHavenMapUrl(filesJson, ['AO']);

  const maps: PbrMaps = {
    map: diffuse,
    ...(normalMap ? { normalMap } : {}),
    ...(roughnessMap ? { roughnessMap } : {}),
    ...(aoMap ? { aoMap } : {}),
  };

  // Pre-load all PBR textures into pbrMaterials' global GPU texture cache
  await loadPbrMapSet(maps);
  return { path: diffuse, maps };
}

/**
 * Ensures a local or remote asset is downloaded and ready for 3D rendering.
 * Remote assets resolve via their stored API/source link while updating active download status.
 */
export function ensureAssetReady(asset: AssetEntry): Promise<ResolvedAssetData> {
  if (asset.storage !== 'remote') {
    return Promise.resolve({ path: asset.path, maps: asset.maps });
  }

  const cached = resolvedCache.get(asset.id);
  if (cached) return Promise.resolve(cached);

  const existing = inflightMap.get(asset.id);
  if (existing) return existing;

  errorDownloads.delete(asset.id);
  activeDownloads.set(asset.id, {
    id: asset.id,
    name: asset.name,
    category: asset.category,
  });
  emitChange();

  const promise = (async () => {
    try {
      let resolved: ResolvedAssetData;
      if (asset.remoteUrl && asset.type !== 'material') {
        const res = await fetch(asset.remoteUrl, { mode: 'cors' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        resolved = { path: asset.remoteUrl, maps: asset.maps };
      } else {
        resolved = await resolvePolyHavenAsset(asset);
      }
      resolvedCache.set(asset.id, resolved);
      return resolved;
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Failed to download ${asset.name}.`;
      errorDownloads.set(asset.id, msg);
      throw err;
    } finally {
      activeDownloads.delete(asset.id);
      inflightMap.delete(asset.id);
      emitChange();
    }
  })();

  inflightMap.set(asset.id, promise);
  return promise;
}

export function useDownloadingAssets(): DownloadStateSnapshot {
  const [snapshot, setSnapshot] = useState<DownloadStateSnapshot>(cachedSnapshot);

  useEffect(() => {
    setSnapshot(cachedSnapshot);
    return subscribeDownloads(() => {
      setSnapshot(cachedSnapshot);
    });
  }, []);

  return snapshot;
}

/**
 * Resolves a local asset immediately or triggers on-demand remote download
 * when a remote asset is selected or present in a scene.
 */
export function useResolvedAsset(asset?: AssetEntry): {
  resolved: ResolvedAssetData | null;
  downloading: boolean;
  error: string | null;
} {
  const [state, setState] = useState<{
    assetId: string | undefined;
    resolved: ResolvedAssetData | null;
    downloading: boolean;
    error: string | null;
  }>(() => {
    const cached = getCachedResolvedAsset(asset);
    return {
      assetId: asset?.id,
      resolved: cached,
      downloading: Boolean(asset?.storage === 'remote' && !cached),
      error: null,
    };
  });

  useEffect(() => {
    if (!asset) {
      setState({ assetId: undefined, resolved: null, downloading: false, error: null });
      return;
    }

    const immediate = getCachedResolvedAsset(asset);
    if (immediate) {
      setState({ assetId: asset.id, resolved: immediate, downloading: false, error: null });
      return;
    }

    let active = true;
    setState({ assetId: asset.id, resolved: null, downloading: true, error: null });
    ensureAssetReady(asset)
      .then((res) => {
        if (active) {
          setState({ assetId: asset.id, resolved: res, downloading: false, error: null });
        }
      })
      .catch((err) => {
        if (active) {
          setState({
            assetId: asset.id,
            resolved: null,
            downloading: false,
            error: err instanceof Error ? err.message : 'Download failed',
          });
        }
      });

    return () => {
      active = false;
    };
  }, [asset]);

  if (!asset) {
    return { resolved: null, downloading: false, error: null };
  }
  if (asset.storage !== 'remote') {
    return { resolved: { path: asset.path, maps: asset.maps }, downloading: false, error: null };
  }
  if (state.assetId === asset.id) {
    return { resolved: state.resolved, downloading: state.downloading, error: state.error };
  }
  const cached = getCachedResolvedAsset(asset);
  return {
    resolved: cached,
    downloading: !cached,
    error: null,
  };
}
