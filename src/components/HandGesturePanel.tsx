import React, { useEffect, useRef, useState } from 'react';
import { Hand, Loader2, RefreshCw, VideoOff, X } from 'lucide-react';
import type { HandLandmarker as HandLandmarkerType, NormalizedLandmark } from '@mediapipe/tasks-vision';
import {
  classifyHandGesture,
  HAND_SKELETON_CONNECTIONS,
  HandGestureMode,
} from '../utils/handGestures';
import { withBaseUrl } from '../utils/assetUrl';

export interface GestureDelta {
  mode: Exclude<HandGestureMode, 'idle'>;
  dx: number;
  dy: number;
  dz: number;
}

export type CameraPermissionStatus = 'prompt' | 'granted' | 'denied' | 'unavailable';

interface HandGesturePanelProps {
  active: boolean;
  /** Delays getUserMedia prompt until the user reads/dismisses the welcome notice */
  deferCamera?: boolean;
  onClose: () => void;
  onGestureDelta: (delta: GestureDelta) => void;
  onPermissionStatusChange?: (status: CameraPermissionStatus) => void;
}

const LOCAL_WASM_PATH = withBaseUrl('/mediapipe/wasm');
const CDN_WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/wasm';
const LOCAL_MODEL_PATH = withBaseUrl('/mediapipe/hand_landmarker.task');
const CDN_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const MODE_LABELS: Record<HandGestureMode, { label: string; color: string }> = {
  orbit: { label: 'Pinch · Orbit', color: 'bg-amber-500 text-zinc-950' },
  pan: { label: 'Palm · Pan', color: 'bg-sky-500 text-zinc-950' },
  zoom: { label: 'V-Sign · Zoom', color: 'bg-emerald-500 text-zinc-950' },
  idle: { label: 'Hand Ready', color: 'bg-zinc-700 text-zinc-100' },
};

async function createHandLandmarkerInstance(): Promise<HandLandmarkerType> {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');

  let vision;
  try {
    vision = await FilesetResolver.forVisionTasks(LOCAL_WASM_PATH);
  } catch {
    vision = await FilesetResolver.forVisionTasks(CDN_WASM_PATH);
  }

  const attempts: { modelAssetPath: string; delegate: 'GPU' | 'CPU' }[] = [
    { modelAssetPath: LOCAL_MODEL_PATH, delegate: 'GPU' },
    { modelAssetPath: LOCAL_MODEL_PATH, delegate: 'CPU' },
    { modelAssetPath: CDN_MODEL_PATH, delegate: 'GPU' },
    { modelAssetPath: CDN_MODEL_PATH, delegate: 'CPU' },
  ];

  let lastErr: unknown;
  for (const cfg of attempts) {
    try {
      return await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: cfg.modelAssetPath,
          delegate: cfg.delegate,
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.55,
      });
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Could not initialize MediaPipe HandLandmarker.');
}

