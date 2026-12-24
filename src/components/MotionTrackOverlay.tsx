import React from 'react';
import type { MotionTrack } from '@/types/models';
import { clientToNormalized } from '@/utils/coords';

interface MotionTrackOverlayProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  videoWidth: number;
  videoHeight: number;
  currentFrame: number;
  tracks: MotionTrack[];
  activeTrackId: string | null;
  active: boolean; // true when studyTool === 'track'
  flipH: boolean;
  flipV: boolean;
  spacePanning: boolean;
  onTrackClick: (normX: number, normY: number) => void;
}

function buildSmoothTrackPath(
  points: Array<{ x: number; y: number }>,
  w: number,
  h: number
): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x * w} ${points[0].y * h}`;
  }

  let d = `M ${points[0].x * w} ${points[0].y * h}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const prev2 = points[Math.max(0, i - 2)];
    const next = points[Math.min(points.length - 1, i + 1)];

    const c1x = (prev.x + (curr.x - prev2.x) * 0.2) * w;
    const c1y = (prev.y + (curr.y - prev2.y) * 0.2) * h;
    const c2x = (curr.x - (next.x - prev.x) * 0.2) * w;
    const c2y = (curr.y - (next.y - prev.y) * 0.2) * h;

    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${curr.x * w} ${curr.y * h}`;
  }
  return d;
}

export const MotionTrackOverlay: React.FC<MotionTrackOverlayProps> = ({
  stageRef,
  videoWidth,
  videoHeight,
  currentFrame,
  tracks,
  activeTrackId,
  active,
  flipH,
  flipV,
  spacePanning,
  onTrackClick,
}) => {
  const vw = Math.max(100, videoWidth || 1280);
  const vh = Math.max(100, videoHeight || 720);
  const unit = Math.max(vw, vh) / 1000;
  const isInteractive = active && !spacePanning;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isInteractive || e.button !== 0) return;
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    const norm = clientToNormalized(
      e.clientX,
      e.clientY,
      stage.getBoundingClientRect(),
      flipH,
      flipV
    );
    onTrackClick(norm.x, norm.y);
  };

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      onPointerDown={handlePointerDown}
      style={{ touchAction: 'none' }}
      className={`absolute inset-0 w-full h-full z-[35] overflow-visible ${
        isInteractive ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
      }`}
    >
      {tracks.map((track) => {
        if (track.points.length === 0) return null;
        const isCurrentTrack = track.id === activeTrackId;
        const pathD = buildSmoothTrackPath(track.points, vw, vh);

        return (
          <g key={track.id} opacity={isCurrentTrack || !active ? 1 : 0.55}>
            {/* Connecting Arc Trail */}
            {track.points.length >= 2 && (
              <path
                d={pathD}
                fill="none"
                stroke={track.color}
                strokeWidth={2.5 * unit}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pointer-events-none"
              />
            )}

            {/* Spacing Dots per Tracked Frame */}
            {track.points.map((pt) => {
              const isNow = pt.frame === currentFrame;
              return (
                <g key={`${track.id}_${pt.frame}`} className="pointer-events-none">
                  <circle
                    cx={pt.x * vw}
                    cy={pt.y * vh}
                    r={isNow ? 7 * unit : 4 * unit}
                    fill={isNow ? '#ffffff' : track.color}
                    stroke={isNow ? track.color : '#16171a'}
                    strokeWidth={isNow ? 2.6 * unit : 1.4 * unit}
                  />
                  {isNow && (
                    <circle
                      cx={pt.x * vw}
                      cy={pt.y * vh}
                      r={12 * unit}
                      fill="none"
                      stroke={track.color}
                      strokeWidth={1.4 * unit}
                      strokeOpacity={0.7}
                    />
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
};
