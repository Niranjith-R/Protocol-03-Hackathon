import { Point2D, Room, SceneObject, Wall } from '../types/floorplan';
import { distancePointToSegment, polygonArea } from './geometry';

export type RoomRole = 'living' | 'bedroom' | 'dining' | 'kitchen' | 'study' | 'hallway';

function polyBounds(poly: Point2D[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of poly) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    w: Math.max(0.2, maxX - minX),
    d: Math.max(0.2, maxZ - minZ),
    cx: (minX + maxX) / 2,
    cz: (minZ + maxZ) / 2,
  };
}

function isClearOfWalls(x: number, z: number, walls: Wall[], clearance = 0.42): boolean {
  for (const w of walls) {
    const { dist } = distancePointToSegment([x, z], w.start, w.end);
    if (dist < w.thickness * 0.5 + clearance) return false;
  }
  return true;
}

/**
 * Classifies each detected room by area, aspect ratio, and index, assigning varied
 * Poly Haven floor materials so multi-room plans never collapse to a single floor finish.
 */
export function assignRoomRolesAndMaterials(rooms: Room[]): {
  rooms: Room[];
  roles: Map<string, RoomRole>;
} {
  const roles = new Map<string, RoomRole>();
  if (rooms.length === 0) return { rooms, roles };

  const ranked = [...rooms]
    .map((r) => ({ room: r, area: polygonArea(r.polygon), b: polyBounds(r.polygon) }))
    .sort((a, b) => b.area - a.area);

  const bedroomMaterials = ['ph-plank-flooring-02', 'ph-wool-boucle', 'ph-laminate-floor-02'];
  let bedCount = 0;

  const updated = rooms.map((r) => {
    const rankIdx = ranked.findIndex((item) => item.room.id === r.id);
    const { area, b } = ranked[rankIdx];
    const aspect = Math.max(b.w, b.d) / Math.max(0.2, Math.min(b.w, b.d));

    let role: RoomRole = 'bedroom';
    let name = r.name;
    let floorMaterialId = 'ph-plank-flooring-02';

    if (aspect > 2.6 && Math.min(b.w, b.d) < 2.4) {
      role = 'hallway';
      name = 'Hallway';
      floorMaterialId = 'ph-laminate-floor-02';
    } else if (rankIdx === 0 && area >= 9.0) {
      role = 'living';
      name = 'Living Room';
      floorMaterialId = 'ph-herringbone-parquet';
    } else if (area < 7.5 && aspect < 1.8) {
      role = rankIdx % 2 === 0 ? 'kitchen' : 'study';
      name = role === 'kitchen' ? 'Kitchen / Utility' : 'Study';
      floorMaterialId = role === 'kitchen' ? 'ph-terrazzo-tiles' : 'ph-rectangular-parquet';
    } else if (rankIdx === 1 && rooms.length >= 3 && area >= 8.0) {
      role = 'dining';
      name = 'Dining / Lounge';
      floorMaterialId = 'ph-diagonal-parquet';
    } else {
      role = 'bedroom';
      bedCount++;
      name = bedCount === 1 ? 'Primary Bedroom' : `Bedroom ${bedCount}`;
      floorMaterialId = bedroomMaterials[(bedCount - 1) % bedroomMaterials.length];
    }

    roles.set(r.id, role);
    return { ...r, name, floorMaterialId };
  });

  return { rooms: updated, roles };
}

/**
 * Assigns varied architectural finishes across perimeter, feature/accent, and interior
 * partition walls so generated or uploaded floor plans have visual depth instead of
 * identical flat white walls everywhere.
 */
