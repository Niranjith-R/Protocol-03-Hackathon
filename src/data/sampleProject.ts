import { FloorPlanProject } from '../types/floorplan';

/**
 * Generates a crisp architectural blueprint image data URL matching the sample
 * two-room apartment geometry so Stage A/B/C demonstrate the full plan-to-3D flow.
 */
export function generateSamplePlanImageDataUrl(): string {
  const ppm = 80; // 80 px per meter
  const pad = 64;
  const planW = 8.4 * ppm;
  const planH = 5.2 * ppm;
  const width = Math.round(planW + pad * 2);
  const height = Math.round(planH + pad * 2);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Paper background
  ctx.fillStyle = '#faf9f5';
  ctx.fillRect(0, 0, width, height);

  // Faint drafting grid
  ctx.strokeStyle = '#ece9df';
  ctx.lineWidth = 1;
  for (let x = pad % 40; x < width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = pad % 40; y < height; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const toPx = (x: number, z: number): [number, number] => [pad + x * ppm, pad + z * ppm];

  // Room fills
  const [lx0, lz0] = toPx(0, 0);
  const [lx1, lz1] = toPx(5.2, 5.2);
  ctx.fillStyle = '#f2ede2';
  ctx.fillRect(lx0, lz0, lx1 - lx0, lz1 - lz0);

  const [bx0, bz0] = toPx(5.2, 0);
  const [bx1, bz1] = toPx(8.4, 5.2);
  ctx.fillStyle = '#eaeef4';
  ctx.fillRect(bx0, bz0, bx1 - bx0, bz1 - bz0);

  // Room labels
  ctx.fillStyle = '#64748b';
  ctx.font = '600 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LIVING & DINING (5.2m × 5.2m)', (lx0 + lx1) / 2, (lz0 + lz1) / 2 - 4);
  ctx.fillText('BEDROOM (3.2m × 5.2m)', (bx0 + bx1) / 2, (bz0 + bz1) / 2 - 4);

  // Thick architectural walls
  ctx.strokeStyle = '#1e293b';
  ctx.lineCap = 'square';
  ctx.lineWidth = 0.18 * ppm;
  ctx.strokeRect(lx0, lz0, bx1 - lx0, bz1 - lz0);

  // Divider wall
  ctx.lineWidth = 0.14 * ppm;
  ctx.beginPath();
  ctx.moveTo(bx0, bz0);
  ctx.lineTo(bx0, bz1);
  ctx.stroke();

  // Punch visual gaps for openings on blueprint
  const drawOpeningGap = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    offset: number,
    w: number,
    kind: 'door' | 'window',
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const [sx, sz] = toPx(x1 + ux * offset, z1 + uz * offset);
    const [ex, ez] = toPx(x1 + ux * (offset + w), z1 + uz * (offset + w));

    ctx.strokeStyle = '#faf9f5';
    ctx.lineWidth = 0.22 * ppm;
    ctx.beginPath();
    ctx.moveTo(sx, sz);
    ctx.lineTo(ex, ez);
    ctx.stroke();

    if (kind === 'window') {
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx, sz);
      ctx.lineTo(ex, ez);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(sx, sz);
      ctx.lineTo(ex, ez);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  };

  drawOpeningGap(0, 0, 5.2, 0, 1.4, 2.0, 'window');
  drawOpeningGap(5.2, 0, 8.4, 0, 0.9, 1.4, 'window');
  drawOpeningGap(5.2, 5.2, 0, 5.2, 3.6, 1.0, 'door');
  drawOpeningGap(5.2, 5.2, 0, 5.2, 1.0, 1.6, 'window');
  drawOpeningGap(5.2, 0, 5.2, 5.2, 2.0, 0.95, 'door');

  // Dimension bar
  ctx.fillStyle = '#475569';
  ctx.font = '11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('8.40 m', pad, height - 22);
  ctx.fillText('SCALE 1:50  |  80 px/m', width - 210, height - 22);

  return canvas.toDataURL('image/png');
}

