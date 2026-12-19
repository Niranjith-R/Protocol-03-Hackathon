import { Point2D, Room, SceneObject, Wall } from '../types/floorplan';
import { snapValue } from './geometry';
import { assignRoomRolesAndMaterials, assignVariedWallMaterials, autoFurnishRooms } from './autoFurnish';

export interface DetectionResult {
  imageWidth: number;
  imageHeight: number;
  pixelsPerMeter: number;
  originOffset: Point2D;
  walls: Wall[];
  rooms: Room[];
  objects: SceneObject[];
  summary: string;
}

interface RawSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  orientation: 'h' | 'v';
}

function mergeCollinearSegments(segments: RawSegment[], tol = 8, gapTol = 12): RawSegment[] {
  const horiz = segments.filter((s) => s.orientation === 'h').sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1);
  const vert = segments.filter((s) => s.orientation === 'v').sort((a, b) => a.x1 - b.x1 || a.y1 - b.y1);

  const merged: RawSegment[] = [];

  // Merge horizontal
  const hGroups: RawSegment[][] = [];
  for (const seg of horiz) {
    const group = hGroups.find((g) => Math.abs(g[0].y1 - seg.y1) <= tol);
    if (group) group.push(seg);
    else hGroups.push([seg]);
  }
  for (const group of hGroups) {
    group.sort((a, b) => a.x1 - b.x1);
    const avgY = group.reduce((acc, s) => acc + s.y1, 0) / group.length;
    let cur = { ...group[0], y1: avgY, y2: avgY };
    for (let i = 1; i < group.length; i++) {
      const next = group[i];
      if (next.x1 <= cur.x2 + gapTol) {
        cur.x2 = Math.max(cur.x2, next.x2);
      } else {
        if (cur.x2 - cur.x1 >= 24) merged.push(cur);
        cur = { ...next, y1: avgY, y2: avgY };
      }
    }
    if (cur.x2 - cur.x1 >= 24) merged.push(cur);
  }

  // Merge vertical
  const vGroups: RawSegment[][] = [];
  for (const seg of vert) {
    const group = vGroups.find((g) => Math.abs(g[0].x1 - seg.x1) <= tol);
    if (group) group.push(seg);
    else vGroups.push([seg]);
  }
  for (const group of vGroups) {
    group.sort((a, b) => a.y1 - b.y1);
    const avgX = group.reduce((acc, s) => acc + s.x1, 0) / group.length;
    let cur = { ...group[0], x1: avgX, x2: avgX };
    for (let i = 1; i < group.length; i++) {
      const next = group[i];
      if (next.y1 <= cur.y2 + gapTol) {
        cur.y2 = Math.max(cur.y2, next.y2);
      } else {
        if (cur.y2 - cur.y1 >= 24) merged.push(cur);
        cur = { ...next, x1: avgX, x2: avgX };
      }
    }
    if (cur.y2 - cur.y1 >= 24) merged.push(cur);
  }

  return merged;
}

/**
 * Lightweight browser-side floor plan preprocessor & wall line detector:
 * 1. Downscales image to <= 640px wide for responsive processing.
 * 2. Converts to luminance & applies adaptive darkness threshold.
 * 3. Scans horizontal & vertical dark pixel runs to extract dominant wall segments.
 * 4. Normalizes pixel coordinates to meters and synthesizes an editable floor region.
 */
