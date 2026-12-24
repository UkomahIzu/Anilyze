// ============================================================
// Anilyze — Frame-Accurate Playback & Scrubbing Math (SRD 5.2)
// ============================================================

export function getEffectiveFps(
  fpsOverride: number | null | undefined,
  detectedFps: number | undefined
): number {
  const candidate = fpsOverride ?? detectedFps ?? 24;
  return Number.isFinite(candidate) && candidate > 0 ? candidate : 24;
}

export function getTotalFrames(durationSec: number, fps: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0 || fps <= 0) return 1;
  return Math.max(1, Math.round(durationSec * fps));
}

export function timeToFrame(timeSec: number, fps: number): number {
  if (!Number.isFinite(timeSec) || timeSec <= 0 || fps <= 0) return 0;
  return Math.max(0, Math.round(timeSec * fps));
}

/**
 * Converts a 0-based frame index to a safe video timestamp.
 * Adds a tiny +0.001 frame nudge so floating-point precision never
 * lands on frame n-1 during backward seeks.
 */
export function frameToTime(
  frame: number,
  fps: number,
  durationSec: number
): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0 || fps <= 0) return 0;
  const clampedFrame = Math.max(0, frame);
  const raw = (clampedFrame + 0.001) / fps;
  return Math.max(0, Math.min(durationSec, raw));
}

export function clampFrame(frame: number, totalFrames: number): number {
  return Math.max(0, Math.min(Math.max(0, totalFrames - 1), Math.round(frame)));
}

export function getLoopFrameBounds(
  loopInFrame: number | null,
  loopOutFrame: number | null,
  totalFrames: number
): { startFrame: number; endFrame: number; hasCustomLoop: boolean } {
  const maxFrame = Math.max(0, totalFrames - 1);
  const startFrame =
    loopInFrame !== null ? clampFrame(loopInFrame, totalFrames) : 0;
  const endFrame =
    loopOutFrame !== null ? clampFrame(loopOutFrame, totalFrames) : maxFrame;

  if (endFrame > startFrame) {
    return {
      startFrame,
      endFrame,
      hasCustomLoop: loopInFrame !== null || loopOutFrame !== null,
    };
  }
  return { startFrame: 0, endFrame: maxFrame, hasCustomLoop: false };
}

export function stepFrameWithLoop(
  currentFrame: number,
  delta: number,
  totalFrames: number,
  loopInFrame: number | null,
  loopOutFrame: number | null,
  wrap = true
): number {
  const { startFrame, endFrame } = getLoopFrameBounds(
    loopInFrame,
    loopOutFrame,
    totalFrames
  );
  const span = Math.max(1, endFrame - startFrame + 1);
  let next = currentFrame + delta;

  if (wrap) {
    if (next > endFrame) {
      next = startFrame + ((next - startFrame) % span);
    } else if (next < startFrame) {
      next = endFrame - ((startFrame - 1 - next) % span);
    }
    return clampFrame(next, totalFrames);
  }

  return Math.max(startFrame, Math.min(endFrame, next));
}
