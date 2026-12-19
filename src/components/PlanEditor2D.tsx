import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MousePointer2,
  Minus,
  DoorOpen,
  AppWindow,
  Square,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Eye,
  EyeOff,
  Armchair,
  Trash2,
} from 'lucide-react';
import {
  FloorPlanProject,
  Opening,
  Point2D,
  Room,
  SelectedElement,
  Wall,
} from '../types/floorplan';
import {
  distancePointToSegment,
  polygonArea,
  polygonCentroid,
  projectBounds,
  snapPoint,
  snapValue,
  wallAngle,
  wallLength,
} from '../utils/geometry';

export type EditorTool = 'select' | 'draw-wall' | 'add-door' | 'add-window' | 'add-room';

interface PlanEditor2DProps {
  project: FloorPlanProject;
  mode: 'review' | 'edit';
  selected: SelectedElement;
  onSelect: (sel: SelectedElement) => void;
  onAddWall: (wall: Wall) => void;
  onUpdateWall: (id: string, patch: Partial<Wall>) => void;
  onAddRoom: (room: Room) => void;
  onAddOpening: (opening: Opening) => void;
  onUpdateOpening: (id: string, patch: Partial<Opening>) => void;
  onUpdateObjectPosition: (id: string, x: number, z: number) => void;
  onPlaceFurniture: () => void;
  onRemoveAllFurniture: () => void;
  onGenerate3D: () => void;
}

