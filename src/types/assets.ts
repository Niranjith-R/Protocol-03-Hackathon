export type AssetCategory =
  | 'furniture'
  | 'doors'
  | 'windows'
  | 'plants'
  | 'lighting'
  | 'materials'
  | 'hdri';

export interface PbrMaps {
  map: string;
  normalMap?: string;
  roughnessMap?: string;
  aoMap?: string;
  metalnessMap?: string;
  displacementMap?: string;
}

export interface AssetEntry {
  id: string;
  name: string;
  category: AssetCategory;
  subcategory: string;
  provider: string;
  sourceId: string;
  sourceUrl?: string;
  license: string;
  attribution?: string;
  format: string;
  type: 'model' | 'material' | 'hdri';
  path: string;
  maps?: PbrMaps;
  thumbnail?: string;
  storage?: 'local' | 'remote';
  remoteApiUrl?: string;
  remoteUrl?: string;
}

export interface AssetManifest {
  version: number;
  assets: AssetEntry[];
}
