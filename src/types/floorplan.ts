/**
 * Coordinate convention:
 * - 2D plan uses [x, z] in meters (+x East, +z South).
 * - 3D scene uses [x, y, z] in meters (+y vertical up, y=0 is top of floor slab).
 */

export type Point2D = [number, number];
export type Vec3 = [number, number, number];

export type WorkflowStage = 'upload' | 'review' | 'edit' | 'view3d';

export interface ProjectMeta {
  id: string;
  name: string;
  units: 'meters';
  pixelsPerMeter: number;
  imageWidth?: number;
  imageHeight?: number;
  imageOriginOffset?: Point2D;
  sourceImageDataUrl?: string;
}

export interface ProjectSettings {
  wallHeight: number;
  wallThickness: number;
  floorThickness: number;
  showCeiling: boolean;
}

export type ShaderStyle =
  | 'stylized'
  | 'cel'
  | 'maquette'
  | 'blueprint'
  | 'halftone'
  | 'pbr';

export type RenderMode =
  | 'shaded'
  | 'clay-wire'
  | 'wireframe'
  | 'normals'
  | 'xray'
  | 'depth';

export type ToneMappingMode = 'aces' | 'agx' | 'neutral' | 'reinhard' | 'linear';

export interface LightingSettings {
  ambientIntensity: number;
  directionalIntensity: number;
  colorTemperature: number; // Kelvin, e.g., 2700..7500
  shadowsEnabled: boolean;
  hdriId: string;
  hdriIntensity?: number;
  interiorGlow?: number;
  showHdriBackdrop?: boolean;
  shaderStyle?: ShaderStyle;
  renderMode?: RenderMode;
  toneMapping?: ToneMappingMode;
  exposure?: number;
  sunAzimuth?: number;
  sunElevation?: number;
  hemisphereIntensity?: number;
  rimFillIntensity?: number;
  contactShadowsEnabled?: boolean;
  interiorLightColor?: string;
}

export interface Room {
  id: string;
  name: string;
  polygon: Point2D[];
  floorMaterialId: string;
}

export interface Wall {
  id: string;
  start: Point2D;
  end: Point2D;
  thickness: number;
  height: number;
  materialId: string;
}

export interface Opening {
  id: string;
  type: 'door' | 'window';
  wallId: string;
  /** Distance in meters from wall.start along wall direction to opening start edge */
  offset: number;
  width: number;
  height: number;
  /** Height from floor to bottom of opening (0 for doors, ~0.9 for windows) */
  sillHeight: number;
  assetId: string;
}

export interface SceneObject {
  id: string;
  assetId: string;
  name: string;
  position: Vec3;
  rotation: Vec3; // Euler XYZ radians
  scale: Vec3;
  colorTint?: string | null;
}

export interface FloorPlanProject {
  project: ProjectMeta;
  settings: ProjectSettings;
  lighting: LightingSettings;
  rooms: Room[];
  walls: Wall[];
  openings: Opening[];
  objects: SceneObject[];
}

export type SelectedElement =
  | { kind: 'wall'; id: string }
  | { kind: 'room'; id: string }
  | { kind: 'opening'; id: string }
  | { kind: 'object'; id: string }
  | null;
