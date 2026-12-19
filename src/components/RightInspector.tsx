import React, { useMemo, useState } from 'react';
import {
  Armchair,
  Box,
  CloudDownload,
  DoorOpen,
  ExternalLink,
  Lamp,
  Layers,
  Loader2,
  Palette,
  Plus,
  RefreshCw,
  Ruler,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Trees,
  AlertTriangle,
  AppWindow,
  Sliders,
} from 'lucide-react';
import { AssetCategory, AssetEntry } from '../types/assets';
import { ensureAssetReady, isAssetReady, useDownloadingAssets } from '../utils/assetLoader';
import {
  FloorPlanProject,
  LightingSettings,
  Opening,
  ProjectSettings,
  RenderMode,
  Room,
  SceneObject,
  SelectedElement,
  ShaderStyle,
  ToneMappingMode,
  Wall,
} from '../types/floorplan';
import { analyzeProjectIssues, polygonArea, polygonCentroid, wallLength } from '../utils/geometry';
import {
  RENDER_MODE_OPTIONS,
  SHADER_OPTIONS,
  STYLIZED_HDRI_PRESETS,
  TONE_MAPPING_OPTIONS,
} from '../utils/stylizedShaders';

type InspectorTab = 'properties' | 'assets' | 'lighting' | 'look';

interface RightInspectorProps {
  project: FloorPlanProject;
  assets: AssetEntry[];
  assetById: Map<string, AssetEntry>;
  selected: SelectedElement;
  onSelect: (sel: SelectedElement) => void;
  onUpdateWall: (id: string, patch: Partial<Wall>) => void;
  onDeleteWall: (id: string) => void;
  onSetAllWallsMaterial: (materialId: string) => void;
  onUpdateRoom: (id: string, patch: Partial<Room>) => void;
  onDeleteRoom: (id: string) => void;
  onUpdateOpening: (id: string, patch: Partial<Opening>) => void;
  onDeleteOpening: (id: string) => void;
  onAddObject: (obj: SceneObject) => void;
  onUpdateObject: (id: string, patch: Partial<SceneObject>) => void;
  onDeleteObject: (id: string) => void;
  onCalibrateScale: (wallId: string, targetMeters: number) => void;
  onAutoFurnish: () => void;
  onVaryWallMaterials: (palette?: 'warm-brick' | 'urban-loft' | 'classic-brick' | 'gallery-slate') => void;
  onUpdateLighting: (patch: Partial<LightingSettings>) => void;
  onUpdateSettings: (patch: Partial<ProjectSettings>) => void;
  onNotify?: (message: string) => void;
}

const CATEGORY_TABS: { id: AssetCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'furniture', label: 'Furniture', icon: <Armchair className="h-3.5 w-3.5" /> },
  { id: 'materials', label: 'Materials', icon: <Palette className="h-3.5 w-3.5" /> },
  { id: 'lighting', label: 'Lighting', icon: <Lamp className="h-3.5 w-3.5" /> },
  { id: 'plants', label: 'Plants', icon: <Trees className="h-3.5 w-3.5" /> },
  { id: 'doors', label: 'Doors', icon: <DoorOpen className="h-3.5 w-3.5" /> },
  { id: 'windows', label: 'Windows', icon: <AppWindow className="h-3.5 w-3.5" /> },
  { id: 'hdri', label: 'HDRI', icon: <Sparkles className="h-3.5 w-3.5" /> },
];

