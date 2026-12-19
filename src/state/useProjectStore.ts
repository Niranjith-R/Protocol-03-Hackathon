import { useCallback, useReducer } from 'react';
import {
  FloorPlanProject,
  LightingSettings,
  Opening,
  Point2D,
  ProjectSettings,
  Room,
  SceneObject,
  Wall,
} from '../types/floorplan';
import { createSampleProject } from '../data/sampleProject';
import { clampOpeningToWall, wallLength } from '../utils/geometry';

interface HistoryState {
  past: FloorPlanProject[];
  present: FloorPlanProject;
  future: FloorPlanProject[];
}

type Action =
  | { type: 'LOAD_PROJECT'; project: FloorPlanProject; resetHistory?: boolean }
  | { type: 'UPDATE_META'; name?: string }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<ProjectSettings> }
  | { type: 'UPDATE_LIGHTING'; patch: Partial<LightingSettings> }
  | { type: 'ADD_WALL'; wall: Wall }
  | { type: 'UPDATE_WALL'; id: string; patch: Partial<Wall> }
  | { type: 'DELETE_WALL'; id: string }
  | { type: 'ADD_ROOM'; room: Room }
  | { type: 'UPDATE_ROOM'; id: string; patch: Partial<Room> }
  | { type: 'DELETE_ROOM'; id: string }
  | { type: 'ADD_OPENING'; opening: Opening }
  | { type: 'UPDATE_OPENING'; id: string; patch: Partial<Opening> }
  | { type: 'DELETE_OPENING'; id: string }
  | { type: 'ADD_OBJECT'; object: SceneObject }
  | { type: 'UPDATE_OBJECT'; id: string; patch: Partial<SceneObject> }
  | { type: 'DELETE_OBJECT'; id: string }
  | { type: 'SET_OBJECTS'; objects: SceneObject[]; rooms?: Room[] }
  | { type: 'CALIBRATE_SCALE'; wallId: string; targetMeters: number }
  | { type: 'RESCALE_PROJECT'; factor: number }
  | { type: 'SET_ALL_WALLS_MATERIAL'; materialId: string }
  | { type: 'UNDO' }
  | { type: 'REDO' };

const MAX_HISTORY = 40;

function pushHistory(state: HistoryState, next: FloorPlanProject): HistoryState {
  return {
    past: [...state.past.slice(-(MAX_HISTORY - 1)), state.present],
    present: next,
    future: [],
  };
}

function scalePoint(p: Point2D, factor: number): Point2D {
  return [Number((p[0] * factor).toFixed(3)), Number((p[1] * factor).toFixed(3))];
}

