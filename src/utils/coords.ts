// ============================================================
// Anilyze — Normalized Video Coordinate Utilities (SRD 5.4)
// Guarantees strokes & arcs stay locked across zoom/pan/flip
// ============================================================

export interface NormalizedPoint {
  x: number; // 0..1 in video natural space
  y: number; // 0..1 in video natural space
}

/**
 * Converts a pointer event's client coordinates into normalized [0..1]
 * video coordinates, accurately inverting Flip Horizontal / Flip Vertical
 * transforms so strokes always land directly under the cursor.
 */
export function clientToNormalized(
  clientX: number,
  clientY: number,
  stageRect: DOMRect,
  flipH: boolean,
  flipV: boolean
): NormalizedPoint {
  const w = Math.max(1, stageRect.width);
  const h = Math.max(1, stageRect.height);

  let u = (clientX - stageRect.left) / w;
  let v = (clientY - stageRect.top) / h;

  if (flipH) u = 1 - u;
  if (flipV) v = 1 - v;

  return { x: u, y: v };
}

/**
 * Clamps a normalized coordinate to [0..1].
 */
export function clampNormalized(pt: NormalizedPoint): NormalizedPoint {
  return {
    x: Math.max(0, Math.min(1, pt.x)),
    y: Math.max(0, Math.min(1, pt.y)),
  };
}