export function assignVariedWallMaterials(walls: Wall[], rooms: Room[]): Wall[] {
  if (walls.length === 0) return walls;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const w of walls) {
    minX = Math.min(minX, w.start[0], w.end[0]);
    maxX = Math.max(maxX, w.start[0], w.end[0]);
    minZ = Math.min(minZ, w.start[1], w.end[1]);
    maxZ = Math.max(maxZ, w.start[1], w.end[1]);
  }
  const tol = 0.45;
  const isPerimeter = (w: Wall) => {
    const mx = (w.start[0] + w.end[0]) / 2;
    const mz = (w.start[1] + w.end[1]) / 2;
    return (
      Math.abs(mx - minX) < tol ||
      Math.abs(mx - maxX) < tol ||
      Math.abs(mz - minZ) < tol ||
      Math.abs(mz - maxZ) < tol
    );
  };

  const accentFinishes = [
    'ph-whitewashed-brick',
    'ph-blue-plaster-wall',
    'ph-concrete-slab-wall',
    'ph-brick-wall-001',
    'ph-dark-paneled-wood',
  ];
  const interiorFinishes = [
    'ph-beige-wall-001',
    'ph-plaster-grey-04',
    'ph-beige-wall-002',
    'ph-white-stucco',
  ];

  // Pick up to 2 longest walls (one perimeter feature wall + interior walls) for variety
  const sortedByLen = [...walls]
    .map((w) => ({
      w,
      len: Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1]),
      perim: isPerimeter(w),
    }))
    .sort((a, b) => b.len - a.len);

  const featureWallId = sortedByLen.find((item) => item.perim)?.w.id;
  const secondFeatureId =
    rooms.length >= 2
      ? sortedByLen.find((item) => item.perim && item.w.id !== featureWallId && item.len >= 2.2)?.w.id
      : undefined;

  let interiorIdx = 0;
  return walls.map((w, idx) => {
    if (w.id === featureWallId) {
      return { ...w, materialId: accentFinishes[0] };
    }
    if (w.id === secondFeatureId) {
      return { ...w, materialId: accentFinishes[1] };
    }
    if (!isPerimeter(w)) {
      const mat = interiorFinishes[interiorIdx % interiorFinishes.length];
      interiorIdx++;
      return { ...w, materialId: mat };
    }
    return {
      ...w,
      materialId: idx % 2 === 0 ? 'ph-white-plaster-02' : 'ph-beige-wall-001',
    };
  });
}

/**
 * Populates detected or drawn rooms with appropriately scaled local CC0 furniture
 * while respecting wall clearance.
 */
