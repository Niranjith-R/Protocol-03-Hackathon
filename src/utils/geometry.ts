import { FloorPlanProject, Opening, Point2D, Wall } from '../types/floorplan';

export function wallLength(wall: Pick<Wall, 'start' | 'end'>): number {
  return Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
}

export function wallAngle(wall: Pick<Wall, 'start' | 'end'>): number {
  return Math.atan2(wall.end[1] - wall.start[1], wall.end[0] - wall.start[0]);
}

export function snapValue(val: number, step = 0.1): number {
  return Math.round(val / step) * step;
}

export function snapPoint(pt: Point2D, step = 0.1): Point2D {
  return [snapValue(pt[0], step), snapValue(pt[1], step)];
}

export function distancePointToSegment(
  p: Point2D,
  a: Point2D,
  b: Point2D,
): { dist: number; t: number; closest: Point2D } {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) {
    return { dist: Math.hypot(p[0] - a[0], p[1] - a[1]), t: 0, closest: a };
  }
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / lenSq));
  const cx = a[0] + t * dx;
  const cz = a[1] + t * dz;
  return { dist: Math.hypot(p[0] - cx, p[1] - cz), t, closest: [cx, cz] };
}

export function polygonArea(poly: Point2D[]): number {
  if (poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    sum += x1 * z2 - x2 * z1;
  }
  return Math.abs(sum) * 0.5;
}

export function polygonCentroid(poly: Point2D[]): Point2D {
  if (poly.length === 0) return [0, 0];
  let sx = 0;
  let sz = 0;
  for (const [x, z] of poly) {
    sx += x;
    sz += z;
  }
  return [sx / poly.length, sz / poly.length];
}

export interface WallSegmentBlock {
  /** Center along wall local X axis (0..len) */
  localX: number;
  /** Center along world Y axis (0..height) */
  localY: number;
  width: number;
  height: number;
}

/**
 * Splits a straight wall into non-overlapping rectangular blocks around its
 * door/window openings so real gaps are rendered without unreliable CSG booleans.
 */
export function buildWallBlocks(wall: Wall, openings: Opening[]): WallSegmentBlock[] {
  const len = wallLength(wall);
  if (len < 0.05) return [];

  // Filter and clamp openings to this wall
  const wallOpenings = openings
    .filter((o) => o.wallId === wall.id)
    .map((o) => {
      // Clamp offset and width to stay within wall bounds
      const maxOffset = Math.max(0.05, len - o.width - 0.05);
      const clampedOffset = Math.max(0.05, Math.min(maxOffset, o.offset));
      const maxWidth = len - clampedOffset - 0.05;
      const clampedWidth = Math.min(o.width, maxWidth);
      
      const start = clampedOffset;
      const end = Math.min(len - 0.05, clampedOffset + clampedWidth);
      const sill = Math.max(0, Math.min(wall.height - 0.1, o.sillHeight));
      const top = Math.max(sill + 0.1, Math.min(wall.height, sill + o.height));
      return { start, end, sill, top };
    })
    .sort((a, b) => a.start - b.start);

  const blocks: WallSegmentBlock[] = [];
  let cursor = 0;

  for (const op of wallOpenings) {
    // Add wall segment before the opening
    if (op.start > cursor + 0.01) {
      const w = op.start - cursor;
      blocks.push({
        localX: cursor + w / 2,
        localY: wall.height / 2,
        width: w,
        height: wall.height,
      });
    }
    
    const opW = op.end - op.start;
    
    // Add sill block (below window, or floor-level for doors if sill > 0)
    if (op.sill > 0.01) {
      blocks.push({
        localX: op.start + opW / 2,
        localY: op.sill / 2,
        width: opW,
        height: op.sill,
      });
    }
    
    // Add lintel block (above opening)
    if (wall.height - op.top > 0.01) {
      const lintelH = wall.height - op.top;
      blocks.push({
        localX: op.start + opW / 2,
        localY: op.top + lintelH / 2,
        width: opW,
        height: lintelH,
      });
    }
    
    cursor = Math.max(cursor, op.end);
  }

  // Add final wall segment after last opening
  if (len - cursor > 0.01) {
    const w = len - cursor;
    blocks.push({
      localX: cursor + w / 2,
      localY: wall.height / 2,
      width: w,
      height: wall.height,
    });
  }

  return blocks;
}

