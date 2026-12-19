import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Box,
  Compass,
  Download,
  FileUp,
  Info,
  PencilRuler,
  Redo2,
  Save,
  ScanEye,
  Undo2,
} from 'lucide-react';
import { SelectedElement, WorkflowStage } from './types/floorplan';
import { useProjectStore } from './state/useProjectStore';
import { useAssetManifest } from './hooks/useAssetManifest';
import { generateSamplePlanImageDataUrl } from './data/sampleProject';
import { UploadStage } from './components/UploadStage';
import { PlanEditor2D } from './components/PlanEditor2D';
import { Scene3D } from './components/Scene3D';
import { RightInspector } from './components/RightInspector';
import { AttributionModal } from './components/AttributionModal';
import { FeatureTourModal } from './components/FeatureTourModal';
import type { CameraPermissionStatus } from './components/HandGesturePanel';
import { assignRoomRolesAndMaterials, assignVariedWallMaterials, autoFurnishRooms } from './utils/autoFurnish';
import { useDownloadingAssets } from './utils/assetLoader';

const LOCAL_STORAGE_KEY = 'plancraft3d_autosave_v1';

const STAGES: { id: WorkflowStage; label: string; icon: React.ReactNode }[] = [
  { id: 'upload', label: 'Upload Plan', icon: <FileUp className="h-4 w-4" /> },
  { id: 'review', label: 'Review Plan', icon: <ScanEye className="h-4 w-4" /> },
  { id: 'edit', label: 'Edit Geometry', icon: <PencilRuler className="h-4 w-4" /> },
  { id: 'view3d', label: '3D View', icon: <Box className="h-4 w-4" /> },
];

