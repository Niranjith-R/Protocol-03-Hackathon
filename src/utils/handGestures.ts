import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

export type HandGestureMode = 'orbit' | 'pan' | 'zoom' | 'idle';

export interface GestureFrameResult {
  mode: HandGestureMode;
  /** Normalized anchor X in [0..1] (webcam mirrored so +x is user right) */
  x: number;
  /** Normalized anchor Y in [0..1] (top=0, bottom=1) */
  y: number;
  /** Two-hand spread distance when two-hand zoom is active */
  spread?: number;
  pinchRatio: number;
}

export const HAND_SKELETON_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Finger extension ratio relative to wrist->MCP distance (much more stable
 * across hand tilt and relaxed curls than wrist->PIP alone).
 * Extended fingers typically score ~1.75-2.0; curled fingers score ~0.75-1.25.
 */
function fingerExtensionRatio(lm: NormalizedLandmark[], tip: number, mcp: number): number {
  const mcpDist = Math.max(0.025, dist2D(lm[0], lm[mcp]));
  return dist2D(lm[0], lm[tip]) / mcpDist;
}

/**
 * Classifies single-hand (or two-hand pinch) MediaPipe landmarks into camera gestures:
 * - Pinch (Thumb + Index): Orbit
 * - Open Palm (4 fingers extended): Pan
 * - Peace / V-Sign (Index + Middle extended, Ring + Pinky curled) or Two-Hand Pinch: Zoom
 * - Closed Fist / other: Idle (clutch to reposition hand)
 */
export function classifyHandGesture(
  hands: NormalizedLandmark[][],
  prevMode: HandGestureMode = 'idle',
): GestureFrameResult | null {
  if (!hands || hands.length === 0 || hands[0].length < 21) return null;

  // Optional two-hand pinch zoom
  if (hands.length >= 2 && hands[1].length >= 21) {
    const h0 = hands[0];
    const h1 = hands[1];
    const s0 = Math.max(0.04, dist2D(h0[0], h0[9]));
    const s1 = Math.max(0.04, dist2D(h1[0], h1[9]));
    const p0 = dist2D(h0[4], h0[8]) / s0;
    const p1 = dist2D(h1[4], h1[8]) / s1;
    if (p0 < 0.45 && p1 < 0.45) {
      const c0x = 1 - (h0[4].x + h0[8].x) * 0.5;
      const c0y = (h0[4].y + h0[8].y) * 0.5;
      const c1x = 1 - (h1[4].x + h1[8].x) * 0.5;
      const c1y = (h1[4].y + h1[8].y) * 0.5;
      return {
        mode: 'zoom',
        x: (c0x + c1x) * 0.5,
        y: (c0y + c1y) * 0.5,
        spread: Math.hypot(c1x - c0x, c1y - c0y),
        pinchRatio: (p0 + p1) * 0.5,
      };
    }
  }

  const lm = hands[0];
  const handScale = Math.max(0.04, dist2D(lm[0], lm[9]));
  const pinchRatio = dist2D(lm[4], lm[8]) / handScale;

  const idxRatio = fingerExtensionRatio(lm, 8, 5);
  const midRatio = fingerExtensionRatio(lm, 12, 9);
  const ringRatio = fingerExtensionRatio(lm, 16, 13);
  const pinkyRatio = fingerExtensionRatio(lm, 20, 17);

  // Hysteresis thresholds keep active gestures locked smoothly across minor tilt/jitter
  const extThresh = prevMode === 'zoom' || prevMode === 'pan' ? 1.4 : 1.5;
  const curlThresh = prevMode === 'zoom' ? 1.42 : 1.32;
  const pinchThresh = prevMode === 'orbit' ? 0.44 : 0.36;

  const indexExt = idxRatio > extThresh;
  const middleExt = midRatio > extThresh;
  const ringExt = ringRatio > extThresh;
  const pinkyExt = pinkyRatio > extThresh;

  const ringCurled = ringRatio < curlThresh;
  const pinkyCurled = pinkyRatio < curlThresh;

  // 1. Pinch -> Orbit
  if (pinchRatio < pinchThresh) {
    return {
      mode: 'orbit',
      x: 1 - (lm[4].x + lm[8].x) * 0.5,
      y: (lm[4].y + lm[8].y) * 0.5,
      pinchRatio,
    };
  }

  // 2. Peace / V-Sign -> Zoom (uses stable palm center lm[9] so finger wobble doesn't jitter zoom)
  if (indexExt && middleExt && ringCurled && pinkyCurled && pinchRatio > 0.45) {
    return {
      mode: 'zoom',
      x: 1 - lm[9].x,
      y: lm[9].y,
      pinchRatio,
    };
  }

  // 3. Open Palm -> Pan
  if (indexExt && middleExt && ringExt && pinkyExt && pinchRatio > 0.48) {
    return {
      mode: 'pan',
      x: 1 - lm[9].x,
      y: lm[9].y,
      pinchRatio,
    };
  }

  return {
    mode: 'idle',
    x: 1 - lm[9].x,
    y: lm[9].y,
    pinchRatio,
  };
}
