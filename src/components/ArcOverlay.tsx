import React, { useEffect, useState } from 'react';
import type { ArcCurve, ArcPoint, StudyClipData } from '@/types/models';
import { clientToNormalized } from '@/utils/coords';
import { generateId } from '@/utils/format';

interface ArcOverlayProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  videoWidth: number;
  videoHeight: number;
  currentFrame: number;
  arcs: ArcCurve[];
  onionSkin: StudyClipData['onionSkin'];
  active: boolean; // true when studyTool === 'arc'
  color: string;
  strokeWidth: number;
  persistent: boolean;
  flipH: boolean;
  flipV: boolean;
  spacePanning: boolean;
  selectedArcId: string | null;
  onSelectArc: (arcId: string | null) => void;
  onAddArc: (arc: ArcCurve) => void;
  onUpdateArc: (
    arcId: string,
    updater: (arc: ArcCurve) => ArcCurve,
    recordUndo?: boolean
  ) => void;
  onPushUndoSnapshot: () => void;
  onDeleteArc: (arcId: string) => void;
}

/**
 * Generates smooth Catmull-Rom–derived handles for points that don't have explicit handles yet.
 */
function withSmoothHandles(points: ArcPoint[]): ArcPoint[] {
  if (points.length < 2) return points;
  return points.map((pt, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tx = (next.x - prev.x) * 0.22;
    const ty = (next.y - prev.y) * 0.22;
    return {
      ...pt,
      handleIn: pt.handleIn ?? { x: pt.x - tx, y: pt.y - ty },
      handleOut: pt.handleOut ?? { x: pt.x + tx, y: pt.y + ty },
    };
  });
}