export function autoFurnishRooms(
  rooms: Room[],
  walls: Wall[],
  rolesInput?: Map<string, RoomRole>,
): SceneObject[] {
  const { rooms: classifiedRooms, roles } = rolesInput
    ? { rooms, roles: rolesInput }
    : assignRoomRolesAndMaterials(rooms);

  const objects: SceneObject[] = [];
  let seq = 1;

  const tryPlace = (
    assetId: string,
    name: string,
    x: number,
    y: number,
    z: number,
    rotY = 0,
    scale = 1,
    clearance = 0.35,
  ) => {
    if (!isClearOfWalls(x, z, walls, clearance)) return;
    objects.push({
      id: `obj-auto-${seq++}`,
      assetId,
      name,
      position: [Number(x.toFixed(2)), Number(y.toFixed(2)), Number(z.toFixed(2))],
      rotation: [0, rotY, 0],
      scale: [scale, scale, scale],
    });
  };

  for (const room of classifiedRooms) {
    const b = polyBounds(room.polygon);
    const role = roles.get(room.id) ?? 'living';
    const minSide = Math.min(b.w, b.d);
    if (minSide < 1.3) continue;

    if (role === 'living') {
      const horiz = b.w >= b.d;
      if (horiz) {
        tryPlace('sofa-chesterfield', 'Living Sofa', b.cx - b.w * 0.12, 0, b.minZ + Math.min(1.15, b.d * 0.28), 0, 1, 0.45);
        tryPlace('ph-modern-coffee-table-02', 'Coffee Table', b.cx - b.w * 0.12, 0, b.cz + 0.15, 0, 1, 0.3);
        tryPlace('chair-modern-arm', 'Lounge Armchair', b.cx + Math.min(1.4, b.w * 0.26), 0, b.cz, -Math.PI / 2.6, 1, 0.4);
        tryPlace('ph-potted-plant-02', 'Indoor Plant', b.maxX - 0.55, 0, b.minZ + 0.55, 0, 0.9, 0.25);
        tryPlace('lamp-floor-cozy', 'Floor Lamp', b.minX + 0.55, 0, b.minZ + 0.55, 0.4, 1, 0.25);
        if (b.w >= 4.4 && b.d >= 3.6) {
          tryPlace('ph-round-wooden-table-01', 'Side Dining Table', b.maxX - 1.25, 0, b.maxZ - 1.2, 0, 1, 0.35);
          tryPlace('ph-dining-chair-02', 'Dining Chair', b.maxX - 1.9, 0, b.maxZ - 1.2, Math.PI / 2, 1, 0.25);
        }
      } else {
        tryPlace('ph-sofa-02', 'Living Sofa', b.minX + Math.min(1.15, b.w * 0.28), 0, b.cz, Math.PI / 2, 1, 0.45);
        tryPlace('table-coffee-modern', 'Coffee Table', b.cx + 0.15, 0, b.cz, 0, 1, 0.3);
        tryPlace('ph-mid-century-lounge-chair', 'Lounge Chair', b.cx, 0, b.maxZ - 1.0, Math.PI, 1, 0.4);
        tryPlace('plant-potted-01', 'Ficus Plant', b.maxX - 0.55, 0, b.minZ + 0.55, 0, 0.9, 0.25);
      }
    } else if (role === 'bedroom') {
      const useDouble = minSide >= 2.7;
      const bedId = useDouble ? 'bed-modern-double' : 'bed-single';
      const bedName = useDouble ? 'Double Bed' : 'Single Bed';
      if (b.w >= b.d) {
        tryPlace(bedId, bedName, b.maxX - Math.min(1.25, b.w * 0.34), 0, b.cz, -Math.PI / 2, 1, 0.4);
        tryPlace('ph-classicnightstand-01', 'Nightstand', b.maxX - 0.5, 0, b.minZ + Math.min(0.85, b.d * 0.25), -Math.PI / 2, 0.9, 0.22);
        tryPlace('lamp-table-cozy', 'Bedside Lamp', b.maxX - 0.5, 0.58, b.minZ + Math.min(0.85, b.d * 0.25), 0, 0.9, 0.2);
      } else {
        tryPlace(bedId, bedName, b.cx, 0, b.minZ + Math.min(1.25, b.d * 0.34), 0, 1, 0.4);
        tryPlace('ph-classicnightstand-01', 'Nightstand', b.minX + Math.min(0.85, b.w * 0.25), 0, b.minZ + 0.5, 0, 0.9, 0.22);
      }
      if (b.w >= 2.5 && b.d >= 2.5) {
        tryPlace('storage-wardrobe-cozy', 'Wardrobe', b.minX + 0.65, 0, b.maxZ - 0.55, 0, 0.95, 0.25);
        tryPlace('ph-potted-plant-04', 'Succulent Plant', b.minX + 0.5, 0, b.minZ + 0.5, 0, 1, 0.2);
      }
    } else if (role === 'dining') {
      tryPlace('table-dining-cozy', 'Dining Table', b.cx, 0, b.cz, b.w >= b.d ? 0 : Math.PI / 2, 1, 0.35);
      tryPlace('ph-dining-chair-02', 'Dining Chair 1', b.cx - 0.65, 0, b.cz, Math.PI / 2, 1, 0.25);
      tryPlace('ph-dining-chair-02', 'Dining Chair 2', b.cx + 0.65, 0, b.cz, -Math.PI / 2, 1, 0.25);
      tryPlace('ph-painted-wooden-cabinet', 'Sideboard Cabinet', b.minX + 0.55, 0, b.minZ + 0.55, Math.PI / 2, 0.9, 0.25);
    } else if (role === 'kitchen') {
      tryPlace('kitchen-counter-01', 'Kitchen Counter', b.cx - 0.45, 0, b.minZ + 0.48, 0, 1, 0.22);
      tryPlace('ph-electric-stove', 'Stove Range', b.cx + 0.48, 0, b.minZ + 0.48, 0, 0.95, 0.22);
      if (b.w >= 2.4 && b.d >= 2.4) {
        tryPlace('ph-round-wooden-table-01', 'Breakfast Table', b.cx, 0, b.maxZ - 0.95, 0, 0.9, 0.3);
      }
    } else if (role === 'study') {
      tryPlace('ph-schooldesk-01', 'Study Desk', b.cx, 0, b.minZ + 0.65, 0, 1, 0.25);
      tryPlace('ph-woodenchair-01', 'Desk Chair', b.cx, 0, b.minZ + 1.25, Math.PI, 1, 0.25);
      tryPlace('ph-desk-lamp-arm-01', 'Desk Lamp', b.cx + 0.3, 0.75, b.minZ + 0.62, 0, 0.9, 0.2);
      tryPlace('ph-painted-wooden-shelves', 'Bookshelf', b.minX + 0.48, 0, b.maxZ - 0.65, Math.PI / 2, 0.9, 0.22);
    } else if (role === 'hallway') {
      tryPlace('ph-classicconsole-01', 'Console Table', b.cx, 0, b.minZ + 0.42, 0, 0.85, 0.18);
      tryPlace('ph-planter-box-01', 'Entry Planter', b.maxX - 0.5, 0, b.cz, 0, 0.8, 0.18);
    }
  }

  return objects;
}