export function clampOpeningToWall(opening: Opening, wall: Wall): Opening {
  const len = wallLength(wall);
  const maxWidth = Math.max(0.3, len - 0.1);
  const width = Math.min(opening.width, maxWidth);
  const offset = Math.max(0.05, Math.min(len - width - 0.05, opening.offset));
  return { ...opening, width, offset };
}

export function kelvinToHex(kelvin: number): string {
  const t = Math.max(2500, Math.min(7500, kelvin));
  if (t <= 4000) {
    // Warm tungsten to neutral
    const r = 255;
    const g = Math.round(205 + ((t - 2500) / 1500) * 40);
    const b = Math.round(145 + ((t - 2500) / 1500) * 80);
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
  const f = (t - 4000) / 3500;
  const r = Math.round(255 - f * 22);
  const g = Math.round(245 - f * 4);
  const b = Math.round(225 + f * 30);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function projectBounds(project: FloorPlanProject): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  centerX: number;
  centerZ: number;
  span: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const w of project.walls) {
    minX = Math.min(minX, w.start[0], w.end[0]);
    maxX = Math.max(maxX, w.start[0], w.end[0]);
    minZ = Math.min(minZ, w.start[1], w.end[1]);
    maxZ = Math.max(maxZ, w.start[1], w.end[1]);
  }
  for (const r of project.rooms) {
    for (const [x, z] of r.polygon) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, maxX: 8, minZ: 0, maxZ: 6, centerX: 4, centerZ: 3, span: 8 };
  }

  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;
  const span = Math.max(maxX - minX, maxZ - minZ, 4);
  return { minX, maxX, minZ, maxZ, centerX, centerZ, span };
}

export interface DesignAdvisory {
  id: string;
  severity: 'info' | 'warning';
  message: string;
}

export function analyzeProjectIssues(project: FloorPlanProject): DesignAdvisory[] {
  const advisories: DesignAdvisory[] = [];
  const wallMap = new Map(project.walls.map((w) => [w.id, w]));

  // Check if any object sits right inside a doorway zone or intersects a wall
  for (const obj of project.objects) {
    const pos: Point2D = [obj.position[0], obj.position[2]];
    for (const wall of project.walls) {
      const { dist } = distancePointToSegment(pos, wall.start, wall.end);
      if (dist < wall.thickness * 0.5 + 0.12) {
        advisories.push({
          id: `wall-${obj.id}-${wall.id}`,
          severity: 'warning',
          message: `"${obj.name}" center is very close to or intersecting a wall.`,
        });
        break;
      }
    }

    for (const op of project.openings) {
      if (op.type !== 'door') continue;
      const wall = wallMap.get(op.wallId);
      if (!wall) continue;
      const len = wallLength(wall);
      if (len < 0.1) continue;
      const ux = (wall.end[0] - wall.start[0]) / len;
      const uz = (wall.end[1] - wall.start[1]) / len;
      const mid: Point2D = [
        wall.start[0] + ux * (op.offset + op.width / 2),
        wall.start[1] + uz * (op.offset + op.width / 2),
      ];
      if (Math.hypot(pos[0] - mid[0], pos[1] - mid[1]) < 0.65) {
        advisories.push({
          id: `door-${obj.id}-${op.id}`,
          severity: 'warning',
          message: `"${obj.name}" may obstruct a doorway clearance zone.`,
        });
        break;
      }
    }
  }

  return advisories.slice(0, 6);
}
