import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Box,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileUp,
  Hand,
  Move,
  PencilRuler,
  Sliders,
  X,
} from 'lucide-react';
import { CameraPermissionStatus } from './HandGesturePanel';

import { WorkflowStage } from '../types/floorplan';

interface TourStep {
  id: string;
  title: string;
  stage?: WorkflowStage;
  icon: React.ReactNode;
  summary: string;
  features: { label: string; detail: string }[];
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'overview',
    title: 'Welcome to PlanCraft 3D',
    stage: 'view3d',
    icon: <Compass className="h-4 w-4 text-blue-600" />,
    summary:
      'Turn 2D floor plans into editable 3D architectural scenes with local CC0 furniture, PBR materials, stylized shaders, and webcam hand gestures.',
    features: [
      {
        label: 'Project Bar & History',
        detail: 'Rename your project inline and use Undo / Redo (up to 40 steps) across 2D and 3D edits.',
      },
      {
        label: 'Save & Export JSON',
        detail: 'Save progress locally to browser storage or export/re-import a renderer-independent JSON file.',
      },
      {
        label: 'Offline Asset Library',
        detail: 'All 192 models, PBR materials, and HDRIs run locally with full attribution in the Assets modal.',
      },
    ],
  },
  {
    id: 'upload',
    title: 'Stage 1 — Upload & Footprint Scaling',
    stage: 'upload',
    icon: <FileUp className="h-4 w-4 text-blue-600" />,
    summary:
      'Load the built-in Two-Room Modern Apartment sample or upload your own PNG, JPG, or WebP floor plan (up to 16 MB).',
    features: [
      {
        label: 'Automatic Wall Detection',
        detail: 'Preprocesses grayscale contrast to extract orthogonal walls, room zones, and starter finishes.',
      },
      {
        label: 'Rotate & Re-detect',
        detail: 'Rotate uploaded plans 90° and re-run detection before moving to the 2D editor.',
      },
      {
        label: 'Footprint Scaling',
        detail: 'Adjust overall scale quickly with Set Width (m) or the 1.5× expansion button.',
      },
    ],
  },
  {
    id: 'editor2d',
    title: 'Stage 2 — 2D Review & Geometry Editor',
    stage: 'edit',
    icon: <PencilRuler className="h-4 w-4 text-blue-600" />,
    summary:
      'Inspect and refine detected geometry over the blueprint image with grid & endpoint snapping.',
    features: [
      {
        label: 'Drafting Tools',
        detail: 'Select / Move wall endpoints, Draw Wall, Place Door, Place Window, and Add Room polygons.',
      },
      {
        label: 'Blueprint Overlay',
        detail: 'Toggle Plan Image visibility and adjust opacity to trace walls and openings accurately.',
      },
      {
        label: 'Furniture Actions',
        detail: 'Use Remove all furniture or Place furnitures directly from the 2D toolbar with full Undo support.',
      },
    ],
  },
  {
    id: 'viewport3d',
    title: 'Stage 3 — 3D Viewport, Camera & Walkthrough',
    stage: 'view3d',
    icon: <Box className="h-4 w-4 text-blue-600" />,
    summary:
      'Explore the generated 3D interior with real wall openings, architectural trim, and interactive camera presets.',
    features: [
      {
        label: 'Camera Presets & Lens',
        detail: 'Switch between Isometric, Top, Front, and Reset views, or tune focal length with the Lens slider (12mm–35mm).',
      },
      {
        label: 'Quick Viewport Toggles',
        detail: 'Toggle Ceiling, HDRI Sky backdrop, Surface Shader, and Rendering Mode directly from the top bar.',
      },
      {
        label: 'First-Person Walkthrough',
        detail: 'Click Enter First-Person Walkthrough to navigate at eye level using WASD / Arrows + mouse look (Q/E to turn).',
      },
    ],
  },
  {
    id: 'gizmos',
    title: '3D Transform Gizmos (Move / Rotate / Scale)',
    stage: 'view3d',
    icon: <Move className="h-4 w-4 text-blue-600" />,
    summary:
      'Click any 3D furniture or lighting object to manipulate it directly in space with interactive gizmo handles.',
    features: [
      {
        label: 'Move (W) · Rotate (E) · Scale (R)',
        detail: 'Switch gizmo modes via the bottom-left bar or keyboard shortcuts; each drag creates one Undo step.',
      },
      {
        label: 'World / Local (X) & Snap',
        detail: 'Toggle World vs. Local axes and enable Snap (0.1 m move, 15° rotate, 0.05× scale).',
      },
      {
        label: 'Floor Drop & Hide (Q)',
        detail: 'Snap lifted objects back to floor level (Y = 0) with Floor, or toggle gizmo visibility with Q.',
      },
    ],
  },
  {
    id: 'gestures',
    title: 'MediaPipe Webcam Hand Gestures',
    stage: 'view3d',
    icon: <Hand className="h-4 w-4 text-amber-500" />,
    summary:
      'Hand Gestures are enabled by default in 3D View using local MediaPipe HandLandmarker (toggleable via the Hand Gestures button).',
    features: [
      {
        label: 'Pinch (Thumb + Index) → Orbit',
        detail: 'Pinch thumb and index finger together and move your hand to orbit around the room.',
      },
      {
        label: 'Open Palm → Pan',
        detail: 'Hold all four fingers open and move your palm to pan across the floor plan.',
      },
      {
        label: 'V-Sign (Up/Down) or 2-Hand Pinch → Zoom',
        detail: 'Raise/lower a Peace/V-Sign (or spread two pinched hands) to zoom; close a fist to pause and reposition.',
      },
    ],
  },
  {
    id: 'inspector',
    title: 'Right Inspector — Props, Assets, Lighting & HDR & Look',
    stage: 'view3d',
    icon: <Sliders className="h-4 w-4 text-blue-600" />,
    summary:
      'Customize every element, finish, light source, HDR environment, and shader from the four right-sidebar tabs.',
    features: [
      {
        label: 'Props & Assets Tabs',
        detail: 'Edit wall/room dimensions & finishes, swap models in place, apply Wall Finish Palettes, or calibrate scale.',
      },
      {
        label: 'Lighting Tab',
        detail: '6 Lighting Mood presets, Sun Azimuth/Elevation rig, Color Temperature, Fill/Bounce/Rim, Lamp Glow & Tint, Tone Mapping, Exposure, and Spatial Clearance Check.',
      },
      {
        label: 'HDR & Look Tab',
        detail: 'Switch between 6 Rendering Modes (Shaded, Clay+Wire, Wire, Normals, X-Ray, Depth), 6 GLSL Shaders, and 18 HDRs (6 Stylized Procedural + 12 Studio .hdr).',
      },
    ],
  },
];

