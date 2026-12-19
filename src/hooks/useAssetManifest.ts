import { useEffect, useMemo, useState } from 'react';
import { AssetCategory, AssetEntry, AssetManifest, PbrMaps } from '../types/assets';
import { withBaseUrl } from '../utils/assetUrl';

function normalizeAssetEntry(entry: AssetEntry): AssetEntry {
  const maps: PbrMaps | undefined = entry.maps
    ? {
        map: withBaseUrl(entry.maps.map),
        ...(entry.maps.normalMap ? { normalMap: withBaseUrl(entry.maps.normalMap) } : {}),
        ...(entry.maps.roughnessMap ? { roughnessMap: withBaseUrl(entry.maps.roughnessMap) } : {}),
        ...(entry.maps.aoMap ? { aoMap: withBaseUrl(entry.maps.aoMap) } : {}),
        ...(entry.maps.metalnessMap ? { metalnessMap: withBaseUrl(entry.maps.metalnessMap) } : {}),
        ...(entry.maps.displacementMap
          ? { displacementMap: withBaseUrl(entry.maps.displacementMap) }
          : {}),
      }
    : undefined;

  return {
    ...entry,
    path: withBaseUrl(entry.path),
    ...(entry.thumbnail ? { thumbnail: withBaseUrl(entry.thumbnail) } : {}),
    ...(maps ? { maps } : {}),
  };
}

export function useAssetManifest() {
  const [assets, setAssets] = useState<AssetEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(withBaseUrl('/assets/manifest/assets.json'))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<AssetManifest>;
      })
      .then((data) => {
        if (!active) return;
        setAssets((data.assets ?? []).map(normalizeAssetEntry));
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load asset manifest.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const byId = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets]);

  const byCategory = useMemo(() => {
    const map = new Map<AssetCategory, AssetEntry[]>();
    for (const a of assets) {
      const list = map.get(a.category) ?? [];
      list.push(a);
      map.set(a.category, list);
    }
    return map;
  }, [assets]);

  return { assets, byId, byCategory, loading, error };
}