export async function detectFloorPlanGeometry(
  imageDataUrl: string,
  defaultWallHeight = 2.8,
  defaultWallThickness = 0.16,
): Promise<DetectionResult> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode floor plan image.'));
    el.src = imageDataUrl;
  });

  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;
  const maxDim = 600;
  const scale = Math.min(1, maxDim / Math.max(origW, origH));
  const w = Math.max(32, Math.round(origW * scale));
  const h = Math.max(32, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable for preprocessing.');
  }

  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  // Grayscale luminance + histogram to find adaptive dark-wall threshold
  const lum = new Uint8Array(w * h);
  let mean = 0;
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const a = data[i * 4 + 3];
    const v = a < 40 ? 255 : Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    lum[i] = v;
    mean += v;
  }
  mean /= w * h;
  const darkThresh = Math.max(70, Math.min(165, Math.round(mean * 0.65)));

  const isDark = (x: number, y: number) => lum[y * w + x] < darkThresh;

  const rawSegments: RawSegment[] = [];
  const minRunPx = Math.max(22, Math.round(Math.min(w, h) * 0.08));

  // Scan horizontal runs (step 2px for speed)
  for (let y = 2; y < h - 2; y += 2) {
    let runStart = -1;
    let gap = 0;
    for (let x = 0; x < w; x++) {
      const dark = isDark(x, y) || isDark(x, y - 1) || isDark(x, y + 1);
      if (dark) {
        if (runStart < 0) runStart = x;
        gap = 0;
      } else if (runStart >= 0) {
        gap++;
        if (gap > 3) {
          const endX = x - gap;
          if (endX - runStart >= minRunPx) {
            rawSegments.push({ x1: runStart, y1: y, x2: endX, y2: y, orientation: 'h' });
          }
          runStart = -1;
          gap = 0;
        }
      }
    }
    if (runStart >= 0 && w - 1 - runStart >= minRunPx) {
      rawSegments.push({ x1: runStart, y1: y, x2: w - 1, y2: y, orientation: 'h' });
    }
  }

  // Scan vertical runs (step 2px)
  for (let x = 2; x < w - 2; x += 2) {
    let runStart = -1;
    let gap = 0;
    for (let y = 0; y < h; y++) {
      const dark = isDark(x, y) || isDark(x - 1, y) || isDark(x + 1, y);
      if (dark) {
        if (runStart < 0) runStart = y;
        gap = 0;
      } else if (runStart >= 0) {
        gap++;
        if (gap > 3) {
          const endY = y - gap;
          if (endY - runStart >= minRunPx) {
            rawSegments.push({ x1: x, y1: runStart, x2: x, y2: endY, orientation: 'v' });
          }
          runStart = -1;
          gap = 0;
        }
      }
    }
    if (runStart >= 0 && h - 1 - runStart >= minRunPx) {
      rawSegments.push({ x1: x, y1: runStart, x2: x, y2: h - 1, orientation: 'v' });
    }
  }

  const merged = mergeCollinearSegments(rawSegments, 8, 14)
    .sort((a, b) => Math.hypot(b.x2 - b.x1, b.y2 - b.y1) - Math.hypot(a.x2 - a.x1, a.y2 - a.y1))
    .slice(0, 42);

  // Estimate realistic floor-plan world scale instead of cramping into 9m.
  // 1) Look at gaps between adjacent parallel horizontal/vertical wall lines (typical room width ~3.6m).
  const hYs = merged.filter((s) => s.orientation === 'h').map((s) => s.y1).sort((a, b) => a - b);
  const vXs = merged.filter((s) => s.orientation === 'v').map((s) => s.x1).sort((a, b) => a - b);
  const roomGapsPx: number[] = [];
  const minRoomGapPx = Math.min(w, h) * 0.08;
  for (let i = 1; i < hYs.length; i++) {
    const d = hYs[i] - hYs[i - 1];
    if (d >= minRoomGapPx) roomGapsPx.push(d);
  }
  for (let i = 1; i < vXs.length; i++) {
    const d = vXs[i] - vXs[i - 1];
    if (d >= minRoomGapPx) roomGapsPx.push(d);
  }

  let targetMeters = merged.length >= 10 ? 18.0 : merged.length >= 6 ? 14.0 : 11.0;
  if (roomGapsPx.length >= 2) {
    roomGapsPx.sort((a, b) => a - b);
    const medianGapScaled = roomGapsPx[Math.floor(roomGapsPx.length / 2)];
    const medianGapOrig = medianGapScaled / scale;
    const estPpm = medianGapOrig / 3.6; // typical room span ~3.6m
    const estLargestMeters = Math.max(origW, origH) / Math.max(1e-3, estPpm);
    targetMeters = Math.max(11.0, Math.min(28.0, estLargestMeters));
  }
  const pixelsPerMeter = Math.max(origW, origH) / targetMeters;

  if (merged.length < 3) {
    // Honest fallback: create an editable two-zone starter floor plan to trace or adjust
    const marginX = origW * 0.12;
    const marginY = origH * 0.12;
    const rw = snapValue((origW - marginX * 2) / pixelsPerMeter, 0.1);
    const rh = snapValue((origH - marginY * 2) / pixelsPerMeter, 0.1);
    const splitX = snapValue(rw * 0.58, 0.1);
    const originOffset: Point2D = [marginX, marginY];
    const walls: Wall[] = [
      { id: 'wall-1', start: [0, 0], end: [rw, 0], thickness: defaultWallThickness, height: defaultWallHeight, materialId: 'ph-white-plaster-02' },
      { id: 'wall-2', start: [rw, 0], end: [rw, rh], thickness: defaultWallThickness, height: defaultWallHeight, materialId: 'ph-white-plaster-02' },
      { id: 'wall-3', start: [rw, rh], end: [0, rh], thickness: defaultWallThickness, height: defaultWallHeight, materialId: 'ph-white-plaster-02' },
      { id: 'wall-4', start: [0, rh], end: [0, 0], thickness: defaultWallThickness, height: defaultWallHeight, materialId: 'ph-white-plaster-02' },
      { id: 'wall-5', start: [splitX, 0], end: [splitX, rh], thickness: defaultWallThickness * 0.85, height: defaultWallHeight, materialId: 'ph-beige-wall-001' },
    ];
    const rawRooms: Room[] = [
      { id: 'room-1', name: 'Living Area', polygon: [[0, 0], [splitX, 0], [splitX, rh], [0, rh]], floorMaterialId: 'ph-herringbone-parquet' },
      { id: 'room-2', name: 'Bedroom', polygon: [[splitX, 0], [rw, 0], [rw, rh], [splitX, rh]], floorMaterialId: 'ph-plank-flooring-02' },
    ];
    const { rooms, roles } = assignRoomRolesAndMaterials(rawRooms);
    const variedWalls = assignVariedWallMaterials(walls, rooms);
    const objects = autoFurnishRooms(rooms, variedWalls, roles);
    return {
      imageWidth: origW,
      imageHeight: origH,
      pixelsPerMeter,
      originOffset,
      walls: variedWalls,
      rooms,
      objects,
      summary: 'Low-contrast plan detected; created a furnished two-room starter layout to trace or adjust manually.',
    };
  }

  // Convert merged scaled segments back to original image pixels
  const inv = 1 / scale;
  let minPxX = Infinity;
  let minPxY = Infinity;
  let maxPxX = -Infinity;
  let maxPxY = -Infinity;
  const origSegs = merged.map((s) => {
    const x1 = s.x1 * inv;
    const y1 = s.y1 * inv;
    const x2 = s.x2 * inv;
    const y2 = s.y2 * inv;
    minPxX = Math.min(minPxX, x1, x2);
    minPxY = Math.min(minPxY, y1, y2);
    maxPxX = Math.max(maxPxX, x1, x2);
    maxPxY = Math.max(maxPxY, y1, y2);
    return { x1, y1, x2, y2, orientation: s.orientation };
  });

  const originOffset: Point2D = [minPxX, minPxY];
  const walls: Wall[] = origSegs.map((s, idx) => ({
    id: `wall-det-${idx + 1}`,
    start: [snapValue((s.x1 - minPxX) / pixelsPerMeter, 0.05), snapValue((s.y1 - minPxY) / pixelsPerMeter, 0.05)],
    end: [snapValue((s.x2 - minPxX) / pixelsPerMeter, 0.05), snapValue((s.y2 - minPxY) / pixelsPerMeter, 0.05)],
    thickness: defaultWallThickness,
    height: defaultWallHeight,
    materialId: 'ph-white-plaster-02',
  }));

  const spanW = Math.max(2, snapValue((maxPxX - minPxX) / pixelsPerMeter, 0.1));
  const spanH = Math.max(2, snapValue((maxPxY - minPxY) / pixelsPerMeter, 0.1));

  // Extract distinct enclosed room regions from interior walls (bridging doorways via BSP & grid)
  const rawRooms = extractRoomRegionsFromWalls(walls, spanW, spanH);
  const { rooms, roles } = assignRoomRolesAndMaterials(rawRooms);
  const variedWalls = assignVariedWallMaterials(walls, rooms);
  const objects = autoFurnishRooms(rooms, variedWalls, roles);

  return {
    imageWidth: origW,
    imageHeight: origH,
    pixelsPerMeter,
    originOffset,
    walls: variedWalls,
    rooms,
    objects,
    summary: `Detected ${variedWalls.length} walls with varied finishes, ${rooms.length} room zones, and placed ${objects.length} starter furniture pieces.`,
  };
}