function drawLandmarks(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  hands: NormalizedLandmark[][],
  mode: HandGestureMode,
) {
  ctx.clearRect(0, 0, w, h);
  if (!hands || hands.length === 0) return;

  const strokeColor =
    mode === 'orbit'
      ? '#f59e0b'
      : mode === 'pan'
        ? '#38bdf8'
        : mode === 'zoom'
          ? '#10b981'
          : '#a1a1aa';

  for (const lm of hands) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    for (const [a, b] of HAND_SKELETON_CONNECTIONS) {
      const pa = lm[a];
      const pb = lm[b];
      if (!pa || !pb) continue;
      ctx.beginPath();
      // Mirrored X so skeleton aligns with mirrored webcam preview
      ctx.moveTo((1 - pa.x) * w, pa.y * h);
      ctx.lineTo((1 - pb.x) * w, pb.y * h);
      ctx.stroke();
    }

    for (let i = 0; i < lm.length; i++) {
      const pt = lm[i];
      const isPinchTip = i === 4 || i === 8;
      ctx.fillStyle = isPinchTip && mode === 'orbit' ? '#fef08a' : '#ffffff';
      ctx.beginPath();
      ctx.arc((1 - pt.x) * w, pt.y * h, isPinchTip ? 4 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export const HandGesturePanel: React.FC<HandGesturePanelProps> = ({
  active,
  deferCamera = false,
  onClose,
  onGestureDelta,
  onPermissionStatusChange,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onGestureDeltaRef = useRef(onGestureDelta);
  onGestureDeltaRef.current = onGestureDelta;
  const onPermRef = useRef(onPermissionStatusChange);
  onPermRef.current = onPermissionStatusChange;

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorKind, setErrorKind] = useState<'denied' | 'missing' | 'other'>('other');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gestureMode, setGestureMode] = useState<HandGestureMode>('idle');
  const [handVisible, setHandVisible] = useState(false);
  const [retrySeq, setRetrySeq] = useState(0);

  useEffect(() => {
    if (!active || deferCamera) return;

    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let landmarker: HandLandmarkerType | null = null;

    let prevMode: HandGestureMode = 'idle';
    let candidateMode: HandGestureMode = 'idle';
    let candidateFrames = 0;
    let prevX = 0;
    let prevY = 0;
    let prevSpread: number | undefined;
    let smoothDx = 0;
    let smoothDy = 0;
    let smoothDz = 0;
    let lastVideoTime = -1;

    const start = async () => {
      setStatus('loading');
      setErrorMsg(null);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setErrorKind('missing');
          onPermRef.current?.('unavailable');
          throw new Error('Webcam API (getUserMedia) is unavailable in this browser context.');
        }

        const [lm, mediaStream] = await Promise.all([
          createHandLandmarkerInstance(),
          navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 480 }, height: { ideal: 360 }, facingMode: 'user' },
            audio: false,
          }),
        ]);

        if (cancelled) {
          mediaStream.getTracks().forEach((t) => t.stop());
          lm.close();
          return;
        }

        onPermRef.current?.('granted');

        landmarker = lm;
        stream = mediaStream;

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = mediaStream;
        await video.play();
        if (cancelled) return;

        setStatus('ready');

        const tick = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && landmarker && v.readyState >= 2) {
            if (v.currentTime !== lastVideoTime) {
              lastVideoTime = v.currentTime;
              const result = landmarker.detectForVideo(v, performance.now());
              const hands = result.landmarks ?? [];
              const classified = classifyHandGesture(hands, prevMode);

              if (!classified) {
                const ctx = c.getContext('2d');
                if (ctx) drawLandmarks(ctx, c.width, c.height, hands, 'idle');
                setHandVisible(false);
                setGestureMode('idle');
                prevMode = 'idle';
                candidateMode = 'idle';
                candidateFrames = 0;
                prevSpread = undefined;
                smoothDx = 0;
                smoothDy = 0;
                smoothDz = 0;
              } else {
                // 2-frame debounce so single-frame landmark glitches don't drop V-sign or snap camera
                let stableMode = prevMode;
                if (classified.mode !== prevMode) {
                  if (classified.mode === candidateMode) {
                    candidateFrames++;
                  } else {
                    candidateMode = classified.mode;
                    candidateFrames = 1;
                  }
                  if (candidateFrames >= 2) {
                    stableMode = classified.mode;
                    candidateFrames = 0;
                  }
                } else {
                  candidateMode = prevMode;
                  candidateFrames = 0;
                }

                const ctx = c.getContext('2d');
                if (ctx) {
                  drawLandmarks(ctx, c.width, c.height, hands, stableMode);
                }

                setHandVisible(true);
                setGestureMode(stableMode);

                if (stableMode !== 'idle' && prevMode === stableMode) {
                  const clampDelta = (val: number, maxAbs = 0.055) =>
                    Math.max(-maxAbs, Math.min(maxAbs, val));
                  const rawDx = clampDelta(classified.x - prevX);
                  const rawDy = clampDelta(classified.y - prevY);
                  let rawDz = 0;
                  if (stableMode === 'zoom') {
                    if (classified.spread !== undefined && prevSpread !== undefined) {
                      rawDz = clampDelta(-(classified.spread - prevSpread) * 2.0, 0.045);
                    } else {
                      // V-Sign: move hand UP (dy < 0) -> zoom in, DOWN (dy > 0) -> zoom out
                      rawDz = clampDelta(rawDy, 0.04);
                    }
                  }

                  // EMA smoothing + deadzone to filter webcam jitter
                  const alpha = stableMode === 'zoom' ? 0.28 : 0.36;
                  smoothDx = smoothDx * (1 - alpha) + rawDx * alpha;
                  smoothDy = smoothDy * (1 - alpha) + rawDy * alpha;
                  smoothDz = smoothDz * (1 - alpha) + rawDz * alpha;

                  const deadzone = 0.0022;
                  const zoomDeadzone = 0.0035;
                  const dx = Math.abs(smoothDx) > deadzone ? smoothDx : 0;
                  const dy = Math.abs(smoothDy) > deadzone ? smoothDy : 0;
                  const dz = Math.abs(smoothDz) > zoomDeadzone ? smoothDz : 0;

                  if (dx !== 0 || dy !== 0 || dz !== 0) {
                    onGestureDeltaRef.current({
                      mode: stableMode,
                      dx,
                      dy,
                      dz,
                    });
                  }
                } else {
                  smoothDx = 0;
                  smoothDy = 0;
                  smoothDz = 0;
                }

                prevMode = stableMode;
                prevX = classified.x;
                prevY = classified.y;
                prevSpread = classified.spread;
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        const msg = err instanceof Error ? err.message : '';
        const isDenied =
          name === 'NotAllowedError' ||
          name === 'PermissionDeniedError' ||
          /denied|permission/i.test(msg);
        const isMissing =
          name === 'NotFoundError' ||
          name === 'DevicesNotFoundError' ||
          /unavailable/i.test(msg);

        if (isDenied) {
          setErrorKind('denied');
          onPermRef.current?.('denied');
          setErrorMsg(
            'Camera permission declined. Mouse & trackpad navigation remain active.',
          );
        } else if (isMissing) {
          setErrorKind('missing');
          onPermRef.current?.('unavailable');
          setErrorMsg(
            'No webcam detected. Mouse & trackpad navigation remain active.',
          );
        } else {
          setErrorKind('other');
          setErrorMsg(msg || 'Could not start webcam or MediaPipe hand tracking.');
        }
        setStatus('error');
      }
    };

    void start();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (landmarker) {
        try {
          landmarker.close();
        } catch {
          // ignore close errors during teardown
        }
      }
    };
  }, [active, deferCamera, retrySeq]);

  if (!active || deferCamera) return null;

  const badge = handVisible
    ? MODE_LABELS[gestureMode]
    : { label: 'No Hand Detected', color: 'bg-zinc-800 text-zinc-300' };

  return (
    <div className="pointer-events-auto absolute bottom-3 right-3 z-20 w-60 overflow-hidden rounded-xl border border-stone-300/90 bg-zinc-950/95 text-zinc-100 shadow-lg backdrop-blur-xs">
      <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-medium">
          <Hand className="h-3.5 w-3.5 text-amber-400" />
          <span>MediaPipe Hand Control</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          title="Turn off hand gestures"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="relative h-40 w-full bg-zinc-900">
        <video
          ref={videoRef}
          muted
          playsInline
          className="h-full w-full -scale-x-100 object-cover opacity-85"
        />
        <canvas
          ref={canvasRef}
          width={240}
          height={160}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {status === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950/80 px-3 text-center text-[11px] text-zinc-300">
            <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
            <span>Starting webcam & MediaPipe HandLandmarker...</span>
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950/95 px-3 text-center">
            <VideoOff className="h-4 w-4 text-amber-400" />
            <p className="text-[11px] leading-snug text-zinc-200">
              {errorMsg ?? 'Camera unavailable.'}
            </p>
            {errorKind === 'denied' && (
              <p className="text-[10px] leading-snug text-zinc-400">
                Allow Camera access in your browser address bar to re-enable gestures.
              </p>
            )}
            <div className="mt-0.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRetrySeq((n) => n + 1)}
                className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-[10px] font-medium text-zinc-100 hover:bg-zinc-700"
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded bg-blue-600 px-2 py-1 text-[10px] font-medium text-white hover:bg-blue-500"
              >
                Mouse Only
              </button>
            </div>
          </div>
        )}

        {status === 'ready' && (
          <div
            className={`absolute top-2 left-2 rounded-full px-2 py-0.5 text-[10px] font-semibold shadow-xs ${badge.color}`}
          >
            {badge.label}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1 border-t border-zinc-800 bg-zinc-900/90 px-2 py-1.5 text-center text-[10px] text-zinc-300">
        <div>
          <div className="font-semibold text-amber-400">Pinch</div>
          <div>Orbit</div>
        </div>
        <div>
          <div className="font-semibold text-sky-400">Palm</div>
          <div>Pan</div>
        </div>
        <div>
          <div className="font-semibold text-emerald-400">V-Sign</div>
          <div>Zoom</div>
        </div>
      </div>
    </div>
  );
};