function buildSvgPath(points: ArcPoint[], w: number, h: number): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x * w} ${points[0].y * h}`;
  }

  const pts = withSmoothHandles(points);
  let d = `M ${pts[0].x * w} ${pts[0].y * h}`;
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const c1 = p0.handleOut ?? p0;
    const c2 = p1.handleIn ?? p1;
    d += ` C ${c1.x * w} ${c1.y * h}, ${c2.x * w} ${c2.y * h}, ${p1.x * w} ${p1.y * h}`;
  }
  return d;
}

export const ArcOverlay: React.FC<ArcOverlayProps> = ({
  stageRef,
  videoWidth,
  videoHeight,
  currentFrame,
  arcs,
  onionSkin,
  active,
  color,
  strokeWidth,
  persistent,
  flipH,
  flipV,
  spacePanning,
  selectedArcId,
  onSelectArc,
  onAddArc,
  onUpdateArc,
  onPushUndoSnapshot,
  onDeleteArc,
}) => {
  const [draftPoints, setDraftPoints] = useState<ArcPoint[]>([]);
  const [hoverPt, setHoverPt] = useState<{ x: number; y: number } | null>(null);

  const vw = Math.max(100, videoWidth || 1280);
  const vh = Math.max(100, videoHeight || 720);
  const unit = Math.max(vw, vh) / 1000;

  const commitDraft = () => {
    if (draftPoints.length >= 2) {
      const arc: ArcCurve = {
        id: generateId('arc'),
        frame: persistent ? null : currentFrame,
        color,
        strokeWidth,
        points: withSmoothHandles(draftPoints),
      };
      onAddArc(arc);
      onSelectArc(arc.id);
    }
    setDraftPoints([]);
    setHoverPt(null);
  };

  // Enter finishes draft arc; Delete removes selected arc; Escape cancels draft
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const isTyping =
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        (el instanceof HTMLElement && el.isContentEditable);
      if (isTyping) return;

      if (e.key === 'Enter' && draftPoints.length >= 2) {
        e.preventDefault();
        commitDraft();
      } else if (e.key === 'Escape' && draftPoints.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        setDraftPoints([]);
        setHoverPt(null);
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedArcId &&
        active
      ) {
        e.preventDefault();
        onDeleteArc(selectedArcId);
        onSelectArc(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [draftPoints, selectedArcId, active]);

  // Clear draft if user switches away from Arc tool
  useEffect(() => {
    if (!active && draftPoints.length > 0) {
      commitDraft();
    }
  }, [active]);

  const isInteractive = active && !spacePanning;

  const getNorm = (clientX: number, clientY: number) => {
    const stage = stageRef.current;
    if (!stage) return { x: 0.5, y: 0.5 };
    return clientToNormalized(
      clientX,
      clientY,
      stage.getBoundingClientRect(),
      flipH,
      flipV
    );
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isInteractive || e.button !== 0) return;
    e.stopPropagation();
    const norm = getNorm(e.clientX, e.clientY);

    if (draftPoints.length === 0) {
      onSelectArc(null);
    }
    setDraftPoints((prev) => [...prev, { x: norm.x, y: norm.y }]);
  };

  const handleSvgDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isInteractive) return;
    e.stopPropagation();
    commitDraft();
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isInteractive || draftPoints.length === 0) return;
    setHoverPt(getNorm(e.clientX, e.clientY));
  };

  const startDragPoint =
    (arc: ArcCurve, pointIndex: number, kind: 'anchor' | 'in' | 'out') =>
    (e: React.PointerEvent) => {
      if (!isInteractive || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      onSelectArc(arc.id);
      onPushUndoSnapshot();

      const startNorm = getNorm(e.clientX, e.clientY);
      const basePoints = withSmoothHandles(arc.points);
      const origPt = basePoints[pointIndex];

      const onMove = (ev: PointerEvent) => {
        const cur = getNorm(ev.clientX, ev.clientY);
        const dx = cur.x - startNorm.x;
        const dy = cur.y - startNorm.y;

        onUpdateArc(
          arc.id,
          (currentArc) => {
            const pts = withSmoothHandles(currentArc.points).map((p, idx) => {
              if (idx !== pointIndex) return p;
              if (kind === 'anchor') {
                return {
                  x: origPt.x + dx,
                  y: origPt.y + dy,
                  handleIn: origPt.handleIn
                    ? { x: origPt.handleIn.x + dx, y: origPt.handleIn.y + dy }
                    : undefined,
                  handleOut: origPt.handleOut
                    ? { x: origPt.handleOut.x + dx, y: origPt.handleOut.y + dy }
                    : undefined,
                };
              }
              if (kind === 'in') {
                const newIn = {
                  x: (origPt.handleIn?.x ?? origPt.x) + dx,
                  y: (origPt.handleIn?.y ?? origPt.y) + dy,
                };
                const mirroredOut = ev.altKey
                  ? p.handleOut
                  : { x: p.x * 2 - newIn.x, y: p.y * 2 - newIn.y };
                return { ...p, handleIn: newIn, handleOut: mirroredOut };
              }
              const newOut = {
                x: (origPt.handleOut?.x ?? origPt.x) + dx,
                y: (origPt.handleOut?.y ?? origPt.y) + dy,
              };
              const mirroredIn = ev.altKey
                ? p.handleIn
                : { x: p.x * 2 - newOut.x, y: p.y * 2 - newOut.y };
              return { ...p, handleOut: newOut, handleIn: mirroredIn };
            });
            return { ...currentArc, points: pts };
          },
          false
        );
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

  // Visible arcs for current frame (plus persistent)
  const visibleArcs = arcs.filter(
    (a) => a.frame === null || a.frame === currentFrame
  );

  // Onion-skinned arcs
  const onionArcs: Array<{ arc: ArcCurve; tint: string; opacity: number }> = [];
  if (onionSkin.enabled && onionSkin.opacity > 0) {
    for (let d = 1; d <= onionSkin.prevFrames; d++) {
      const f = currentFrame - d;
      if (f < 0) continue;
      const fade = onionSkin.opacity * (1 - (d - 1) / (onionSkin.prevFrames + 0.6));
      for (const a of arcs) {
        if (a.frame === f) {
          onionArcs.push({ arc: a, tint: '#ef4444', opacity: Math.max(0.1, fade) });
        }
      }
    }
    for (let d = 1; d <= onionSkin.nextFrames; d++) {
      const f = currentFrame + d;
      const fade = onionSkin.opacity * (1 - (d - 1) / (onionSkin.nextFrames + 0.6));
      for (const a of arcs) {
        if (a.frame === f) {
          onionArcs.push({ arc: a, tint: '#38bdf8', opacity: Math.max(0.1, fade) });
        }
      }
    }
  }

  const previewDraft =
    draftPoints.length > 0 && hoverPt ? [...draftPoints, hoverPt] : draftPoints;

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      onPointerDown={handleSvgPointerDown}
      onPointerMove={handleSvgPointerMove}
      onDoubleClick={handleSvgDoubleClick}
      style={{ touchAction: 'none' }}
      className={`absolute inset-0 w-full h-full z-30 overflow-visible ${
        isInteractive ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
      }`}
    >
      {/* Onion-Skinned Arcs */}
      {onionArcs.map(({ arc, tint, opacity }) => (
        <path
          key={`onion_${arc.id}`}
          d={buildSvgPath(arc.points, vw, vh)}
          fill="none"
          stroke={tint}
          strokeOpacity={opacity}
          strokeWidth={Math.max(1.5, arc.strokeWidth * unit)}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pointer-events-none"
        />
      ))}

      {/* Active & Persistent Arcs */}
      {visibleArcs.map((arc) => {
        const isSelected = arc.id === selectedArcId && active;
        const pts = withSmoothHandles(arc.points);
        const pathD = buildSvgPath(pts, vw, vh);
        const sw = Math.max(1.5, arc.strokeWidth * unit);

        return (
          <g key={arc.id}>
            {/* Wide invisible hit path for easy selection */}
            {isInteractive && (
              <path
                d={pathD}
                fill="none"
                stroke="transparent"
                strokeWidth={Math.max(14 * unit, sw + 10 * unit)}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (draftPoints.length > 0) commitDraft();
                  onSelectArc(arc.id);
                }}
                className="cursor-pointer"
              />
            )}

            {/* Visible Bézier Motion Arc */}
            <path
              d={pathD}
              fill="none"
              stroke={arc.color}
              strokeWidth={sw}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={arc.frame === null ? undefined : undefined}
              className="pointer-events-none"
            />

            {/* Direction dots along anchor points */}
            {pts.map((pt, idx) => (
              <circle
                key={`${arc.id}_dot_${idx}`}
                cx={pt.x * vw}
                cy={pt.y * vh}
                r={isSelected ? 5.5 * unit : 3 * unit}
                fill={isSelected ? '#ffffff' : arc.color}
                stroke={isSelected ? '#f59e0b' : '#16171a'}
                strokeWidth={1.6 * unit}
                onPointerDown={
                  isInteractive ? startDragPoint(arc, idx, 'anchor') : undefined
                }
                className={
                  isInteractive ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
                }
              />
            ))}

            {/* Editable Tangent Handles for Selected Arc */}
            {isSelected &&
              pts.map((pt, idx) => (
                <g key={`${arc.id}_handles_${idx}`}>
                  {idx > 0 && pt.handleIn && (
                    <>
                      <line
                        x1={pt.x * vw}
                        y1={pt.y * vh}
                        x2={pt.handleIn.x * vw}
                        y2={pt.handleIn.y * vh}
                        stroke="#94a3b8"
                        strokeWidth={1.2 * unit}
                        strokeDasharray={`${3 * unit} ${3 * unit}`}
                        className="pointer-events-none"
                      />
                      <circle
                        cx={pt.handleIn.x * vw}
                        cy={pt.handleIn.y * vh}
                        r={4 * unit}
                        fill="#38bdf8"
                        stroke="#0f172a"
                        strokeWidth={1.2 * unit}
                        onPointerDown={startDragPoint(arc, idx, 'in')}
                        className="cursor-grab active:cursor-grabbing"
                      />
                    </>
                  )}
                  {idx < pts.length - 1 && pt.handleOut && (
                    <>
                      <line
                        x1={pt.x * vw}
                        y1={pt.y * vh}
                        x2={pt.handleOut.x * vw}
                        y2={pt.handleOut.y * vh}
                        stroke="#94a3b8"
                        strokeWidth={1.2 * unit}
                        strokeDasharray={`${3 * unit} ${3 * unit}`}
                        className="pointer-events-none"
                      />
                      <circle
                        cx={pt.handleOut.x * vw}
                        cy={pt.handleOut.y * vh}
                        r={4 * unit}
                        fill="#38bdf8"
                        stroke="#0f172a"
                        strokeWidth={1.2 * unit}
                        onPointerDown={startDragPoint(arc, idx, 'out')}
                        className="cursor-grab active:cursor-grabbing"
                      />
                    </>
                  )}
                </g>
              ))}
          </g>
        );
      })}

      {/* Live Draft Arc Preview */}
      {previewDraft.length >= 2 && (
        <path
          d={buildSvgPath(previewDraft, vw, vh)}
          fill="none"
          stroke={color}
          strokeWidth={Math.max(1.5, strokeWidth * unit)}
          strokeDasharray={`${6 * unit} ${4 * unit}`}
          strokeLinecap="round"
          className="pointer-events-none"
        />
      )}
      {draftPoints.map((pt, idx) => (
        <circle
          key={`draft_${idx}`}
          cx={pt.x * vw}
          cy={pt.y * vh}
          r={5 * unit}
          fill="#ffffff"
          stroke={color}
          strokeWidth={2 * unit}
          className="pointer-events-none"
        />
      ))}
    </svg>
  );
};