export const App: React.FC = () => {
  const { project, canUndo, canRedo, undo, redo, dispatch } = useProjectStore();
  const { assets, byId, loading: assetsLoading, error: assetsError } = useAssetManifest();
  const { active: downloadingAssets } = useDownloadingAssets();

  const [stage, setStage] = useState<WorkflowStage>('view3d');
  const [selected, setSelected] = useState<SelectedElement>(null);
  const [showAttribution, setShowAttribution] = useState(false);
  const [showTour, setShowTour] = useState(true);
  const [handGesturesEnabled, setHandGesturesEnabled] = useState(true);
  const [cameraPermissionStatus, setCameraPermissionStatus] =
    useState<CameraPermissionStatus>('prompt');
  const [saveToast, setSaveToast] = useState<string | null>(null);

  // Attach crisp blueprint preview to initial sample project on mount
  useEffect(() => {
    if (!project.project.sourceImageDataUrl && project.project.id === 'sample-apartment-01') {
      const dataUrl = generateSamplePlanImageDataUrl();
      if (dataUrl) {
        dispatch({
          type: 'LOAD_PROJECT',
          resetHistory: true,
          project: {
            ...project,
            project: { ...project.project, sourceImageDataUrl: dataUrl },
          },
        });
      }
    }
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showToast = useCallback((msg: string) => {
    setSaveToast(msg);
    setTimeout(() => setSaveToast(null), 2600);
  }, []);

  const handlePlaceFurniture = useCallback(() => {
    const { rooms, roles } = assignRoomRolesAndMaterials(project.rooms);
    const objects = autoFurnishRooms(rooms, project.walls, roles);
    dispatch({
      type: 'SET_OBJECTS',
      rooms,
      objects,
    });
    setSelected(null);
    showToast(`Placed ${objects.length} furniture items across ${rooms.length} rooms.`);
  }, [dispatch, project.rooms, project.walls, showToast]);

  const handleRemoveAllFurniture = useCallback(() => {
    dispatch({ type: 'SET_OBJECTS', objects: [] });
    setSelected((prev) => (prev?.kind === 'object' ? null : prev));
    showToast('Removed all furniture from the plan.');
  }, [dispatch, showToast]);

  const handleVaryWallMaterials = useCallback(
    (palette?: 'warm-brick' | 'urban-loft' | 'classic-brick' | 'gallery-slate') => {
      const varied = assignVariedWallMaterials(project.walls, project.rooms);
      const remap: Record<string, string[]> = {
        'warm-brick': ['ph-whitewashed-brick', 'ph-beige-wall-001', 'ph-white-plaster-02'],
        'urban-loft': ['ph-concrete-slab-wall', 'ph-dark-paneled-wood', 'ph-grey-plaster'],
        'classic-brick': ['ph-brick-wall-001', 'ph-beige-wall-002', 'ph-white-stucco'],
        'gallery-slate': ['ph-blue-plaster-wall', 'ph-plaster-grey-04', 'ph-white-plaster-02'],
      };
      const walls = palette
        ? varied.map((w, i) => {
            const set = remap[palette];
            if (i === 0) return { ...w, materialId: set[0] };
            if (i === varied.length - 1 || i % 3 === 1) return { ...w, materialId: set[1] };
            return { ...w, materialId: set[2] };
          })
        : varied;
      dispatch({
        type: 'LOAD_PROJECT',
        project: { ...project, walls },
      });
      showToast('Applied varied architectural wall finishes.');
    },
    [dispatch, project, showToast],
  );

  const handleSaveLocal = useCallback(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(project));
      showToast('Project saved to browser storage.');
    } catch {
      showToast('Could not save to localStorage (quota exceeded); use Export JSON.');
    }
  }, [project, showToast]);

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported project JSON.');
  }, [project, showToast]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#F6F5F1] text-zinc-900">
      {/* Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-stone-200 bg-white px-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-white">
              <Compass className="h-4 w-4 text-blue-400" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-zinc-900">PlanCraft 3D</span>
          </div>
          <div className="h-4 w-px bg-stone-200" />
          <input
            type="text"
            value={project.project.name}
            onChange={(e) => dispatch({ type: 'UPDATE_META', name: e.target.value })}
            aria-label="Project name"
            className="w-56 rounded border border-transparent px-2 py-1 text-xs font-medium text-zinc-700 hover:border-stone-200 focus:border-blue-500 focus:bg-stone-50 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          {saveToast && (
            <span className="rounded bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              {saveToast}
            </span>
          )}

          <div className="flex items-center rounded-md border border-stone-200 bg-stone-50 p-0.5">
            <button
              type="button"
              disabled={!canUndo}
              onClick={undo}
              title="Undo"
              className="rounded p-1.5 text-zinc-700 hover:bg-white disabled:opacity-35"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={redo}
              title="Redo"
              className="rounded p-1.5 text-zinc-700 hover:bg-white disabled:opacity-35"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleSaveLocal}
            className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>

          <button
            type="button"
            onClick={() => setShowAttribution(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50"
          >
            <Info className="h-3.5 w-3.5 text-zinc-500" />
            Assets ({assets.length})
          </button>

          <button
            type="button"
            onClick={() => setShowTour(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100"
          >
            <BookOpen className="h-3.5 w-3.5 text-blue-600" />
            Tour
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex min-h-0 flex-1">
        {/* Left Workflow Rail */}
        <nav className="flex w-44 shrink-0 flex-col justify-between border-r border-stone-200 bg-white p-2.5">
          <div className="space-y-1">
            {STAGES.map((s) => {
              const active = stage === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStage(s.id)}
                  className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium transition ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-zinc-700 hover:bg-stone-100'
                  }`}
                >
                  {s.icon}
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-md border border-stone-200 bg-stone-50 p-2.5 text-[11px] leading-relaxed text-zinc-600">
            <div className="font-semibold text-zinc-800">Plan Summary</div>
            <div className="mt-1 space-y-0.5 tabular-nums">
              <div>Rooms: {project.rooms.length}</div>
              <div>Walls: {project.walls.length}</div>
              <div>Openings: {project.openings.length}</div>
              <div>Objects: {project.objects.length}</div>
            </div>
          </div>
        </nav>

        {/* Center Viewport */}
        <main className="min-w-0 flex-1">
          {stage === 'upload' && (
            <UploadStage
              project={project}
              onLoadProject={(next) => {
                dispatch({ type: 'LOAD_PROJECT', project: next });
                setSelected(null);
              }}
              onRescaleProject={(factor) => dispatch({ type: 'RESCALE_PROJECT', factor })}
              onContinueToReview={() => setStage('review')}
              onContinueTo3D={() => setStage('view3d')}
            />
          )}

          {(stage === 'review' || stage === 'edit') && (
            <PlanEditor2D
              project={project}
              mode={stage}
              selected={selected}
              onSelect={setSelected}
              onAddWall={(wall) => dispatch({ type: 'ADD_WALL', wall })}
              onUpdateWall={(id, patch) => dispatch({ type: 'UPDATE_WALL', id, patch })}
              onAddRoom={(room) => dispatch({ type: 'ADD_ROOM', room })}
              onAddOpening={(opening) => dispatch({ type: 'ADD_OPENING', opening })}
              onUpdateOpening={(id, patch) => dispatch({ type: 'UPDATE_OPENING', id, patch })}
              onUpdateObjectPosition={(id, x, z) =>
                dispatch({ type: 'UPDATE_OBJECT', id, patch: { position: [x, 0, z] } })
              }
              onPlaceFurniture={handlePlaceFurniture}
              onRemoveAllFurniture={handleRemoveAllFurniture}
              onGenerate3D={() => setStage('view3d')}
            />
          )}

          {stage === 'view3d' && (
            <Scene3D
              project={project}
              assetById={byId}
              selected={selected}
              onSelect={setSelected}
              onToggleCeiling={() =>
                dispatch({
                  type: 'UPDATE_SETTINGS',
                  patch: { showCeiling: !project.settings.showCeiling },
                })
              }
              onToggleHdriBackdrop={() =>
                dispatch({
                  type: 'UPDATE_LIGHTING',
                  patch: { showHdriBackdrop: !(project.lighting.showHdriBackdrop ?? true) },
                })
              }
              onUpdateLighting={(patch) => dispatch({ type: 'UPDATE_LIGHTING', patch })}
              onUpdateObject={(id, patch) => dispatch({ type: 'UPDATE_OBJECT', id, patch })}
              onPlaceFurniture={handlePlaceFurniture}
              onRemoveAllFurniture={handleRemoveAllFurniture}
              handGesturesEnabled={handGesturesEnabled}
              onSetHandGesturesEnabled={(enabled) => {
                setHandGesturesEnabled(enabled);
                if (!enabled && cameraPermissionStatus === 'denied') {
                  showToast('Continuing with mouse & trackpad controls.');
                }
              }}
              deferCameraPrompt={showTour}
              onCameraPermissionChange={(status) => {
                setCameraPermissionStatus(status);
                if (status === 'denied') {
                  showToast('Camera permission declined — mouse & trackpad controls remain active.');
                }
              }}
            />
          )}
        </main>

        {/* Right Contextual Sidebar */}
        {stage !== 'upload' && (
          <RightInspector
            project={project}
            assets={assets}
            assetById={byId}
            selected={selected}
            onSelect={setSelected}
            onUpdateWall={(id, patch) => dispatch({ type: 'UPDATE_WALL', id, patch })}
            onDeleteWall={(id) => dispatch({ type: 'DELETE_WALL', id })}
            onSetAllWallsMaterial={(materialId) =>
              dispatch({ type: 'SET_ALL_WALLS_MATERIAL', materialId })
            }
            onUpdateRoom={(id, patch) => dispatch({ type: 'UPDATE_ROOM', id, patch })}
            onDeleteRoom={(id) => dispatch({ type: 'DELETE_ROOM', id })}
            onUpdateOpening={(id, patch) => dispatch({ type: 'UPDATE_OPENING', id, patch })}
            onDeleteOpening={(id) => dispatch({ type: 'DELETE_OPENING', id })}
            onAddObject={(object) => dispatch({ type: 'ADD_OBJECT', object })}
            onUpdateObject={(id, patch) => dispatch({ type: 'UPDATE_OBJECT', id, patch })}
            onDeleteObject={(id) => dispatch({ type: 'DELETE_OBJECT', id })}
            onCalibrateScale={(wallId, targetMeters) =>
              dispatch({ type: 'CALIBRATE_SCALE', wallId, targetMeters })
            }
            onAutoFurnish={handlePlaceFurniture}
            onVaryWallMaterials={handleVaryWallMaterials}
            onUpdateLighting={(patch) => dispatch({ type: 'UPDATE_LIGHTING', patch })}
            onUpdateSettings={(patch) => dispatch({ type: 'UPDATE_SETTINGS', patch })}
            onNotify={showToast}
          />
        )}
      </div>

      {/* Bottom Status Bar */}
      <footer className="flex h-7 shrink-0 items-center justify-between border-t border-stone-200 bg-white px-4 text-[11px] text-zinc-500">
        <div className="flex items-center gap-3">
          <span>
            Mode: <strong className="font-medium text-zinc-800">{stage.toUpperCase()}</strong>
          </span>
          <span className="tabular-nums">
            Scale: {project.project.pixelsPerMeter.toFixed(1)} px/m
          </span>
          <span>
            Selected:{' '}
            <strong className="font-medium text-zinc-700">
              {selected ? `${selected.kind} (${selected.id})` : 'None'}
            </strong>
          </span>
        </div>
        <div>
          {downloadingAssets.length > 0
            ? `Downloading ${downloadingAssets[0].name}${downloadingAssets.length > 1 ? ` (+${downloadingAssets.length - 1})` : ''}…`
            : assetsLoading
              ? 'Loading asset manifest...'
              : assetsError
                ? `Manifest error: ${assetsError}`
                : `${assets.filter((a) => a.storage !== 'remote').length} bundled · ${assets.filter((a) => a.storage === 'remote').length} cloud CC0 assets`}
        </div>
      </footer>

      <AttributionModal
        open={showAttribution}
        assets={assets}
        onClose={() => setShowAttribution(false)}
      />

      <FeatureTourModal
        open={showTour}
        onClose={() => setShowTour(false)}
        onNavigateStage={(nextStage) => setStage(nextStage)}
        handGesturesEnabled={handGesturesEnabled}
        onSetHandGesturesEnabled={setHandGesturesEnabled}
        cameraPermissionStatus={cameraPermissionStatus}
      />
    </div>
  );
};

export default App;