export function createSampleProject(): FloorPlanProject {
  return {
    project: {
      id: 'sample-apartment-01',
      name: 'Two-Room Modern Apartment',
      units: 'meters',
      pixelsPerMeter: 80,
      imageWidth: Math.round(8.4 * 80 + 128),
      imageHeight: Math.round(5.2 * 80 + 128),
      imageOriginOffset: [64, 64],
    },
    settings: {
      wallHeight: 2.8,
      wallThickness: 0.16,
      floorThickness: 0.12,
      showCeiling: false,
    },
    lighting: {
      ambientIntensity: 0.34,
      directionalIntensity: 1.85,
      colorTemperature: 5000,
      shadowsEnabled: true,
      hdriId: 'stylized-golden-dusk',
      hdriIntensity: 0.85,
      interiorGlow: 0.8,
      showHdriBackdrop: true,
      shaderStyle: 'stylized',
      renderMode: 'shaded',
      toneMapping: 'aces',
      exposure: 1.08,
      sunAzimuth: 42,
      sunElevation: 48,
      hemisphereIntensity: 0.45,
      rimFillIntensity: 0.38,
      contactShadowsEnabled: true,
      interiorLightColor: '#ffd6a0',
    },
    rooms: [
      {
        id: 'room-living',
        name: 'Living & Dining',
        polygon: [
          [0, 0],
          [5.2, 0],
          [5.2, 5.2],
          [0, 5.2],
        ],
        floorMaterialId: 'ph-herringbone-parquet',
      },
      {
        id: 'room-bedroom',
        name: 'Bedroom',
        polygon: [
          [5.2, 0],
          [8.4, 0],
          [8.4, 5.2],
          [5.2, 5.2],
        ],
        floorMaterialId: 'ph-plank-flooring-02',
      },
    ],
    walls: [
      {
        id: 'wall-north-living',
        start: [0, 0],
        end: [5.2, 0],
        thickness: 0.18,
        height: 2.8,
        materialId: 'ph-white-plaster-02',
      },
      {
        id: 'wall-north-bed',
        start: [5.2, 0],
        end: [8.4, 0],
        thickness: 0.18,
        height: 2.8,
        materialId: 'ph-white-plaster-02',
      },
      {
        id: 'wall-east',
        start: [8.4, 0],
        end: [8.4, 5.2],
        thickness: 0.18,
        height: 2.8,
        materialId: 'ph-blue-plaster-wall',
      },
      {
        id: 'wall-south-bed',
        start: [8.4, 5.2],
        end: [5.2, 5.2],
        thickness: 0.18,
        height: 2.8,
        materialId: 'ph-white-plaster-02',
      },
      {
        id: 'wall-south-living',
        start: [5.2, 5.2],
        end: [0, 5.2],
        thickness: 0.18,
        height: 2.8,
        materialId: 'ph-white-plaster-02',
      },
      {
        id: 'wall-west',
        start: [0, 5.2],
        end: [0, 0],
        thickness: 0.18,
        height: 2.8,
        materialId: 'ph-whitewashed-brick',
      },
      {
        id: 'wall-divider',
        start: [5.2, 0],
        end: [5.2, 5.2],
        thickness: 0.14,
        height: 2.8,
        materialId: 'ph-beige-wall-001',
      },
    ],
    openings: [
      {
        id: 'open-win-living-n',
        type: 'window',
        wallId: 'wall-north-living',
        offset: 1.4,
        width: 2.0,
        height: 1.35,
        sillHeight: 0.9,
        assetId: 'window-wide-4m',
      },
      {
        id: 'open-win-bed-n',
        type: 'window',
        wallId: 'wall-north-bed',
        offset: 0.9,
        width: 1.4,
        height: 1.35,
        sillHeight: 0.9,
        assetId: 'window-casement',
      },
      {
        id: 'open-door-entry',
        type: 'door',
        wallId: 'wall-south-living',
        offset: 3.6,
        width: 1.0,
        height: 2.1,
        sillHeight: 0,
        assetId: 'door-classic',
      },
      {
        id: 'open-win-living-s',
        type: 'window',
        wallId: 'wall-south-living',
        offset: 1.0,
        width: 1.6,
        height: 1.35,
        sillHeight: 0.9,
        assetId: 'window-casement',
      },
      {
        id: 'open-door-bedroom',
        type: 'door',
        wallId: 'wall-divider',
        offset: 2.0,
        width: 0.95,
        height: 2.1,
        sillHeight: 0,
        assetId: 'door-classic',
      },
    ],
    objects: [
      {
        id: 'obj-sofa-main',
        assetId: 'sofa-chesterfield',
        name: 'Chesterfield Sofa',
        position: [1.95, 0, 1.3],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'obj-coffee-table',
        assetId: 'table-coffee-modern',
        name: 'Coffee Table',
        position: [1.95, 0, 2.4],
        rotation: [0, Math.PI / 2, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'obj-armchair',
        assetId: 'chair-modern-arm',
        name: 'Modern Armchair',
        position: [3.35, 0, 2.25],
        rotation: [0, -Math.PI / 2.6, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'obj-floor-lamp',
        assetId: 'lamp-floor-cozy',
        name: 'Corner Floor Lamp',
        position: [0.55, 0, 0.6],
        rotation: [0, 0.4, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'obj-plant-living',
        assetId: 'plant-potted-01',
        name: 'Ficus Potted Plant',
        position: [4.55, 0, 0.65],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'obj-cabinet-living',
        assetId: 'storage-cabinet-modern',
        name: 'Media Cabinet',
        position: [0.55, 0, 3.3],
        rotation: [0, Math.PI / 2, 0],
        scale: [0.75, 0.95, 0.9],
      },
      {
        id: 'obj-dining-table',
        assetId: 'table-dining-round',
        name: 'Round Dining Table',
        position: [3.75, 0, 3.85],
        rotation: [0, 0, 0],
        scale: [1.1, 1, 1.1],
      },
      {
        id: 'obj-dining-chair-1',
        assetId: 'chair-dining-cozy',
        name: 'Dining Chair 1',
        position: [3.1, 0, 3.85],
        rotation: [0, Math.PI / 2, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'obj-dining-chair-2',
        assetId: 'chair-dining-cozy',
        name: 'Dining Chair 2',
        position: [4.4, 0, 3.85],
        rotation: [0, -Math.PI / 2, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'obj-bed-main',
        assetId: 'bed-modern-double',
        name: 'Modern Double Bed',
        position: [7.1, 0, 2.25],
        rotation: [0, -Math.PI / 2, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'obj-bedside-table',
        assetId: 'table-side-cozy',
        name: 'Bedside Table',
        position: [7.75, 0, 0.95],
        rotation: [0, -Math.PI / 2, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'obj-bedside-lamp',
        assetId: 'lamp-table-cozy',
        name: 'Bedside Lamp',
        position: [7.75, 0.55, 0.95],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'obj-wardrobe',
        assetId: 'storage-wardrobe-cozy',
        name: 'Bedroom Wardrobe',
        position: [6.8, 0, 4.65],
        rotation: [0, Math.PI, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'obj-plant-bed',
        assetId: 'plant-potted-01',
        name: 'Ficus Potted Plant',
        position: [5.75, 0, 4.65],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
    ],
  };
}