function reducer(state: HistoryState, action: Action): HistoryState {
  const cur = state.present;

  switch (action.type) {
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const prev = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: prev,
        future: [cur, ...state.future],
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const [next, ...rest] = state.future;
      return {
        past: [...state.past, cur],
        present: next,
        future: rest,
      };
    }
    case 'LOAD_PROJECT': {
      if (action.resetHistory) {
        return { past: [], present: action.project, future: [] };
      }
      return pushHistory(state, action.project);
    }
    case 'UPDATE_META': {
      return pushHistory(state, {
        ...cur,
        project: { ...cur.project, name: action.name ?? cur.project.name },
      });
    }
    case 'UPDATE_SETTINGS': {
      return pushHistory(state, {
        ...cur,
        settings: { ...cur.settings, ...action.patch },
      });
    }
    case 'UPDATE_LIGHTING': {
      return pushHistory(state, {
        ...cur,
        lighting: { ...cur.lighting, ...action.patch },
      });
    }
    case 'ADD_WALL': {
      return pushHistory(state, { ...cur, walls: [...cur.walls, action.wall] });
    }
    case 'UPDATE_WALL': {
      const walls = cur.walls.map((w) => (w.id === action.id ? { ...w, ...action.patch } : w));
      const updatedWall = walls.find((w) => w.id === action.id);
      const openings = updatedWall
        ? cur.openings.map((o) => (o.wallId === action.id ? clampOpeningToWall(o, updatedWall) : o))
        : cur.openings;
      return pushHistory(state, { ...cur, walls, openings });
    }
    case 'DELETE_WALL': {
      return pushHistory(state, {
        ...cur,
        walls: cur.walls.filter((w) => w.id !== action.id),
        openings: cur.openings.filter((o) => o.wallId !== action.id),
      });
    }
    case 'ADD_ROOM': {
      return pushHistory(state, { ...cur, rooms: [...cur.rooms, action.room] });
    }
    case 'UPDATE_ROOM': {
      return pushHistory(state, {
        ...cur,
        rooms: cur.rooms.map((r) => (r.id === action.id ? { ...r, ...action.patch } : r)),
      });
    }
    case 'DELETE_ROOM': {
      return pushHistory(state, {
        ...cur,
        rooms: cur.rooms.filter((r) => r.id !== action.id),
      });
    }
    case 'ADD_OPENING': {
      const wall = cur.walls.find((w) => w.id === action.opening.wallId);
      const opening = wall ? clampOpeningToWall(action.opening, wall) : action.opening;
      return pushHistory(state, { ...cur, openings: [...cur.openings, opening] });
    }
    case 'UPDATE_OPENING': {
      const openings = cur.openings.map((o) => {
        if (o.id !== action.id) return o;
        const merged = { ...o, ...action.patch };
        const wall = cur.walls.find((w) => w.id === merged.wallId);
        return wall ? clampOpeningToWall(merged, wall) : merged;
      });
      return pushHistory(state, { ...cur, openings });
    }
    case 'DELETE_OPENING': {
      return pushHistory(state, {
        ...cur,
        openings: cur.openings.filter((o) => o.id !== action.id),
      });
    }
    case 'ADD_OBJECT': {
      return pushHistory(state, { ...cur, objects: [...cur.objects, action.object] });
    }
    case 'UPDATE_OBJECT': {
      return pushHistory(state, {
        ...cur,
        objects: cur.objects.map((o) => (o.id === action.id ? { ...o, ...action.patch } : o)),
      });
    }
    case 'DELETE_OBJECT': {
      return pushHistory(state, {
        ...cur,
        objects: cur.objects.filter((o) => o.id !== action.id),
      });
    }
    case 'SET_OBJECTS': {
      return pushHistory(state, {
        ...cur,
        rooms: action.rooms ?? cur.rooms,
        objects: action.objects,
      });
    }
    case 'SET_ALL_WALLS_MATERIAL': {
      return pushHistory(state, {
        ...cur,
        walls: cur.walls.map((w) => ({ ...w, materialId: action.materialId })),
      });
    }
    case 'RESCALE_PROJECT': {
      const factor = action.factor;
      if (!Number.isFinite(factor) || factor <= 0.1 || factor >= 20) return state;
      return pushHistory(state, {
        ...cur,
        project: {
          ...cur.project,
          pixelsPerMeter: cur.project.pixelsPerMeter / factor,
        },
        walls: cur.walls.map((w) => ({
          ...w,
          start: scalePoint(w.start, factor),
          end: scalePoint(w.end, factor),
        })),
        rooms: cur.rooms.map((r) => ({
          ...r,
          polygon: r.polygon.map((p) => scalePoint(p, factor)),
        })),
        openings: cur.openings.map((o) => ({
          ...o,
          offset: Number((o.offset * factor).toFixed(3)),
        })),
        objects: cur.objects.map((obj) => ({
          ...obj,
          position: [
            Number((obj.position[0] * factor).toFixed(3)),
            obj.position[1],
            Number((obj.position[2] * factor).toFixed(3)),
          ],
        })),
      });
    }
    case 'CALIBRATE_SCALE': {
      const wall = cur.walls.find((w) => w.id === action.wallId);
      if (!wall || action.targetMeters <= 0.1) return state;
      const curLen = wallLength(wall);
      if (curLen <= 0.05) return state;
      const factor = action.targetMeters / curLen;
      return pushHistory(state, {
        ...cur,
        project: {
          ...cur.project,
          pixelsPerMeter: cur.project.pixelsPerMeter / factor,
        },
        walls: cur.walls.map((w) => ({
          ...w,
          start: scalePoint(w.start, factor),
          end: scalePoint(w.end, factor),
        })),
        rooms: cur.rooms.map((r) => ({
          ...r,
          polygon: r.polygon.map((p) => scalePoint(p, factor)),
        })),
        openings: cur.openings.map((o) => ({
          ...o,
          offset: Number((o.offset * factor).toFixed(3)),
        })),
        objects: cur.objects.map((obj) => ({
          ...obj,
          position: [
            Number((obj.position[0] * factor).toFixed(3)),
            obj.position[1],
            Number((obj.position[2] * factor).toFixed(3)),
          ],
        })),
      });
    }
    default:
      return state;
  }
}

export function useProjectStore() {
  const [state, dispatch] = useReducer(reducer, undefined, () => ({
    past: [],
    present: createSampleProject(),
    future: [],
  }));

  const undo = useCallback(() => dispatch({ type: 'UNDO' }), []);
  const redo = useCallback(() => dispatch({ type: 'REDO' }), []);

  return {
    project: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    undo,
    redo,
    dispatch,
  };
}