interface FeatureTourModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateStage: (stage: WorkflowStage) => void;
  handGesturesEnabled: boolean;
  onSetHandGesturesEnabled: (enabled: boolean) => void;
  cameraPermissionStatus: CameraPermissionStatus;
}

export const FeatureTourModal: React.FC<FeatureTourModalProps> = ({
  open,
  onClose,
  onNavigateStage,
  handGesturesEnabled,
  onSetHandGesturesEnabled,
  cameraPermissionStatus,
}) => {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
    if (TOUR_STEPS[0].stage) {
      onNavigateStage(TOUR_STEPS[0].stage);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setStepIdx((prev) => {
          const next = Math.min(TOUR_STEPS.length - 1, prev + 1);
          const st = TOUR_STEPS[next].stage;
          if (st) onNavigateStage(st);
          return next;
        });
      } else if (e.key === 'ArrowLeft') {
        setStepIdx((prev) => {
          const next = Math.max(0, prev - 1);
          const st = TOUR_STEPS[next].stage;
          if (st) onNavigateStage(st);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, onNavigateStage]);

  if (!open) return null;

  const step = TOUR_STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  const goToStep = (idx: number) => {
    const clamped = Math.max(0, Math.min(TOUR_STEPS.length - 1, idx));
    setStepIdx(clamped);
    const targetStage = TOUR_STEPS[clamped].stage;
    if (targetStage) onNavigateStage(targetStage);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="PlanCraft 3D Feature Tour"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50/80 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white">
              {step.icon}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                  <BookOpen className="h-3 w-3" />
                  Tour {stepIdx + 1} / {TOUR_STEPS.length}
                </span>
              </div>
              <h2 className="text-sm font-semibold text-zinc-900">{step.title}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-red-50 hover:border-red-200 hover:text-red-700"
            >
              <X className="h-3.5 w-3.5" />
              End Tour
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-4 px-5 py-4">
          <p className="text-xs leading-relaxed text-zinc-600">{step.summary}</p>

          {step.id === 'overview' && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-[11px] text-amber-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                  <Hand className="h-3.5 w-3.5 text-amber-600" />
                  <span>Camera Permission Notice (Hand Gestures)</span>
                </div>
                <span className="rounded bg-white/80 px-2 py-0.5 text-[10px] font-medium text-amber-900">
                  {cameraPermissionStatus === 'denied'
                    ? 'Camera Denied · Mouse Mode'
                    : cameraPermissionStatus === 'unavailable'
                      ? 'No Webcam · Mouse Mode'
                      : handGesturesEnabled
                        ? 'Gestures Enabled'
                        : 'Mouse / Trackpad Only'}
                </span>
              </div>
              <p className="mt-1 leading-relaxed text-amber-900/90">
                When you finish or end this tour, your browser will ask for <strong>Camera access</strong> solely
                for local, on-device MediaPipe hand gestures (<strong>Pinch</strong> = Orbit,{' '}
                <strong>Palm</strong> = Pan, <strong>V-Sign</strong> = Zoom). No video is recorded or uploaded.
                If you decline permission or prefer not to use a webcam, full mouse &amp; trackpad controls still
                work normally.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSetHandGesturesEnabled(true)}
                  className={`rounded px-2.5 py-1 text-[11px] font-medium transition ${
                    handGesturesEnabled
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  Enable Hand Gestures
                </button>
                <button
                  type="button"
                  onClick={() => onSetHandGesturesEnabled(false)}
                  className={`rounded px-2.5 py-1 text-[11px] font-medium transition ${
                    !handGesturesEnabled
                      ? 'bg-zinc-900 text-white shadow-2xs'
                      : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  Use Mouse / Trackpad Only
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {step.features.map((feat) => (
              <div
                key={feat.label}
                className="rounded-lg border border-stone-200 bg-stone-50/70 px-3.5 py-2.5"
              >
                <div className="text-xs font-semibold text-zinc-900">{feat.label}</div>
                <div className="mt-0.5 text-[11px] leading-relaxed text-zinc-600">
                  {feat.detail}
                </div>
              </div>
            ))}
          </div>

          {/* Step Dots */}
          <div className="flex items-center justify-center gap-1.5 pt-1">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => goToStep(idx)}
                title={s.title}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIdx
                    ? 'w-6 bg-blue-600'
                    : 'w-2 bg-stone-300 hover:bg-stone-400'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-stone-200 bg-stone-50/60 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-stone-200/70 hover:text-zinc-900"
          >
            End Tour
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => goToStep(stepIdx - 1)}
              className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Back
            </button>
            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700"
              >
                Finish Tour
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToStep(stepIdx + 1)}
                className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-zinc-800"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
