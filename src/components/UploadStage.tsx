import React, { useCallback, useRef, useState } from 'react';
import {
  FileUp,
  FolderOpen,
  RotateCw,
  ScanLine,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { FloorPlanProject } from '../types/floorplan';
import { detectFloorPlanGeometry } from '../utils/imageDetection';
import { createSampleProject, generateSamplePlanImageDataUrl } from '../data/sampleProject';
import { projectBounds } from '../utils/geometry';

const MAX_BYTES = 16 * 1024 * 1024; // 16 MB
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

interface UploadStageProps {
  project: FloorPlanProject;
  onLoadProject: (project: FloorPlanProject) => void;
  onRescaleProject: (factor: number) => void;
  onContinueToReview: () => void;
  onContinueTo3D: () => void;
}

async function rotateDataUrl90(dataUrl: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image for rotation.'));
    el.src = dataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalHeight || img.height;
  canvas.height = img.naturalWidth || img.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  return canvas.toDataURL('image/png');
}

export const UploadStage: React.FC<UploadStageProps> = ({
  project,
  onLoadProject,
  onRescaleProject,
  onContinueToReview,
  onContinueTo3D,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [widthInput, setWidthInput] = useState('');

  const previewUrl = project.project.sourceImageDataUrl;
  const bounds = projectBounds(project);
  const currentWidthM = Math.max(0.5, bounds.maxX - bounds.minX);
  const currentDepthM = Math.max(0.5, bounds.maxZ - bounds.minZ);

  const runDetectionOnImage = useCallback(
    async (dataUrl: string, planName: string) => {
      setProcessing(true);
      setError(null);
      setStatusMsg('Preprocessing grayscale contrast & scanning dominant wall lines...');
      try {
        const result = await detectFloorPlanGeometry(
          dataUrl,
          project.settings.wallHeight,
          project.settings.wallThickness,
        );
        const nextProject: FloorPlanProject = {
          project: {
            id: `plan-${Date.now()}`,
            name: planName,
            units: 'meters',
            pixelsPerMeter: result.pixelsPerMeter,
            imageWidth: result.imageWidth,
            imageHeight: result.imageHeight,
            imageOriginOffset: result.originOffset,
            sourceImageDataUrl: dataUrl,
          },
          settings: { ...project.settings },
          lighting: { ...project.lighting },
          rooms: result.rooms,
          walls: result.walls,
          openings: [],
          objects: result.objects,
        };
        onLoadProject(nextProject);
        setStatusMsg(result.summary);
      } catch (err) {
        setError(
          err instanceof Error
            ? `${err.message} You can still draw walls manually in the 2D editor.`
            : 'Image preprocessing failed; use manual geometry tools in the editor.',
        );
      } finally {
        setProcessing(false);
      }
    },
    [onLoadProject, project.lighting, project.settings],
  );

  const handleImageFile = useCallback(
    (file: File) => {
      setError(null);
      setStatusMsg(null);
      if (!ACCEPTED_TYPES.includes(file.type)) {
        setError(
          `Unsupported file type "${file.type || file.name}". Please upload a PNG, JPG, or WebP floor-plan image.`,
        );
        return;
      }
      if (file.size > MAX_BYTES) {
        const mb = (file.size / (1024 * 1024)).toFixed(1);
        setError(`File is ${mb} MB, which exceeds the 16 MB upload limit.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          const cleanName = file.name.replace(/\.[^.]+$/, '') || 'Uploaded Floor Plan';
          void runDetectionOnImage(reader.result, cleanName);
        }
      };
      reader.onerror = () => setError('Could not read the selected file.');
      reader.readAsDataURL(file);
    },
    [runDetectionOnImage],
  );

  const handleLoadSample = useCallback(() => {
    setError(null);
    const sample = createSampleProject();
    sample.project.sourceImageDataUrl = generateSamplePlanImageDataUrl();
    onLoadProject(sample);
    setStatusMsg('Loaded sample Two-Room Modern Apartment with pre-authored walls, openings, and furniture.');
  }, [onLoadProject]);

  const handleRotateImage = useCallback(async () => {
    if (!previewUrl) return;
    setProcessing(true);
    try {
      const rotated = await rotateDataUrl90(previewUrl);
      await runDetectionOnImage(rotated, project.project.name);
    } finally {
      setProcessing(false);
    }
  }, [previewUrl, project.project.name, runDetectionOnImage]);

  const handleJsonImport = useCallback(
    (file: File) => {
      setError(null);
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as FloorPlanProject;
          if (!parsed?.walls || !parsed?.rooms || !parsed?.project) {
            throw new Error('Invalid floor plan JSON structure.');
          }
          onLoadProject(parsed);
          setStatusMsg(`Imported saved project "${parsed.project.name}".`);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to parse project JSON.');
        }
      };
      reader.readAsText(file);
    },
    [onLoadProject],
  );

  return (
    <div className="h-full w-full overflow-y-auto bg-[#F6F5F1] p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 pb-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
              Load or Upload a 2D Floor Plan
            </h1>
            <p className="mt-1 text-sm text-zinc-600">
              Start with the built-in two-room apartment or upload a PNG, JPG, or WebP floor plan (up to 16 MB).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-2 rounded-md border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 shadow-xs transition hover:bg-stone-50"
            >
              <Sparkles className="h-4 w-4 text-blue-600" />
              Load Sample Apartment
            </button>
            {typeof window !== 'undefined' && localStorage.getItem('plancraft3d_autosave_v1') && (
              <button
                type="button"
                onClick={() => {
                  try {
                    const raw = localStorage.getItem('plancraft3d_autosave_v1');
                    if (!raw) return;
                    const parsed = JSON.parse(raw) as FloorPlanProject;
                    if (parsed?.walls && parsed?.rooms) {
                      onLoadProject(parsed);
                      setStatusMsg(`Restored saved project "${parsed.project.name}".`);
                    }
                  } catch {
                    setError('Could not restore saved project from browser storage.');
                  }
                }}
                className="inline-flex items-center gap-2 rounded-md border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 shadow-xs transition hover:bg-stone-50"
              >
                Restore Browser Save
              </button>
            )}
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-md border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 shadow-xs transition hover:bg-stone-50"
            >
              <FolderOpen className="h-4 w-4 text-zinc-500" />
              Import JSON
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleJsonImport(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>{error}</div>
          </div>
        )}

        {statusMsg && !error && (
          <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>{statusMsg}</div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Dropzone */}
          <div className="lg:col-span-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleImageFile(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className={`flex h-72 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center transition ${
                dragActive
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-stone-300 bg-white hover:border-stone-400 hover:bg-stone-50/60'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-stone-100 text-zinc-700">
                <FileUp className="h-6 w-6" />
              </div>
              <p className="mt-4 text-sm font-medium text-zinc-900">
                Drop floor-plan image here, or click to browse
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                PNG, JPG, or WebP · Max 16 MB · Processed locally in browser
              </p>
              {processing && (
                <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                  <ScanLine className="h-3.5 w-3.5 animate-pulse" />
                  Detecting wall lines...
                </p>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImageFile(file);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="mt-4 rounded-lg border border-stone-200 bg-white p-4 text-xs leading-relaxed text-zinc-600">
              <div className="font-medium text-zinc-800">How automatic detection works</div>
              <p className="mt-1">
                Uploaded plans are converted to grayscale, thresholded for dark wall strokes, and scanned for dominant
                horizontal and vertical segments. Treat detected walls as a starting draft — you can add, move, resize,
                and calibrate every wall and opening in the 2D editor.
              </p>
            </div>
          </div>

          {/* Active Plan Preview */}
          <div className="lg:col-span-7">
            <div className="flex h-full flex-col rounded-lg border border-stone-200 bg-white">
              <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
                <div>
                  <div className="text-sm font-medium text-zinc-900">{project.project.name}</div>
                  <div className="text-xs text-zinc-500 tabular-nums">
                    {project.rooms.length} rooms · {project.walls.length} walls · {project.openings.length} openings ·{' '}
                    {project.objects.length} objects
                  </div>
                </div>
                {previewUrl && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={processing}
                      onClick={handleRotateImage}
                      className="inline-flex items-center gap-1.5 rounded border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50 disabled:opacity-50"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                      Rotate 90°
                    </button>
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => runDetectionOnImage(previewUrl, project.project.name)}
                      className="inline-flex items-center gap-1.5 rounded border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50 disabled:opacity-50"
                    >
                      <ScanLine className="h-3.5 w-3.5" />
                      Re-detect
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-1 items-center justify-center bg-stone-50/70 p-4">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Active floor plan preview"
                    className="max-h-72 rounded border border-stone-200 bg-white object-contain shadow-xs"
                  />
                ) : (
                  <div className="py-12 text-center text-sm text-zinc-500">
                    No source raster attached. Current structured geometry has {project.walls.length} walls ready to edit.
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                  <span className="font-mono tabular-nums">
                    Footprint: {currentWidthM.toFixed(1)} m × {currentDepthM.toFixed(1)} m
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={2}
                      max={100}
                      step={0.5}
                      placeholder={currentWidthM.toFixed(1)}
                      value={widthInput}
                      onChange={(e) => setWidthInput(e.target.value)}
                      className="w-16 rounded border border-stone-300 bg-white px-1.5 py-1 text-xs tabular-nums"
                      aria-label="Target plan width in meters"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const targetW = Number(widthInput);
                        if (targetW >= 2 && currentWidthM > 0.2) {
                          onRescaleProject(targetW / currentWidthM);
                          setWidthInput('');
                          setStatusMsg(`Rescaled plan footprint width to ${targetW.toFixed(1)} m.`);
                        }
                      }}
                      className="rounded border border-stone-300 bg-stone-50 px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-stone-100"
                    >
                      Set Width (m)
                    </button>
                    <button
                      type="button"
                      onClick={() => onRescaleProject(1.5)}
                      className="rounded border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-stone-50"
                      title="Expand plan scale by 1.5x"
                    >
                      1.5×
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onContinueToReview}
                    className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 hover:bg-stone-50"
                  >
                    Review & Edit 2D Geometry
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onContinueTo3D}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-700"
                  >
                    Generate 3D Scene
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