export const RightInspector: React.FC<RightInspectorProps> = ({
  project,
  assets,
  assetById,
  selected,
  onSelect,
  onUpdateWall,
  onDeleteWall,
  onSetAllWallsMaterial,
  onUpdateRoom,
  onDeleteRoom,
  onUpdateOpening,
  onDeleteOpening,
  onAddObject,
  onUpdateObject,
  onDeleteObject,
  onCalibrateScale,
  onAutoFurnish,
  onVaryWallMaterials,
  onUpdateLighting,
  onUpdateSettings,
  onNotify,
}) => {
  const [tab, setTab] = useState<InspectorTab>('properties');
  const [hdriFilter, setHdriFilter] = useState<'all' | 'stylized' | 'local'>('all');
  const [assetCat, setAssetCat] = useState<AssetCategory>('furniture');
  const [assetSubcat, setAssetSubcat] = useState<string>('all');
  const [matSubcat, setMatSubcat] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [calibrateInput, setCalibrateInput] = useState('');
  const { active: downloadingAssets } = useDownloadingAssets();
  const downloadingIds = useMemo(
    () => new Set(downloadingAssets.map((d) => d.id)),
    [downloadingAssets],
  );

  const requestAssetIfRemote = (asset?: AssetEntry) => {
    if (!asset || asset.storage !== 'remote' || isAssetReady(asset)) return;
    onNotify?.(`Downloading "${asset.name}" from ${asset.provider}…`);
    ensureAssetReady(asset).catch((err) => {
      const reason = err instanceof Error ? err.message : 'network error';
      onNotify?.(`Failed to download "${asset.name}" (${reason}).`);
    });
  };

  const selectedWall =
    selected?.kind === 'wall' ? project.walls.find((w) => w.id === selected.id) : undefined;
  const selectedRoom =
    selected?.kind === 'room' ? project.rooms.find((r) => r.id === selected.id) : undefined;
  const selectedOpening =
    selected?.kind === 'opening' ? project.openings.find((o) => o.id === selected.id) : undefined;
  const selectedObject =
    selected?.kind === 'object' ? project.objects.find((o) => o.id === selected.id) : undefined;

  const materialAssets = useMemo(
    () => assets.filter((a) => a.category === 'materials'),
    [assets],
  );

  const filteredPropMaterials = useMemo(() => {
    if (matSubcat === 'all') return materialAssets;
    return materialAssets.filter((m) => m.subcategory === matSubcat);
  }, [materialAssets, matSubcat]);

  const availableSubcats = useMemo(() => {
    const set = new Set<string>();
    for (const a of assets) {
      if (a.category === assetCat) set.add(a.subcategory);
    }
    return ['all', ...Array.from(set).sort()];
  }, [assets, assetCat]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((a) => {
      if (a.category !== assetCat) return false;
      if (assetSubcat !== 'all' && a.subcategory !== assetSubcat) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.subcategory.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
      );
    });
  }, [assetCat, assetSubcat, assets, searchQuery]);

  const advisories = useMemo(() => analyzeProjectIssues(project), [project]);

  const handleAssetAction = (asset: AssetEntry, mode: 'apply' | 'add') => {
    requestAssetIfRemote(asset);

    if (asset.category === 'materials') {
      if (selectedRoom) {
        onUpdateRoom(selectedRoom.id, { floorMaterialId: asset.id });
      } else if (selectedWall) {
        onUpdateWall(selectedWall.id, { materialId: asset.id });
      } else {
        onSetAllWallsMaterial(asset.id);
      }
      return;
    }

    if (asset.category === 'hdri') {
      onUpdateLighting({ hdriId: asset.id });
      return;
    }

    if (asset.category === 'doors' || asset.category === 'windows') {
      if (selectedOpening && selectedOpening.type === (asset.category === 'doors' ? 'door' : 'window')) {
        onUpdateOpening(selectedOpening.id, { assetId: asset.id });
      }
      return;
    }

    // Furniture, plants, lighting models
    if (mode === 'apply' && selectedObject) {
      onUpdateObject(selectedObject.id, { assetId: asset.id, name: asset.name });
      return;
    }

    const firstRoom = project.rooms[0];
    const [cx, cz] = firstRoom ? polygonCentroid(firstRoom.polygon) : [3, 3];
    const newObj: SceneObject = {
      id: `obj-${Date.now().toString(36)}`,
      assetId: asset.id,
      name: asset.name,
      position: [Number(cx.toFixed(2)), 0, Number(cz.toFixed(2))],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      colorTint: null,
    };
    onAddObject(newObj);
    onSelect({ kind: 'object', id: newObj.id });
  };

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-stone-200 bg-white">
      {/* Top Tabs */}
      <div className="grid grid-cols-4 gap-0.5 border-b border-stone-200 bg-stone-50/70 p-1">
        {(
          [
            { id: 'properties', label: 'Props', icon: <Layers className="h-3.5 w-3.5" /> },
            { id: 'assets', label: 'Assets', icon: <Box className="h-3.5 w-3.5" /> },
            { id: 'lighting', label: 'Lighting', icon: <Sun className="h-3.5 w-3.5" /> },
            { id: 'look', label: 'HDR & Look', icon: <Sliders className="h-3.5 w-3.5" /> },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center justify-center gap-1 rounded px-1 py-1.5 text-[11px] font-medium transition ${
              tab === t.id
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {t.icon}
            <span className="truncate">{t.label}</span>
          </button>
        ))}
      </div>

      {downloadingAssets.length > 0 && (
        <div className="flex items-center gap-2 border-b border-blue-200 bg-blue-50 px-3 py-2 text-[11px] font-medium text-blue-900">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-600" />
          <span className="min-w-0 flex-1 truncate">
            Downloading {downloadingAssets[0].name}
            {downloadingAssets.length > 1 ? ` (+${downloadingAssets.length - 1} more)` : ''}…
          </span>
        </div>
      )}

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4">
        {tab === 'properties' && (
          <div className="space-y-5">
            {!selected && (
              <div className="space-y-4">
                <div className="rounded-md border border-stone-200 bg-stone-50 p-3 text-xs text-zinc-600">
                  Select a wall, room, door/window, or furniture item in the 2D or 3D viewport to edit its geometry and
                  material.
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Global Defaults
                  </h3>
                  <div className="mt-2.5 space-y-3">
                    <label className="block text-xs text-zinc-700">
                      <span className="flex justify-between">
                        <span>Default Wall Height</span>
                        <span className="font-mono tabular-nums">{project.settings.wallHeight.toFixed(2)} m</span>
                      </span>
                      <input
                        type="range"
                        min={2.0}
                        max={4.5}
                        step={0.1}
                        value={project.settings.wallHeight}
                        onChange={(e) => onUpdateSettings({ wallHeight: Number(e.target.value) })}
                        className="mt-1 w-full accent-blue-600"
                      />
                    </label>
                    <label className="block text-xs text-zinc-700">
                      <span className="flex justify-between">
                        <span>Default Wall Thickness</span>
                        <span className="font-mono tabular-nums">{project.settings.wallThickness.toFixed(2)} m</span>
                      </span>
                      <input
                        type="range"
                        min={0.08}
                        max={0.4}
                        step={0.02}
                        value={project.settings.wallThickness}
                        onChange={(e) => onUpdateSettings({ wallThickness: Number(e.target.value) })}
                        className="mt-1 w-full accent-blue-600"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                      Wall Finish Palettes
                    </h3>
                    <button
                      type="button"
                      onClick={() => onVaryWallMaterials()}
                      className="text-[11px] font-medium text-blue-600 hover:underline"
                    >
                      Auto-Vary
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'warm-brick', label: 'Plaster & Brick' },
                        { id: 'urban-loft', label: 'Concrete & Oak' },
                        { id: 'classic-brick', label: 'Red Brick & Warm' },
                        { id: 'gallery-slate', label: 'Blue & Grey Plaster' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onVaryWallMaterials(p.id)}
                        className="rounded border border-stone-200 bg-stone-50 px-2 py-1.5 text-left text-[11px] font-medium text-zinc-800 hover:border-blue-400 hover:bg-blue-50/60"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                      Scene Objects ({project.objects.length})
                    </h3>
                    <button
                      type="button"
                      onClick={onAutoFurnish}
                      className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                    >
                      <Sparkles className="h-3 w-3" />
                      Auto-Furnish
                    </button>
                  </div>
                  <div className="mt-2 space-y-1">
                    {project.objects.map((obj) => (
                      <button
                        key={obj.id}
                        type="button"
                        onClick={() => onSelect({ kind: 'object', id: obj.id })}
                        className="flex w-full items-center justify-between rounded border border-stone-200 px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:bg-stone-50"
                      >
                        <span className="truncate font-medium">{obj.name}</span>
                        <span className="ml-2 font-mono text-[11px] text-zinc-400 tabular-nums">
                          {obj.position[0].toFixed(1)}, {obj.position[2].toFixed(1)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Wall Inspector */}
            {selectedWall && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                  <div>
                    <div className="text-sm font-semibold text-zinc-900">Wall Segment</div>
                    <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                      Length: {wallLength(selectedWall).toFixed(2)} m
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteWall(selectedWall.id);
                      onSelect(null);
                    }}
                    className="rounded p-1.5 text-red-600 hover:bg-red-50"
                    title="Delete wall"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <label className="block text-xs text-zinc-700">
                  <span className="flex justify-between">
                    <span>Thickness</span>
                    <span className="font-mono tabular-nums">{selectedWall.thickness.toFixed(2)} m</span>
                  </span>
                  <input
                    type="range"
                    min={0.08}
                    max={0.45}
                    step={0.02}
                    value={selectedWall.thickness}
                    onChange={(e) => onUpdateWall(selectedWall.id, { thickness: Number(e.target.value) })}
                    className="mt-1 w-full accent-blue-600"
                  />
                </label>

                <label className="block text-xs text-zinc-700">
                  <span className="flex justify-between">
                    <span>Height</span>
                    <span className="font-mono tabular-nums">{selectedWall.height.toFixed(2)} m</span>
                  </span>
                  <input
                    type="range"
                    min={2.0}
                    max={4.5}
                    step={0.1}
                    value={selectedWall.height}
                    onChange={(e) => onUpdateWall(selectedWall.id, { height: Number(e.target.value) })}
                    className="mt-1 w-full accent-blue-600"
                  />
                </label>

                {/* Scale Calibration */}
                <div className="rounded-md border border-stone-200 bg-stone-50 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-800">
                    <Ruler className="h-3.5 w-3.5 text-blue-600" />
                    <span>Calibrate Plan Scale</span>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Set this wall&apos;s known real length to scale the entire plan proportionally.
                  </p>
                  <div className="mt-2 flex gap-1.5">
                    <input
                      type="number"
                      step="0.1"
                      min="0.5"
                      placeholder={wallLength(selectedWall).toFixed(2)}
                      value={calibrateInput}
                      onChange={(e) => setCalibrateInput(e.target.value)}
                      className="w-full rounded border border-stone-300 bg-white px-2 py-1 text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Number(calibrateInput);
                        if (val > 0.2) {
                          onCalibrateScale(selectedWall.id, val);
                          setCalibrateInput('');
                        }
                      }}
                      className="shrink-0 rounded bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800"
                    >
                      Apply m
                    </button>
                  </div>
                </div>

                {/* Wall Material Picker */}
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-800">
                      Wall Material ({filteredPropMaterials.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onVaryWallMaterials()}
                        className="text-[11px] font-medium text-zinc-600 hover:text-zinc-900 hover:underline"
                      >
                        Vary all
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetAllWallsMaterial(selectedWall.materialId)}
                        className="text-[11px] font-medium text-blue-600 hover:underline"
                      >
                        Apply to all
                      </button>
                    </div>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {['all', 'paint', 'brick', 'concrete', 'wood', 'stone', 'tile', 'fabric'].map((sub) => {
                      const count = sub === 'all' ? materialAssets.length : materialAssets.filter((m) => m.subcategory === sub).length;
                      if (count === 0) return null;
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => setMatSubcat(sub)}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium capitalize ${
                            matSubcat === sub ? 'bg-zinc-900 text-white' : 'bg-stone-100 text-zinc-600 hover:bg-stone-200'
                          }`}
                        >
                          {sub}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
                    {filteredPropMaterials.map((mat) => (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => {
                          requestAssetIfRemote(mat);
                          onUpdateWall(selectedWall.id, { materialId: mat.id });
                        }}
                        className={`flex items-center gap-2 rounded border p-1.5 text-left text-[11px] transition ${
                          selectedWall.materialId === mat.id
                            ? 'border-blue-600 bg-blue-50/60 font-medium text-blue-900'
                            : 'border-stone-200 hover:bg-stone-50'
                        }`}
                      >
                        <img
                          src={mat.thumbnail || mat.maps?.map}
                          alt={mat.name}
                          loading="lazy"
                          className="h-6 w-6 shrink-0 rounded object-cover"
                        />
                        <span className="truncate">{mat.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Room Inspector */}
            {selectedRoom && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                  <div>
                    <div className="text-sm font-semibold text-zinc-900">{selectedRoom.name}</div>
                    <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                      Area: {polygonArea(selectedRoom.polygon).toFixed(2)} m²
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteRoom(selectedRoom.id);
                      onSelect(null);
                    }}
                    className="rounded p-1.5 text-red-600 hover:bg-red-50"
                    title="Delete room"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <label className="block text-xs text-zinc-700">
                  <span>Room Name</span>
                  <input
                    type="text"
                    value={selectedRoom.name}
                    onChange={(e) => onUpdateRoom(selectedRoom.id, { name: e.target.value })}
                    className="mt-1 w-full rounded border border-stone-300 px-2.5 py-1.5 text-xs"
                  />
                </label>

                <div>
                  <span className="text-xs font-medium text-zinc-800">
                    Floor Finish ({filteredPropMaterials.length})
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {['all', 'wood', 'tile', 'stone', 'concrete', 'fabric', 'paint'].map((sub) => {
                      const count = sub === 'all' ? materialAssets.length : materialAssets.filter((m) => m.subcategory === sub).length;
                      if (count === 0) return null;
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => setMatSubcat(sub)}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium capitalize ${
                            matSubcat === sub ? 'bg-zinc-900 text-white' : 'bg-stone-100 text-zinc-600 hover:bg-stone-200'
                          }`}
                        >
                          {sub}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
                    {filteredPropMaterials.map((mat) => (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => {
                          requestAssetIfRemote(mat);
                          onUpdateRoom(selectedRoom.id, { floorMaterialId: mat.id });
                        }}
                        className={`flex items-center gap-2 rounded border p-1.5 text-left text-[11px] transition ${
                          selectedRoom.floorMaterialId === mat.id
                            ? 'border-blue-600 bg-blue-50/60 font-medium text-blue-900'
                            : 'border-stone-200 hover:bg-stone-50'
                        }`}
                      >
                        <img
                          src={mat.thumbnail || mat.maps?.map}
                          alt={mat.name}
                          loading="lazy"
                          className="h-6 w-6 shrink-0 rounded object-cover"
                        />
                        <span className="truncate">{mat.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Opening Inspector */}
            {selectedOpening && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                  <div>
                    <div className="text-sm font-semibold capitalize text-zinc-900">
                      {selectedOpening.type} Opening
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Model: {assetById.get(selectedOpening.assetId)?.name ?? selectedOpening.assetId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteOpening(selectedOpening.id);
                      onSelect(null);
                    }}
                    className="rounded p-1.5 text-red-600 hover:bg-red-50"
                    title="Delete opening"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <label className="block text-xs text-zinc-700">
                  <span className="flex justify-between">
                    <span>Offset Along Wall</span>
                    <span className="font-mono tabular-nums">{selectedOpening.offset.toFixed(2)} m</span>
                  </span>
                  <input
                    type="range"
                    min={0.05}
                    max={8}
                    step={0.05}
                    value={selectedOpening.offset}
                    onChange={(e) => onUpdateOpening(selectedOpening.id, { offset: Number(e.target.value) })}
                    className="mt-1 w-full accent-blue-600"
                  />
                </label>

                <label className="block text-xs text-zinc-700">
                  <span className="flex justify-between">
                    <span>Width</span>
                    <span className="font-mono tabular-nums">{selectedOpening.width.toFixed(2)} m</span>
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={3.5}
                    step={0.05}
                    value={selectedOpening.width}
                    onChange={(e) => onUpdateOpening(selectedOpening.id, { width: Number(e.target.value) })}
                    className="mt-1 w-full accent-blue-600"
                  />
                </label>

                <label className="block text-xs text-zinc-700">
                  <span className="flex justify-between">
                    <span>Height</span>
                    <span className="font-mono tabular-nums">{selectedOpening.height.toFixed(2)} m</span>
                  </span>
                  <input
                    type="range"
                    min={0.6}
                    max={2.6}
                    step={0.05}
                    value={selectedOpening.height}
                    onChange={(e) => onUpdateOpening(selectedOpening.id, { height: Number(e.target.value) })}
                    className="mt-1 w-full accent-blue-600"
                  />
                </label>

                {selectedOpening.type === 'window' && (
                  <label className="block text-xs text-zinc-700">
                    <span className="flex justify-between">
                      <span>Sill Height</span>
                      <span className="font-mono tabular-nums">{selectedOpening.sillHeight.toFixed(2)} m</span>
                    </span>
                    <input
                      type="range"
                      min={0.2}
                      max={1.4}
                      step={0.05}
                      value={selectedOpening.sillHeight}
                      onChange={(e) =>
                        onUpdateOpening(selectedOpening.id, { sillHeight: Number(e.target.value) })
                      }
                      className="mt-1 w-full accent-blue-600"
                    />
                  </label>
                )}

                <div>
                  <span className="text-xs font-medium text-zinc-800">
                    Switch {selectedOpening.type === 'door' ? 'Door' : 'Window'} Style
                  </span>
                  <div className="mt-2 space-y-1.5">
                    {assets
                      .filter((a) => a.category === (selectedOpening.type === 'door' ? 'doors' : 'windows'))
                      .map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => onUpdateOpening(selectedOpening.id, { assetId: a.id })}
                          className={`flex w-full items-center justify-between rounded border px-2.5 py-2 text-left text-xs ${
                            selectedOpening.assetId === a.id
                              ? 'border-blue-600 bg-blue-50/70 font-medium text-blue-900'
                              : 'border-stone-200 hover:bg-stone-50'
                          }`}
                        >
                          <span>{a.name}</span>
                          <span className="text-[10px] uppercase text-zinc-400">{a.license}</span>
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            )}

            {/* Furniture / Object Inspector */}
            {selectedObject && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                  <div>
                    <div className="text-sm font-semibold text-zinc-900">{selectedObject.name}</div>
                    <div className="text-[11px] text-zinc-500">
                      Asset: {assetById.get(selectedObject.assetId)?.name ?? selectedObject.assetId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteObject(selectedObject.id);
                      onSelect(null);
                    }}
                    className="rounded p-1.5 text-red-600 hover:bg-red-50"
                    title="Delete object"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Quick Switch Same Subcategory */}
                {(() => {
                  const curAsset = assetById.get(selectedObject.assetId);
                  const alts = curAsset
                    ? assets.filter((a) => a.subcategory === curAsset.subcategory)
                    : [];
                  if (alts.length <= 1) return null;
                  return (
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-800">
                        <RefreshCw className="h-3.5 w-3.5 text-blue-600" />
                        <span>Switch {curAsset?.subcategory} Model</span>
                      </div>
                      <div className="mt-2 space-y-1">
                        {alts.map((alt) => (
                          <button
                            key={alt.id}
                            type="button"
                            onClick={() => {
                              requestAssetIfRemote(alt);
                              onUpdateObject(selectedObject.id, { assetId: alt.id, name: alt.name });
                            }}
                            className={`flex w-full items-center justify-between rounded border px-2.5 py-1.5 text-left text-xs ${
                              selectedObject.assetId === alt.id
                                ? 'border-blue-600 bg-blue-50/70 font-medium text-blue-900'
                                : 'border-stone-200 hover:bg-stone-50'
                            }`}
                          >
                            <span className="truncate">{alt.name}</span>
                            <span className="ml-2 shrink-0 text-[10px] text-zinc-400">
                              {downloadingIds.has(alt.id)
                                ? 'Downloading…'
                                : alt.storage === 'remote' && !isAssetReady(alt)
                                  ? 'cloud'
                                  : alt.provider}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-3 gap-1.5">
                  <label className="block text-xs text-zinc-700">
                    <span>X (m)</span>
                    <input
                      type="number"
                      step={0.1}
                      value={Number(selectedObject.position[0].toFixed(2))}
                      onChange={(e) =>
                        onUpdateObject(selectedObject.id, {
                          position: [
                            Number(e.target.value),
                            selectedObject.position[1],
                            selectedObject.position[2],
                          ],
                        })
                      }
                      className="mt-1 w-full rounded border border-stone-300 px-2 py-1 text-xs tabular-nums"
                    />
                  </label>
                  <label className="block text-xs text-zinc-700">
                    <span>Y (m)</span>
                    <input
                      type="number"
                      step={0.1}
                      value={Number(selectedObject.position[1].toFixed(2))}
                      onChange={(e) =>
                        onUpdateObject(selectedObject.id, {
                          position: [
                            selectedObject.position[0],
                            Number(e.target.value),
                            selectedObject.position[2],
                          ],
                        })
                      }
                      className="mt-1 w-full rounded border border-stone-300 px-2 py-1 text-xs tabular-nums"
                    />
                  </label>
                  <label className="block text-xs text-zinc-700">
                    <span>Z (m)</span>
                    <input
                      type="number"
                      step={0.1}
                      value={Number(selectedObject.position[2].toFixed(2))}
                      onChange={(e) =>
                        onUpdateObject(selectedObject.id, {
                          position: [
                            selectedObject.position[0],
                            selectedObject.position[1],
                            Number(e.target.value),
                          ],
                        })
                      }
                      className="mt-1 w-full rounded border border-stone-300 px-2 py-1 text-xs tabular-nums"
                    />
                  </label>
                </div>

                {/* Quick Nudge & Rotate Controls */}
                <div className="flex items-center justify-between gap-1 rounded border border-stone-200 bg-stone-50 p-1.5 text-[11px]">
                  <span className="px-1 font-medium text-zinc-600">Nudge</span>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { label: '←', dx: -0.25, dz: 0 },
                        { label: '→', dx: 0.25, dz: 0 },
                        { label: '↑', dx: 0, dz: -0.25 },
                        { label: '↓', dx: 0, dz: 0.25 },
                      ] as const
                    ).map((n) => (
                      <button
                        key={n.label}
                        type="button"
                        onClick={() =>
                          onUpdateObject(selectedObject.id, {
                            position: [
                              Number((selectedObject.position[0] + n.dx).toFixed(2)),
                              selectedObject.position[1],
                              Number((selectedObject.position[2] + n.dz).toFixed(2)),
                            ],
                          })
                        }
                        className="rounded border border-stone-200 bg-white px-2 py-0.5 font-mono text-zinc-800 hover:bg-stone-100"
                      >
                        {n.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateObject(selectedObject.id, {
                          rotation: [0, selectedObject.rotation[1] + Math.PI / 4, 0],
                        })
                      }
                      className="rounded border border-stone-200 bg-white px-2 py-0.5 font-medium text-zinc-800 hover:bg-stone-100"
                    >
                      +45°
                    </button>
                  </div>
                </div>

                <label className="block text-xs text-zinc-700">
                  <span className="flex justify-between">
                    <span>Rotation</span>
                    <span className="font-mono tabular-nums">
                      {Math.round((selectedObject.rotation[1] * 180) / Math.PI)}°
                    </span>
                  </span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={15}
                    value={Math.round((selectedObject.rotation[1] * 180) / Math.PI)}
                    onChange={(e) =>
                      onUpdateObject(selectedObject.id, {
                        rotation: [0, (Number(e.target.value) * Math.PI) / 180, 0],
                      })
                    }
                    className="mt-1 w-full accent-blue-600"
                  />
                </label>

                <label className="block text-xs text-zinc-700">
                  <span className="flex justify-between">
                    <span>Uniform Scale</span>
                    <span className="font-mono tabular-nums">{selectedObject.scale[0].toFixed(2)}×</span>
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.05}
                    value={selectedObject.scale[0]}
                    onChange={(e) => {
                      const s = Number(e.target.value);
                      onUpdateObject(selectedObject.id, { scale: [s, s, s] });
                    }}
                    className="mt-1 w-full accent-blue-600"
                  />
                </label>

                <div>
                  <span className="text-xs text-zinc-700">Finish Tint</span>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    {[null, '#e2e8f0', '#d6c3a5', '#8b5e3c', '#334155', '#3f6212'].map((tint, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onUpdateObject(selectedObject.id, { colorTint: tint })}
                        className={`h-6 w-6 rounded-full border ${
                          selectedObject.colorTint === tint
                            ? 'ring-2 ring-blue-600 ring-offset-1'
                            : 'border-stone-300'
                        }`}
                        style={{ backgroundColor: tint ?? '#ffffff' }}
                        title={tint ?? 'Original material'}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Asset Library Tab */}
        {tab === 'assets' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                placeholder="Search local CC0 assets..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-md border border-stone-200 bg-stone-50 py-1.5 pr-3 pl-8 text-xs focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {CATEGORY_TABS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setAssetCat(cat.id);
                    setAssetSubcat('all');
                  }}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition ${
                    assetCat === cat.id
                      ? 'bg-zinc-900 text-white'
                      : 'bg-stone-100 text-zinc-700 hover:bg-stone-200'
                  }`}
                >
                  {cat.icon}
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>

            {availableSubcats.length > 2 && (
              <div className="flex flex-wrap gap-1 border-b border-stone-100 pb-2">
                {availableSubcats.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setAssetSubcat(sub)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium capitalize ${
                      assetSubcat === sub
                        ? 'bg-blue-600 text-white'
                        : 'bg-stone-100 text-zinc-600 hover:bg-stone-200'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            )}

            <div className="text-[11px] text-zinc-500 tabular-nums">
              Showing {filteredAssets.length} CC0 {assetCat} (
              {filteredAssets.filter((a) => a.storage !== 'remote').length} local ·{' '}
              {filteredAssets.filter((a) => a.storage === 'remote').length} on-demand)
            </div>

            <div className="space-y-2 pt-0.5">
              {filteredAssets.map((asset) => {
                const isHdriActive = asset.category === 'hdri' && project.lighting.hdriId === asset.id;
                const isRemotePending = asset.storage === 'remote' && !isAssetReady(asset);
                const isDownloading = downloadingIds.has(asset.id);
                const thumbSrc = asset.thumbnail || (asset.category === 'materials' ? asset.maps?.map : undefined);
                return (
                  <div
                    key={asset.id}
                    className={`rounded-md border p-2.5 transition ${
                      isHdriActive ? 'border-blue-600 bg-blue-50/50' : 'border-stone-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {thumbSrc ? (
                        <img
                          src={thumbSrc}
                          alt={asset.name}
                          loading="lazy"
                          className="h-11 w-11 shrink-0 rounded border border-stone-200 bg-stone-50 object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-stone-200 bg-stone-50 text-zinc-500">
                          {asset.category === 'lighting' && <Lamp className="h-4 w-4" />}
                          {asset.category === 'plants' && <Trees className="h-4 w-4" />}
                          {asset.category === 'doors' && <DoorOpen className="h-4 w-4" />}
                          {asset.category === 'windows' && <AppWindow className="h-4 w-4" />}
                          {asset.category === 'hdri' && <Sparkles className="h-4 w-4" />}
                          {asset.category === 'furniture' && <Armchair className="h-4 w-4" />}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <div className="truncate text-xs font-medium text-zinc-900">{asset.name}</div>
                          {asset.sourceUrl && (
                            <a
                              href={asset.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              title={`Open source link (${asset.provider})`}
                              className="shrink-0 text-zinc-400 hover:text-blue-600"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-500">
                          <span className="truncate">
                            {asset.subcategory} · {asset.format.toUpperCase()} · {asset.license}
                          </span>
                          {isRemotePending && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-sky-50 px-1 py-0.2 text-[9px] font-medium text-sky-700">
                              <CloudDownload className="h-2.5 w-2.5" />
                              Link
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-1.5">
                      {asset.category === 'materials' ? (
                        <button
                          type="button"
                          onClick={() => handleAssetAction(asset, 'apply')}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-stone-100 px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-stone-200"
                        >
                          {isDownloading && <Loader2 className="h-3 w-3 animate-spin text-blue-600" />}
                          <span>
                            {isDownloading
                              ? 'Downloading material…'
                              : selectedRoom
                                ? 'Apply to Selected Floor'
                                : selectedWall
                                  ? 'Apply to Selected Wall'
                                  : 'Apply to All Walls'}
                          </span>
                        </button>
                      ) : asset.category === 'hdri' ? (
                        <button
                          type="button"
                          onClick={() => handleAssetAction(asset, 'apply')}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-stone-100 px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-stone-200"
                        >
                          {isDownloading && <Loader2 className="h-3 w-3 animate-spin text-blue-600" />}
                          <span>
                            {isDownloading
                              ? 'Downloading HDRI…'
                              : isHdriActive
                                ? 'Active Studio HDRI'
                                : 'Use Environment'}
                          </span>
                        </button>
                      ) : asset.category === 'doors' || asset.category === 'windows' ? (
                        <button
                          type="button"
                          disabled={
                            !selectedOpening ||
                            selectedOpening.type !== (asset.category === 'doors' ? 'door' : 'window')
                          }
                          onClick={() => handleAssetAction(asset, 'apply')}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-stone-100 px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-stone-200 disabled:opacity-50"
                        >
                          {isDownloading && <Loader2 className="h-3 w-3 animate-spin text-blue-600" />}
                          <span>
                            {isDownloading
                              ? 'Downloading…'
                              : selectedOpening
                                ? 'Apply to Selected Opening'
                                : 'Select a Door/Window First'}
                          </span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleAssetAction(asset, 'add')}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded bg-zinc-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-zinc-800"
                          >
                            {isDownloading ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Plus className="h-3 w-3" />
                            )}
                            {isDownloading ? 'Downloading…' : 'Place'}
                          </button>
                          {selectedObject && (
                            <button
                              type="button"
                              onClick={() => handleAssetAction(asset, 'apply')}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-stone-50"
                            >
                              {isDownloading ? (
                                <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
                              ) : (
                                <RefreshCw className="h-3 w-3" />
                              )}
                              {isDownloading ? 'Downloading…' : 'Swap'}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Lighting Rig & Advisories Tab */}
        {tab === 'lighting' && (
          <div className="space-y-4">
            {/* One-Click Lighting Mood Presets */}
            <div>
              <div className="text-xs font-semibold text-zinc-800">Lighting Mood Presets</div>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {(
                  [
                    {
                      label: 'Stylized Dusk',
                      patch: {
                        ambientIntensity: 0.34,
                        directionalIntensity: 1.85,
                        colorTemperature: 5000,
                        sunAzimuth: 42,
                        sunElevation: 48,
                        hemisphereIntensity: 0.45,
                        rimFillIntensity: 0.38,
                        hdriIntensity: 0.85,
                        interiorGlow: 0.8,
                        interiorLightColor: '#ffd6a0',
                        exposure: 1.08,
                        toneMapping: 'aces',
                        hdriId: 'stylized-golden-dusk',
                        shaderStyle: 'stylized',
                        renderMode: 'shaded',
                      },
                    },
                    {
                      label: 'Atelier Daylight',
                      patch: {
                        ambientIntensity: 0.38,
                        directionalIntensity: 1.95,
                        colorTemperature: 5600,
                        sunAzimuth: 60,
                        sunElevation: 58,
                        hemisphereIntensity: 0.55,
                        rimFillIntensity: 0.42,
                        hdriIntensity: 0.85,
                        interiorGlow: 0.45,
                        interiorLightColor: '#fff3e0',
                        exposure: 1.06,
                        toneMapping: 'agx',
                        hdriId: 'stylized-atelier-daylight',
                        shaderStyle: 'stylized',
                        renderMode: 'shaded',
                      },
                    },
                    {
                      label: 'Blueprint Neon',
                      patch: {
                        ambientIntensity: 0.24,
                        directionalIntensity: 1.35,
                        colorTemperature: 6400,
                        sunAzimuth: 135,
                        sunElevation: 34,
                        hemisphereIntensity: 0.35,
                        rimFillIntensity: 0.65,
                        hdriIntensity: 0.95,
                        interiorGlow: 1.15,
                        interiorLightColor: '#dbeafe',
                        exposure: 1.12,
                        toneMapping: 'aces',
                        hdriId: 'stylized-blueprint-neon',
                        shaderStyle: 'cel',
                        renderMode: 'shaded',
                      },
                    },
                    {
                      label: 'Warm Evening',
                      patch: {
                        ambientIntensity: 0.18,
                        directionalIntensity: 0.65,
                        colorTemperature: 3100,
                        sunAzimuth: 25,
                        sunElevation: 22,
                        hemisphereIntensity: 0.25,
                        rimFillIntensity: 0.28,
                        hdriIntensity: 0.72,
                        interiorGlow: 1.65,
                        interiorLightColor: '#ffb870',
                        exposure: 1.1,
                        toneMapping: 'aces',
                        hdriId: 'stylized-terracotta-pastel',
                        shaderStyle: 'stylized',
                        renderMode: 'shaded',
                      },
                    },
                    {
                      label: 'Nordic Softbox',
                      patch: {
                        ambientIntensity: 0.44,
                        directionalIntensity: 1.4,
                        colorTemperature: 5900,
                        sunAzimuth: 80,
                        sunElevation: 62,
                        hemisphereIntensity: 0.62,
                        rimFillIntensity: 0.4,
                        hdriIntensity: 0.85,
                        interiorGlow: 0.55,
                        interiorLightColor: '#fff3e0',
                        exposure: 1.05,
                        toneMapping: 'neutral',
                        hdriId: 'stylized-nordic-mint',
                        shaderStyle: 'stylized',
                        renderMode: 'shaded',
                      },
                    },
                    {
                      label: 'Velvet Gallery',
                      patch: {
                        ambientIntensity: 0.14,
                        directionalIntensity: 1.55,
                        colorTemperature: 4300,
                        sunAzimuth: 155,
                        sunElevation: 42,
                        hemisphereIntensity: 0.22,
                        rimFillIntensity: 0.52,
                        hdriIntensity: 1.2,
                        interiorGlow: 1.45,
                        interiorLightColor: '#ffb870',
                        exposure: 1.14,
                        toneMapping: 'aces',
                        hdriId: 'stylized-velvet-noir',
                        shaderStyle: 'stylized',
                        renderMode: 'shaded',
                      },
                    },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onUpdateLighting(preset.patch)}
                    className="rounded border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-left text-[11px] font-medium text-zinc-800 hover:border-blue-400 hover:bg-blue-50/60"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sun Rig & Direction */}
            <div className="space-y-2.5 border-t border-stone-200 pt-3">
              <div className="text-xs font-semibold text-zinc-800">Sun Rig & Key Light</div>

              <label className="block text-xs text-zinc-700">
                <span className="flex justify-between">
                  <span>Sun Azimuth</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(project.lighting.sunAzimuth ?? 42)}°
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={project.lighting.sunAzimuth ?? 42}
                  onChange={(e) => onUpdateLighting({ sunAzimuth: Number(e.target.value) })}
                  className="mt-1 w-full accent-blue-600"
                />
              </label>

              <label className="block text-xs text-zinc-700">
                <span className="flex justify-between">
                  <span>Sun Elevation</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(project.lighting.sunElevation ?? 48)}°
                  </span>
                </span>
                <input
                  type="range"
                  min={10}
                  max={85}
                  step={1}
                  value={project.lighting.sunElevation ?? 48}
                  onChange={(e) => onUpdateLighting({ sunElevation: Number(e.target.value) })}
                  className="mt-1 w-full accent-blue-600"
                />
              </label>

              <label className="block text-xs text-zinc-700">
                <span className="flex justify-between">
                  <span>Sunlight Intensity</span>
                  <span className="font-mono tabular-nums">
                    {project.lighting.directionalIntensity.toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={3.5}
                  step={0.05}
                  value={project.lighting.directionalIntensity}
                  onChange={(e) =>
                    onUpdateLighting({ directionalIntensity: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-blue-600"
                />
              </label>

              <label className="block text-xs text-zinc-700">
                <span className="flex justify-between">
                  <span>Color Temperature</span>
                  <span className="font-mono tabular-nums">
                    {project.lighting.colorTemperature} K
                  </span>
                </span>
                <input
                  type="range"
                  min={2700}
                  max={7500}
                  step={100}
                  value={project.lighting.colorTemperature}
                  onChange={(e) =>
                    onUpdateLighting({ colorTemperature: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-blue-600"
                />
              </label>
            </div>

            {/* Fill, Bounce & Practical Interior Lights */}
            <div className="space-y-2.5 border-t border-stone-200 pt-3">
              <div className="text-xs font-semibold text-zinc-800">Fill & Practical Lamps</div>

              <label className="block text-xs text-zinc-700">
                <span className="flex justify-between">
                  <span>Ambient Fill</span>
                  <span className="font-mono tabular-nums">
                    {project.lighting.ambientIntensity.toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.05}
                  value={project.lighting.ambientIntensity}
                  onChange={(e) =>
                    onUpdateLighting({ ambientIntensity: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-blue-600"
                />
              </label>

              <label className="block text-xs text-zinc-700">
                <span className="flex justify-between">
                  <span>Sky / Ground Bounce</span>
                  <span className="font-mono tabular-nums">
                    {(project.lighting.hemisphereIntensity ?? 0.45).toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={project.lighting.hemisphereIntensity ?? 0.45}
                  onChange={(e) =>
                    onUpdateLighting({ hemisphereIntensity: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-blue-600"
                />
              </label>

              <label className="block text-xs text-zinc-700">
                <span className="flex justify-between">
                  <span>Rim Counter-Fill</span>
                  <span className="font-mono tabular-nums">
                    {(project.lighting.rimFillIntensity ?? 0.38).toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={project.lighting.rimFillIntensity ?? 0.38}
                  onChange={(e) =>
                    onUpdateLighting({ rimFillIntensity: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-blue-600"
                />
              </label>

              <label className="block text-xs text-zinc-700">
                <span className="flex justify-between">
                  <span>Interior Lamp Glow</span>
                  <span className="font-mono tabular-nums">
                    {(project.lighting.interiorGlow ?? 0.8).toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={2.5}
                  step={0.05}
                  value={project.lighting.interiorGlow ?? 0.8}
                  onChange={(e) => onUpdateLighting({ interiorGlow: Number(e.target.value) })}
                  className="mt-1 w-full accent-blue-600"
                />
              </label>

              <div>
                <div className="text-[11px] font-medium text-zinc-700">Interior Lamp Tint</div>
                <div className="mt-1 grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { label: 'Candle', hex: '#ffb870' },
                      { label: 'Warm', hex: '#ffd6a0' },
                      { label: 'Soft', hex: '#fff3e0' },
                      { label: 'Cool', hex: '#dbeafe' },
                    ] as const
                  ).map((tint) => {
                    const active = (project.lighting.interiorLightColor ?? '#ffd6a0') === tint.hex;
                    return (
                      <button
                        key={tint.label}
                        type="button"
                        onClick={() => onUpdateLighting({ interiorLightColor: tint.hex })}
                        className={`flex items-center justify-center gap-1 rounded border py-1 text-[10px] font-medium ${
                          active
                            ? 'border-blue-600 bg-blue-50 text-blue-900'
                            : 'border-stone-200 text-zinc-700 hover:bg-stone-50'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/15"
                          style={{ backgroundColor: tint.hex }}
                        />
                        {tint.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Tone Mapping, Exposure & Shadows */}
            <div className="space-y-2.5 border-t border-stone-200 pt-3">
              <div className="text-xs font-semibold text-zinc-800">Tone Mapping & Shadows</div>

              <label className="block text-xs text-zinc-700">
                <span className="font-medium">Tone Mapping</span>
                <select
                  value={project.lighting.toneMapping ?? 'aces'}
                  onChange={(e) =>
                    onUpdateLighting({ toneMapping: e.target.value as ToneMappingMode })
                  }
                  className="mt-1 w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
                >
                  {TONE_MAPPING_OPTIONS.map((tm) => (
                    <option key={tm.id} value={tm.id}>
                      {tm.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-zinc-700">
                <span className="flex justify-between">
                  <span>Exposure</span>
                  <span className="font-mono tabular-nums">
                    {(project.lighting.exposure ?? 1.08).toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.02}
                  value={project.lighting.exposure ?? 1.08}
                  onChange={(e) => onUpdateLighting({ exposure: Number(e.target.value) })}
                  className="mt-1 w-full accent-blue-600"
                />
              </label>

              <label className="flex items-center justify-between rounded border border-stone-200 px-3 py-2 text-xs text-zinc-800">
                <span>Dynamic Sun Shadows</span>
                <input
                  type="checkbox"
                  checked={project.lighting.shadowsEnabled}
                  onChange={(e) => onUpdateLighting({ shadowsEnabled: e.target.checked })}
                  className="h-4 w-4 accent-blue-600"
                />
              </label>

              <label className="flex items-center justify-between rounded border border-stone-200 px-3 py-2 text-xs text-zinc-800">
                <span>Floor Contact Shadows</span>
                <input
                  type="checkbox"
                  checked={project.lighting.contactShadowsEnabled ?? true}
                  onChange={(e) =>
                    onUpdateLighting({ contactShadowsEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-blue-600"
                />
              </label>

              <label className="flex items-center justify-between rounded border border-stone-200 px-3 py-2 text-xs text-zinc-800">
                <span>Show Ceiling Slab</span>
                <input
                  type="checkbox"
                  checked={project.settings.showCeiling}
                  onChange={(e) => onUpdateSettings({ showCeiling: e.target.checked })}
                  className="h-4 w-4 accent-blue-600"
                />
              </label>
            </div>

            {/* Lightweight Rule-Based Layout Checks */}
            <div className="border-t border-stone-200 pt-3">
              <div className="text-xs font-semibold text-zinc-800">Spatial Clearance Check</div>
              {advisories.length === 0 ? (
                <p className="mt-1 text-[11px] text-emerald-700">
                  No wall intersections or doorway blockages detected.
                </p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {advisories.map((adv) => (
                    <div
                      key={adv.id}
                      className="flex items-start gap-2 rounded border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900"
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>{adv.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Dedicated HDR, Shaders & Rendering Modes Tab */}
        {tab === 'look' && (
          <div className="space-y-4">
            {/* Rendering Modes */}
            <div>
              <div className="text-xs font-semibold text-zinc-800">Rendering Mode</div>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Switch how geometry, topology, and scene passes are rendered.
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {RENDER_MODE_OPTIONS.map((rm) => {
                  const active = (project.lighting.renderMode ?? 'shaded') === rm.id;
                  return (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => onUpdateLighting({ renderMode: rm.id as RenderMode })}
                      className={`rounded border px-2.5 py-2 text-left transition ${
                        active
                          ? 'border-blue-600 bg-blue-50/80 text-blue-950'
                          : 'border-stone-200 bg-stone-50 text-zinc-800 hover:border-blue-400 hover:bg-blue-50/40'
                      }`}
                    >
                      <div className="text-[11px] font-semibold">{rm.label}</div>
                      <div className="text-[10px] text-zinc-500">{rm.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Surface Shaders */}
            <div className="border-t border-stone-200 pt-3">
              <div className="text-xs font-semibold text-zinc-800">Surface Shader</div>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                GLSL material shading style (auto-switches to Full Shaded).
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {SHADER_OPTIONS.map((sh) => {
                  const active =
                    (project.lighting.shaderStyle ?? 'stylized') === sh.id &&
                    (project.lighting.renderMode ?? 'shaded') === 'shaded';
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() =>
                        onUpdateLighting({
                          shaderStyle: sh.id as ShaderStyle,
                          renderMode: 'shaded',
                        })
                      }
                      className={`rounded border px-2.5 py-2 text-left transition ${
                        active
                          ? 'border-blue-600 bg-blue-50/80 text-blue-950'
                          : 'border-stone-200 bg-stone-50 text-zinc-800 hover:border-blue-400 hover:bg-blue-50/40'
                      }`}
                    >
                      <div className="text-[11px] font-semibold">{sh.label}</div>
                      <div className="text-[10px] text-zinc-500">{sh.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* HDR Environments */}
            <div className="space-y-2.5 border-t border-stone-200 pt-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-zinc-800">HDR Environments</div>
                <span className="text-[10px] text-zinc-500">
                  {STYLIZED_HDRI_PRESETS.length + assets.filter((a) => a.category === 'hdri').length} total
                </span>
              </div>

              <label className="block text-xs text-zinc-700">
                <span className="flex justify-between">
                  <span>HDRI Intensity</span>
                  <span className="font-mono tabular-nums">
                    {(project.lighting.hdriIntensity ?? 1.15).toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  min={0.1}
                  max={2.5}
                  step={0.05}
                  value={project.lighting.hdriIntensity ?? 1.15}
                  onChange={(e) => onUpdateLighting({ hdriIntensity: Number(e.target.value) })}
                  className="mt-1 w-full accent-blue-600"
                />
              </label>

              <label className="flex items-center justify-between rounded border border-stone-200 px-3 py-2 text-xs text-zinc-800">
                <span>Show Sky / HDRI Backdrop</span>
                <input
                  type="checkbox"
                  checked={project.lighting.showHdriBackdrop ?? true}
                  onChange={(e) => onUpdateLighting({ showHdriBackdrop: e.target.checked })}
                  className="h-4 w-4 accent-blue-600"
                />
              </label>

              {/* Filter Pills */}
              <div className="flex gap-1 rounded bg-stone-100 p-0.5 text-[11px]">
                {(
                  [
                    { id: 'all', label: 'All HDRs' },
                    { id: 'stylized', label: `Stylized (${STYLIZED_HDRI_PRESETS.length})` },
                    {
                      id: 'local',
                      label: `Studio .hdr (${assets.filter((a) => a.category === 'hdri').length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHdriFilter(f.id)}
                    className={`flex-1 rounded py-1 font-medium transition ${
                      hdriFilter === f.id
                        ? 'bg-white text-zinc-900 shadow-2xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {(hdriFilter === 'all' || hdriFilter === 'stylized') && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-zinc-500">
                    Stylized Procedural HDRs
                  </div>
                  {STYLIZED_HDRI_PRESETS.map((hdri) => (
                    <button
                      key={hdri.id}
                      type="button"
                      onClick={() => onUpdateLighting({ hdriId: hdri.id })}
                      className={`flex w-full items-center gap-2 rounded border p-1.5 text-left text-xs ${
                        project.lighting.hdriId === hdri.id
                          ? 'border-blue-600 bg-blue-50/70 font-medium text-blue-900'
                          : 'border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      <div
                        className="h-7 w-11 shrink-0 rounded border border-black/10"
                        style={{
                          background: `linear-gradient(180deg, ${hdri.zenithColor} 0%, ${hdri.midSkyColor} 52%, ${hdri.horizonColor} 100%)`,
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{hdri.name}</div>
                        <div className="truncate text-[10px] font-normal text-zinc-500">
                          {hdri.subtitle}
                        </div>
                      </div>
                      <span className="text-[10px] text-zinc-500">HDR</span>
                    </button>
                  ))}
                </div>
              )}

              {(hdriFilter === 'all' || hdriFilter === 'local') && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-zinc-500">
                    Studio .hdr Environments (On-Demand Link)
                  </div>
                  <div className="max-h-64 space-y-1.5 overflow-y-auto pr-0.5">
                    {assets
                      .filter((a) => a.category === 'hdri')
                      .map((hdri) => (
                        <button
                          key={hdri.id}
                          type="button"
                          onClick={() => {
                            requestAssetIfRemote(hdri);
                            onUpdateLighting({ hdriId: hdri.id });
                          }}
                          className={`flex w-full items-center gap-2 rounded border p-1.5 text-left text-xs ${
                            project.lighting.hdriId === hdri.id
                              ? 'border-blue-600 bg-blue-50/70 font-medium text-blue-900'
                              : 'border-stone-200 hover:bg-stone-50'
                          }`}
                        >
                          {hdri.thumbnail ? (
                            <img
                              src={hdri.thumbnail}
                              alt={hdri.name}
                              loading="lazy"
                              className="h-7 w-11 shrink-0 rounded object-cover"
                            />
                          ) : (
                            <div className="flex h-7 w-11 shrink-0 items-center justify-center rounded bg-stone-100">
                              <Sparkles className="h-3.5 w-3.5 text-zinc-500" />
                            </div>
                          )}
                          <span className="min-w-0 flex-1 truncate">{hdri.name}</span>
                          <span className="text-[10px] text-zinc-500">
                            {downloadingIds.has(hdri.id)
                              ? 'Downloading…'
                              : hdri.storage === 'remote' && !isAssetReady(hdri)
                                ? 'Cloud'
                                : '1K'}
                          </span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