interface Box2D {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/**
 * Recursively partitions the plan footprint along the strongest interior wall segments
 * so multi-room plans produce distinct Room polygons (and varied floor materials)
 * instead of a single floor slab.
 */
function extractRoomRegionsFromWalls(walls: Wall[], spanW: number, spanH: number): Room[] {
  const minRoomSide = 1.6;
  const boxes: Box2D[] = [{ x0: 0, z0: 0, x1: spanW, z1: spanH }];

  // Collect strong interior split candidates from detected walls
  const vSplits: { coord: number; coverage: number }[] = [];
  const hSplits: { coord: number; coverage: number }[] = [];

  for (const w of walls) {
    const dx = Math.abs(w.end[0] - w.start[0]);
    const dz = Math.abs(w.end[1] - w.start[1]);
    if (dx < 0.25 && dz >= 1.2) {
      const cx = (w.start[0] + w.end[0]) / 2;
      if (cx > minRoomSide && cx < spanW - minRoomSide) {
        vSplits.push({ coord: cx, coverage: dz });
      }
    } else if (dz < 0.25 && dx >= 1.2) {
      const cz = (w.start[1] + w.end[1]) / 2;
      if (cz > minRoomSide && cz < spanH - minRoomSide) {
        hSplits.push({ coord: cz, coverage: dx });
      }
    }
  }

  // Merge nearby candidate split lines within 0.7m
  const dedupe = (items: { coord: number; coverage: number }[]) => {
    const sorted = [...items].sort((a, b) => b.coverage - a.coverage);
    const out: { coord: number; coverage: number }[] = [];
    for (const it of sorted) {
      if (!out.some((o) => Math.abs(o.coord - it.coord) < 0.75)) out.push(it);
    }
    return out;
  };

  const cleanVSplits = dedupe(vSplits).slice(0, 6);
  const cleanHSplits = dedupe(hSplits).slice(0, 6);

  // Apply BSP splits where a wall spans a significant share of the current box
  for (const sp of cleanVSplits) {
    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i];
      if (sp.coord - b.x0 >= minRoomSide && b.x1 - sp.coord >= minRoomSide) {
        const overlappingLen = walls
          .filter((w) => Math.abs((w.start[0] + w.end[0]) / 2 - sp.coord) < 0.4)
          .reduce((sum, w) => {
            const minZ = Math.min(w.start[1], w.end[1]);
            const maxZ = Math.max(w.start[1], w.end[1]);
            return sum + Math.max(0, Math.min(b.z1, maxZ) - Math.max(b.z0, minZ));
          }, 0);
        if (overlappingLen >= (b.z1 - b.z0) * 0.42) {
          boxes.splice(i, 1, { x0: b.x0, z0: b.z0, x1: sp.coord, z1: b.z1 }, { x0: sp.coord, z0: b.z0, x1: b.x1, z1: b.z1 });
        }
      }
    }
  }

  for (const sp of cleanHSplits) {
    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i];
      if (sp.coord - b.z0 >= minRoomSide && b.z1 - sp.coord >= minRoomSide) {
        const overlappingLen = walls
          .filter((w) => Math.abs((w.start[1] + w.end[1]) / 2 - sp.coord) < 0.4)
          .reduce((sum, w) => {
            const minX = Math.min(w.start[0], w.end[0]);
            const maxX = Math.max(w.start[0], w.end[0]);
            return sum + Math.max(0, Math.min(b.x1, maxX) - Math.max(b.x0, minX));
          }, 0);
        if (overlappingLen >= (b.x1 - b.x0) * 0.42) {
          boxes.splice(i, 1, { x0: b.x0, z0: b.z0, x1: b.x1, z1: sp.coord }, { x0: b.x0, z0: sp.coord, x1: b.x1, z1: b.z1 });
        }
      }
    }
  }

  // If no interior split crossed >42% of the bounding box (e.g. open-plan L-layout),
  // split along the single strongest interior wall or divide large open footprints into 2 functional zones.
  if (boxes.length === 1) {
    if (cleanVSplits.length > 0 && cleanVSplits[0].coord > 1.8 && spanW - cleanVSplits[0].coord > 1.8) {
      const sx = snapValue(cleanVSplits[0].coord, 0.1);
      boxes.splice(0, 1, { x0: 0, z0: 0, x1: sx, z1: spanH }, { x0: sx, z0: 0, x1: spanW, z1: spanH });
    } else if (cleanHSplits.length > 0 && cleanHSplits[0].coord > 1.8 && spanH - cleanHSplits[0].coord > 1.8) {
      const sz = snapValue(cleanHSplits[0].coord, 0.1);
      boxes.splice(0, 1, { x0: 0, z0: 0, x1: spanW, z1: sz }, { x0: 0, z0: sz, x1: spanW, z1: spanH });
    } else if (spanW >= 6.5) {
      const sx = snapValue(spanW * 0.6, 0.1);
      boxes.splice(0, 1, { x0: 0, z0: 0, x1: sx, z1: spanH }, { x0: sx, z0: 0, x1: spanW, z1: spanH });
    }
  }

  return boxes.slice(0, 12).map((b, idx) => ({
    id: `room-det-${idx + 1}`,
    name: `Room ${idx + 1}`,
    polygon: [
      [snapValue(b.x0, 0.05), snapValue(b.z0, 0.05)],
      [snapValue(b.x1, 0.05), snapValue(b.z0, 0.05)],
      [snapValue(b.x1, 0.05), snapValue(b.z1, 0.05)],
      [snapValue(b.x0, 0.05), snapValue(b.z1, 0.05)],
    ],
    floorMaterialId: 'ph-herringbone-parquet',
  }));
}