type DragState =
  | { kind: 'pan'; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
  | { kind: 'wall-endpoint'; wallId: string; endpoint: 'start' | 'end' }
  | { kind: 'opening'; openingId: string; wallId: string }
  | { kind: 'object'; objectId: string }
  | null;

export const PlanEditor2D: React.FC<PlanEditor2DProps> = ({
  project,
  mode,
  selected,
  onSelect,
  onAddWall,
  onUpdateWall,
  onAddRoom,
  onAddOpening,
  onUpdateOpening,
  onUpdateObjectPosition,
  onPlaceFurniture,
  onRemoveAllFurniture,
  onGenerate3D,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<EditorTool>(mode === 'edit' ? 'select' : 'select');
  const [showBlueprint, setShowBlueprint] = useState(true);
  const [blueprintOpacity, setBlueprintOpacity] = useState(0.45);
  const [zoom, setZoom] = useState(64); // pixels per meter on editor canvas
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 140, y: 110 });

  const [drawStart, setDrawStart] = useState<Point2D | null>(null);
  const [hoverWorld, setHoverWorld] = useState<Point2D | null>(null);
  const [dragState, setDragState] = useState<DragState>(null);

  const wallMap = useMemo(() => new Map(project.walls.map((w) => [w.id, w])), [project.walls]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): Point2D => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return [0, 0];
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return [(sx - pan.x) / zoom, (sy - pan.y) / zoom];
    },
    [pan.x, pan.y, zoom],
  );

  const fitView = useCallback(() => {
    const rect = svgRef.current?.getBoundingClientRect();
    const bounds = projectBounds(project);
    const w = rect?.width || 800;
    const h = rect?.height || 600;
    const spanX = Math.max(2, bounds.maxX - bounds.minX);
    const spanZ = Math.max(2, bounds.maxZ - bounds.minZ);
    const nextZoom = Math.max(6, Math.min(110, Math.min((w - 140) / spanX, (h - 140) / spanZ)));
    setZoom(nextZoom);
    setPan({
      x: w / 2 - bounds.centerX * nextZoom,
      y: h / 2 - bounds.centerZ * nextZoom,
    });
  }, [project]);

  useEffect(() => {
    fitView();
    // Auto-fit when opening a different plan or entering the 2D editor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.project.id]);

  // Snap pointer to existing endpoints (within 0.2m) or 0.05m grid
  const snapWithEndpoints = useCallback(
    (pt: Point2D): Point2D => {
      for (const w of project.walls) {
        if (Math.hypot(pt[0] - w.start[0], pt[1] - w.start[1]) < 0.22) return w.start;
        if (Math.hypot(pt[0] - w.end[0], pt[1] - w.end[1]) < 0.22) return w.end;
      }
      return snapPoint(pt, 0.05);
    },
    [project.walls],
  );

  const handleSvgPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
        setDragState({
          kind: 'pan',
          startClientX: e.clientX,
          startClientY: e.clientY,
          origPanX: pan.x,
          origPanY: pan.y,
        });
        return;
      }

      const rawPt = clientToWorld(e.clientX, e.clientY);
      const snapped = snapWithEndpoints(rawPt);

      if (tool === 'draw-wall') {
        if (!drawStart) {
          setDrawStart(snapped);
        } else {
          // Optional orthogonal assist if close to axis
          let endPt = snapped;
          if (Math.abs(endPt[0] - drawStart[0]) < 0.15) endPt = [drawStart[0], endPt[1]];
          if (Math.abs(endPt[1] - drawStart[1]) < 0.15) endPt = [endPt[0], drawStart[1]];
          if (Math.hypot(endPt[0] - drawStart[0], endPt[1] - drawStart[1]) >= 0.2) {
            const wall: Wall = {
              id: `wall-${Date.now().toString(36)}`,
              start: drawStart,
              end: endPt,
              thickness: project.settings.wallThickness,
              height: project.settings.wallHeight,
              materialId: 'ph-white-plaster-02',
            };
            onAddWall(wall);
            onSelect({ kind: 'wall', id: wall.id });
          }
          setDrawStart(null);
        }
        return;
      }

      if (tool === 'add-room') {
        if (!drawStart) {
          setDrawStart(snapped);
        } else {
          const minX = Math.min(drawStart[0], snapped[0]);
          const maxX = Math.max(drawStart[0], snapped[0]);
          const minZ = Math.min(drawStart[1], snapped[1]);
          const maxZ = Math.max(drawStart[1], snapped[1]);
          if (maxX - minX >= 0.6 && maxZ - minZ >= 0.6) {
            const roomMats = [
              'ph-herringbone-parquet',
              'ph-plank-flooring-02',
              'ph-terrazzo-tiles',
              'ph-laminate-floor-02',
              'ph-wool-boucle',
            ];
            const room: Room = {
              id: `room-${Date.now().toString(36)}`,
              name: `Room ${project.rooms.length + 1}`,
              polygon: [
                [minX, minZ],
                [maxX, minZ],
                [maxX, maxZ],
                [minX, maxZ],
              ],
              floorMaterialId: roomMats[project.rooms.length % roomMats.length],
            };
            onAddRoom(room);
            onSelect({ kind: 'room', id: room.id });
          }
          setDrawStart(null);
        }
        return;
      }

      if (tool === 'add-door' || tool === 'add-window') {
        // Find closest wall within 0.45m
        let bestWall: Wall | null = null;
        let bestDist = 0.45;
        let bestT = 0.5;
        for (const w of project.walls) {
          const hit = distancePointToSegment(rawPt, w.start, w.end);
          if (hit.dist < bestDist) {
            bestDist = hit.dist;
            bestWall = w;
            bestT = hit.t;
          }
        }
        if (bestWall) {
          const len = wallLength(bestWall);
          const isDoor = tool === 'add-door';
          const width = Math.min(isDoor ? 0.95 : 1.4, Math.max(0.4, len - 0.2));
          const offset = snapValue(Math.max(0.05, Math.min(len - width - 0.05, bestT * len - width / 2)), 0.05);
          const opening: Opening = {
            id: `open-${Date.now().toString(36)}`,
            type: isDoor ? 'door' : 'window',
            wallId: bestWall.id,
            offset,
            width,
            height: isDoor ? 2.1 : 1.3,
            sillHeight: isDoor ? 0 : 0.9,
            assetId: isDoor ? 'door-interior-panel' : 'window-casement',
          };
          onAddOpening(opening);
          onSelect({ kind: 'opening', id: opening.id });
        }
        return;
      }

      // Background click in select mode -> pan
      if (tool === 'select' && e.target === svgRef.current) {
        onSelect(null);
        setDragState({
          kind: 'pan',
          startClientX: e.clientX,
          startClientY: e.clientY,
          origPanX: pan.x,
          origPanY: pan.y,
        });
      }
    },
    [
      clientToWorld,
      drawStart,
      onAddOpening,
      onAddRoom,
      onAddWall,
      onSelect,
      pan.x,
      pan.y,
      project.rooms.length,
      project.settings.wallHeight,
      project.settings.wallThickness,
      project.walls,
      snapWithEndpoints,
      tool,
    ],
  );

  const handleSvgPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const worldPt = clientToWorld(e.clientX, e.clientY);
      setHoverWorld(snapWithEndpoints(worldPt));

      if (!dragState) return;

      if (dragState.kind === 'pan') {
        setPan({
          x: dragState.origPanX + (e.clientX - dragState.startClientX),
          y: dragState.origPanY + (e.clientY - dragState.startClientY),
        });
        return;
      }

      if (dragState.kind === 'wall-endpoint') {
        const snapped = snapWithEndpoints(worldPt);
        onUpdateWall(dragState.wallId, { [dragState.endpoint]: snapped });
        return;
      }

      if (dragState.kind === 'opening') {
        const wall = wallMap.get(dragState.wallId);
        const opening = project.openings.find((o) => o.id === dragState.openingId);
        if (wall && opening) {
          const hit = distancePointToSegment(worldPt, wall.start, wall.end);
          const len = wallLength(wall);
          const nextOffset = snapValue(hit.t * len - opening.width / 2, 0.05);
          onUpdateOpening(opening.id, { offset: nextOffset });
        }
        return;
      }

      if (dragState.kind === 'object') {
        const snapped = snapPoint(worldPt, 0.05);
        onUpdateObjectPosition(dragState.objectId, snapped[0], snapped[1]);
      }
    },
    [
      clientToWorld,
      dragState,
      onUpdateObjectPosition,
      onUpdateOpening,
      onUpdateWall,
      project.openings,
      snapWithEndpoints,
      wallMap,
    ],
  );

  const handleSvgPointerUp = useCallback(() => {
    setDragState(null);
  }, []);

  const handleWheel = useCallback(
    (e: React.WheelEvent<SVGSVGElement>) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const nextZoom = Math.max(6, Math.min(180, zoom * factor));
      const rect = svgRef.current?.getBoundingClientRect();
      if (rect) {
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const wx = (sx - pan.x) / zoom;
        const wy = (sy - pan.y) / zoom;
        setPan({ x: sx - wx * nextZoom, y: sy - wy * nextZoom });
      }
      setZoom(nextZoom);
    },
    [pan.x, pan.y, zoom],
  );

  const ppm = project.project.pixelsPerMeter || 80;
  const originOffset = project.project.imageOriginOffset || [0, 0];
  const imgWidthM = (project.project.imageWidth || 0) / ppm;
  const imgHeightM = (project.project.imageHeight || 0) / ppm;
  const imgXM = -originOffset[0] / ppm;
  const imgZM = -originOffset[1] / ppm;
  const uiScale = Math.max(1, Math.min(3.5, 48 / zoom));

  const toolButtons: { id: EditorTool; label: string; icon: React.ReactNode }[] = [
    { id: 'select', label: 'Select / Move', icon: <MousePointer2 className="h-4 w-4" /> },
    { id: 'draw-wall', label: 'Draw Wall', icon: <Minus className="h-4 w-4" /> },
    { id: 'add-door', label: 'Place Door', icon: <DoorOpen className="h-4 w-4" /> },
    { id: 'add-window', label: 'Place Window', icon: <AppWindow className="h-4 w-4" /> },
    { id: 'add-room', label: 'Add Room', icon: <Square className="h-4 w-4" /> },
  ];

  return (
    <div className="relative flex h-full w-full flex-col bg-[#F1EFE9]">
      {/* Top 2D Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-white px-3 py-2">
        <div className="flex items-center gap-1">
          {toolButtons.map((tb) => (
            <button
              key={tb.id}
              type="button"
              onClick={() => {
                setTool(tb.id);
                setDrawStart(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition ${
                tool === tb.id
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-zinc-700 hover:bg-stone-100'
              }`}
            >
              {tb.icon}
              <span>{tb.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {project.project.sourceImageDataUrl && (
            <div className="flex items-center gap-2 border-r border-stone-200 pr-3">
              <button
                type="button"
                onClick={() => setShowBlueprint((s) => !s)}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-100"
              >
                {showBlueprint ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                <span>Plan Image</span>
              </button>
              {showBlueprint && (
                <input
                  type="range"
                  min={0.1}
                  max={0.9}
                  step={0.05}
                  value={blueprintOpacity}
                  onChange={(e) => setBlueprintOpacity(Number(e.target.value))}
                  aria-label="Blueprint image opacity"
                  className="w-20 accent-blue-600"
                />
              )}
            </div>
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(6, z * 0.85))}
              className="rounded p-1.5 text-zinc-600 hover:bg-stone-100"
              title="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="w-12 text-center text-xs text-zinc-600 tabular-nums">
              {Math.round(zoom)}px/m
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(180, z * 1.15))}
              className="rounded p-1.5 text-zinc-600 hover:bg-stone-100"
              title="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={fitView}
              className="rounded p-1.5 text-zinc-600 hover:bg-stone-100"
              title="Fit plan to viewport"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 border-l border-stone-200 pl-2">
            <button
              type="button"
              onClick={onRemoveAllFurniture}
              disabled={project.objects.length === 0}
              className="inline-flex items-center gap-1.5 rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-red-50 hover:text-red-700 disabled:opacity-45"
              title="Remove all furniture from the current plan"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remove all furniture</span>
            </button>
            <button
              type="button"
              onClick={onPlaceFurniture}
              className="inline-flex items-center gap-1.5 rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-stone-50"
              title="Place furniture automatically across rooms in the current plan"
            >
              <Armchair className="h-3.5 w-3.5 text-blue-600" />
              <span>Place furnitures</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onGenerate3D}
            className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700"
          >
            Generate 3D
          </button>
        </div>
      </div>

      {/* Mode Hint Banner */}
      <div className="flex items-center justify-between border-b border-stone-200/80 bg-stone-50 px-4 py-1.5 text-xs text-zinc-600">
        <span>
          {tool === 'select' &&
            'Click any wall, room, opening, or furniture item to inspect. Drag circular wall handles to adjust geometry; Shift+drag or middle-click to pan.'}
          {tool === 'draw-wall' &&
            (drawStart
              ? 'Click the wall end point (snaps to 0.05 m grid and nearby corners).'
              : 'Click the wall start point on the drafting canvas.')}
          {tool === 'add-door' && 'Click directly on any wall segment to place a door opening.'}
          {tool === 'add-window' && 'Click directly on any wall segment to place a window opening.'}
          {tool === 'add-room' &&
            (drawStart
              ? 'Click the opposite corner to complete the rectangular room region.'
              : 'Click the first corner of the room footprint.')}
        </span>
        {hoverWorld && (
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
            X {hoverWorld[0].toFixed(2)}m · Z {hoverWorld[1].toFixed(2)}m
          </span>
        )}
      </div>

      {/* SVG Interactive Drafting Canvas */}
      <svg
        ref={svgRef}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onPointerLeave={handleSvgPointerUp}
        onWheel={handleWheel}
        className={`h-full w-full select-none ${
          tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
        }`}
      >
        <defs>
          <pattern
            id="plan-grid-1m"
            width={zoom}
            height={zoom}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${pan.x}, ${pan.y})`}
          >
            <path
              d={`M ${zoom} 0 L 0 0 0 ${zoom}`}
              fill="none"
              stroke="#DEDBD2"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        <rect width="100%" height="100%" fill="url(#plan-grid-1m)" className="pointer-events-none" />

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Background Uploaded / Sample Blueprint Image */}
          {showBlueprint && project.project.sourceImageDataUrl && imgWidthM > 0 && imgHeightM > 0 && (
            <image
              href={project.project.sourceImageDataUrl}
              x={imgXM}
              y={imgZM}
              width={imgWidthM}
              height={imgHeightM}
              opacity={blueprintOpacity}
              className="pointer-events-none"
            />
          )}

          {/* Room Polygons */}
          {project.rooms.map((room) => {
            const isSel = selected?.kind === 'room' && selected.id === room.id;
            const pts = room.polygon.map(([x, z]) => `${x},${z}`).join(' ');
            const [cx, cz] = polygonCentroid(room.polygon);
            const area = polygonArea(room.polygon);
            return (
              <g
                key={room.id}
                onPointerDown={(e) => {
                  if (tool !== 'select') return;
                  e.stopPropagation();
                  onSelect({ kind: 'room', id: room.id });
                }}
                className="cursor-pointer"
              >
                <polygon
                  points={pts}
                  fill={isSel ? 'rgba(37, 99, 235, 0.14)' : 'rgba(180, 165, 140, 0.16)'}
                  stroke={isSel ? '#2563EB' : '#A8A29E'}
                  strokeWidth={isSel ? 0.04 : 0.02}
                />
                <text
                  x={cx}
                  y={cz - 0.08}
                  textAnchor="middle"
                  fontSize={0.22}
                  fontWeight={600}
                  fill="#334155"
                  className="pointer-events-none select-none"
                >
                  {room.name}
                </text>
                <text
                  x={cx}
                  y={cz + 0.18}
                  textAnchor="middle"
                  fontSize={0.16}
                  fill="#64748B"
                  className="pointer-events-none select-none"
                >
                  {area.toFixed(1)} m²
                </text>
              </g>
            );
          })}

          {/* Walls */}
          {project.walls.map((wall) => {
            const isSel = selected?.kind === 'wall' && selected.id === wall.id;
            const len = wallLength(wall);
            const mx = (wall.start[0] + wall.end[0]) / 2;
            const mz = (wall.start[1] + wall.end[1]) / 2;
            const angleDeg = (wallAngle(wall) * 180) / Math.PI;
            const normAngle = angleDeg > 90 || angleDeg < -90 ? angleDeg + 180 : angleDeg;

            return (
              <g key={wall.id}>
                <line
                  x1={wall.start[0]}
                  y1={wall.start[1]}
                  x2={wall.end[0]}
                  y2={wall.end[1]}
                  stroke={isSel ? '#1D4ED8' : '#1E293B'}
                  strokeWidth={Math.max(0.08, wall.thickness)}
                  strokeLinecap="square"
                  onPointerDown={(e) => {
                    if (tool !== 'select') return;
                    e.stopPropagation();
                    onSelect({ kind: 'wall', id: wall.id });
                  }}
                  className="cursor-pointer"
                />

                {/* Dimension Label */}
                {len > 0.4 && (
                  <g transform={`translate(${mx}, ${mz}) rotate(${normAngle})`} className="pointer-events-none">
                    <rect
                      x={-0.38 * uiScale}
                      y={-0.28 * uiScale}
                      width={0.76 * uiScale}
                      height={0.22 * uiScale}
                      rx={0.04 * uiScale}
                      fill="rgba(255,255,255,0.88)"
                    />
                    <text
                      x={0}
                      y={-0.12 * uiScale}
                      textAnchor="middle"
                      fontSize={0.14 * uiScale}
                      fontWeight={600}
                      fill={isSel ? '#1D4ED8' : '#475569'}
                    >
                      {len.toFixed(2)}m
                    </text>
                  </g>
                )}

                {/* Draggable Endpoints when selected or in edit mode */}
                {tool === 'select' && (isSel || mode === 'edit') && (
                  <>
                    {(['start', 'end'] as const).map((ep) => (
                      <circle
                        key={ep}
                        cx={wall[ep][0]}
                        cy={wall[ep][1]}
                        r={(isSel ? 0.13 : 0.09) * uiScale}
                        fill={isSel ? '#2563EB' : '#FFFFFF'}
                        stroke="#1D4ED8"
                        strokeWidth={0.03 * uiScale}
                        className="cursor-grab active:cursor-grabbing"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelect({ kind: 'wall', id: wall.id });
                          setDragState({ kind: 'wall-endpoint', wallId: wall.id, endpoint: ep });
                        }}
                      />
                    ))}
                  </>
                )}
              </g>
            );
          })}

          {/* Openings (Doors & Windows) */}
          {project.openings.map((op) => {
            const wall = wallMap.get(op.wallId);
            if (!wall) return null;
            const len = wallLength(wall);
            if (len < 0.1) return null;
            const ux = (wall.end[0] - wall.start[0]) / len;
            const uz = (wall.end[1] - wall.start[1]) / len;
            const sx = wall.start[0] + ux * op.offset;
            const sz = wall.start[1] + uz * op.offset;
            const ex = wall.start[0] + ux * (op.offset + op.width);
            const ez = wall.start[1] + uz * (op.offset + op.width);
            const isSel = selected?.kind === 'opening' && selected.id === op.id;

            return (
              <g
                key={op.id}
                onPointerDown={(e) => {
                  if (tool !== 'select') return;
                  e.stopPropagation();
                  onSelect({ kind: 'opening', id: op.id });
                  setDragState({ kind: 'opening', openingId: op.id, wallId: wall.id });
                }}
                className="cursor-grab active:cursor-grabbing"
              >
                <line
                  x1={sx}
                  y1={sz}
                  x2={ex}
                  y2={ez}
                  stroke={
                    isSel
                      ? '#2563EB'
                      : op.type === 'door'
                        ? '#D97706'
                        : '#0284C7'
                  }
                  strokeWidth={Math.max(0.14, wall.thickness + 0.04)}
                  strokeLinecap="butt"
                />
                <line
                  x1={sx}
                  y1={sz}
                  x2={ex}
                  y2={ez}
                  stroke="#FFFFFF"
                  strokeWidth={0.04}
                />
              </g>
            );
          })}

          {/* Furniture Markers */}
          {project.objects.map((obj) => {
            const isSel = selected?.kind === 'object' && selected.id === obj.id;
            const [ox, , oz] = obj.position;
            const yawDeg = (obj.rotation[1] * 180) / Math.PI;
            return (
              <g
                key={obj.id}
                transform={`translate(${ox}, ${oz}) rotate(${-yawDeg})`}
                onPointerDown={(e) => {
                  if (tool !== 'select') return;
                  e.stopPropagation();
                  onSelect({ kind: 'object', id: obj.id });
                  setDragState({ kind: 'object', objectId: obj.id });
                }}
                className="cursor-grab active:cursor-grabbing"
              >
                <rect
                  x={-0.32}
                  y={-0.24}
                  width={0.64}
                  height={0.48}
                  rx={0.06}
                  fill={isSel ? 'rgba(37, 99, 235, 0.25)' : 'rgba(15, 23, 42, 0.08)'}
                  stroke={isSel ? '#2563EB' : '#475569'}
                  strokeWidth={isSel ? 0.04 : 0.025}
                />
                <line x1={0} y1={0} x2={0} y2={0.28} stroke={isSel ? '#2563EB' : '#475569'} strokeWidth={0.03} />
                <text
                  x={0}
                  y={-0.32}
                  textAnchor="middle"
                  fontSize={0.13}
                  fill="#334155"
                  className="pointer-events-none select-none"
                >
                  {obj.name}
                </text>
              </g>
            );
          })}

          {/* Live Draw Preview */}
          {drawStart && hoverWorld && tool === 'draw-wall' && (
            <line
              x1={drawStart[0]}
              y1={drawStart[1]}
              x2={hoverWorld[0]}
              y2={hoverWorld[1]}
              stroke="#2563EB"
              strokeWidth={project.settings.wallThickness}
              strokeDasharray="0.12 0.08"
            />
          )}
          {drawStart && hoverWorld && tool === 'add-room' && (
            <rect
              x={Math.min(drawStart[0], hoverWorld[0])}
              y={Math.min(drawStart[1], hoverWorld[1])}
              width={Math.abs(hoverWorld[0] - drawStart[0])}
              height={Math.abs(hoverWorld[1] - drawStart[1])}
              fill="rgba(37, 99, 235, 0.12)"
              stroke="#2563EB"
              strokeWidth={0.04}
              strokeDasharray="0.12 0.08"
            />
          )}
        </g>
      </svg>
    </div>
  );
};
