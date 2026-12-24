import React, { useEffect, useRef, useState } from 'react';
import { ArcOverlay } from '@/components/ArcOverlay';
import { GreaseCanvas } from '@/components/GreaseCanvas';
import { MotionTrackOverlay } from '@/components/MotionTrackOverlay';
import { MARKER_META } from '@/components/Timeline';
import { useUIStore } from '@/store/uiStore';
import type {
  ArcCurve,
  GreaseStroke,
  KeyframeMarker,
  StudyClipData,
  ViewportTransform,
} from '@/types/models';
import { frameToTime } from '@/utils/frameMath';

interface StudyViewportProps {
  videoRef: React.RefObject<HTMLVideoElement>;
  videoUrl: string;
  videoWidth: number;
  videoHeight: number;
  durationSec: number;
  trimStartSec?: number;
  fps: number;
  totalFrames: number;
  muted: boolean;
  currentFrame: number;
  study: StudyClipData;
  markerAtCurrentFrame: KeyframeMarker | null;
  camera: ViewportTransform;
  selectedArcId: string | null;
  onCameraChange: (cam: ViewportTransform) => void;
  onVideoClick: () => void;
  onLoadedMetadata: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onSeeked: () => void;
  onAddStroke: (stroke: GreaseStroke) => void;
  onSelectArc: (arcId: string | null) => void;
  onAddArc: (arc: ArcCurve) => void;
  onUpdateArc: (
    arcId: string,
    updater: (arc: ArcCurve) => ArcCurve,
    recordUndo?: boolean
  ) => void;
  onPushUndoSnapshot: () => void;
  onDeleteArc: (arcId: string) => void;
  activeTrackId: string | null;
  onTrackClick: (normX: number, normY: number) => void;
  spacePanning: boolean;
}

export const StudyViewport: React.FC<StudyViewportProps> = ({
  videoRef,
  videoUrl,
  videoWidth,
  videoHeight,
  durationSec,
  trimStartSec = 0,
  fps,
  totalFrames,
  muted,
  currentFrame,
  study,
  markerAtCurrentFrame,
  camera,
  selectedArcId,
  onCameraChange,
  onVideoClick,
  onLoadedMetadata,
  onSeeked,
  onAddStroke,
  onSelectArc,
  onAddArc,
  onUpdateArc,
  onPushUndoSnapshot,
  onDeleteArc,
  activeTrackId,
  onTrackClick,
  spacePanning,
}) => {
  const {
    studyTool,
    studyColor,
    studyBrushSize,
    studyUsePressure,
    studyPersistent,
    studyFlipH,
    studyFlipV,
    studyGridMode,
    studyFilterMode,
    studyOnionVideo,
    studyOnionDrawings,
    studyOnionTint,
    sceneSettings,
  } = useUIStore();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const prevGhostRef = useRef<HTMLVideoElement | null>(null);
  const nextGhostRef = useRef<HTMLVideoElement | null>(null);
  const prevPendingSeekRef = useRef<number | null>(null);
  const nextPendingSeekRef = useRef<number | null>(null);
  const [containerSize, setContainerSize] = useState({ w: 960, h: 540 });
  const [isPanning, setIsPanning] = useState(false);

  const showPrevVideoGhost =
    study.onionSkin.enabled &&
    studyOnionVideo &&
    study.onionSkin.prevFrames > 0 &&
    currentFrame > 0 &&
    durationSec > 0;

  const showNextVideoGhost =
    study.onionSkin.enabled &&
    studyOnionVideo &&
    study.onionSkin.nextFrames > 0 &&
    currentFrame < totalFrames - 1 &&
    durationSec > 0;

  const prevGhostFrame = Math.max(0, currentFrame - study.onionSkin.prevFrames);
  const nextGhostFrame = Math.min(
    Math.max(0, totalFrames - 1),
    currentFrame + study.onionSkin.nextFrames
  );

  // Sync Previous Video Ghost frame
  useEffect(() => {
    if (!showPrevVideoGhost) return;
    const v = prevGhostRef.current;
    if (!v) return;
    const t = trimStartSec + frameToTime(prevGhostFrame, fps, durationSec);
    if (v.seeking) {
      prevPendingSeekRef.current = t;
    } else {
      prevPendingSeekRef.current = null;
      if (Math.abs(v.currentTime - t) > 0.002) {
        v.currentTime = t;
      }
    }
  }, [showPrevVideoGhost, prevGhostFrame, fps, durationSec, trimStartSec, videoUrl]);

  // Sync Next Video Ghost frame
  useEffect(() => {
    if (!showNextVideoGhost) return;
    const v = nextGhostRef.current;
    if (!v) return;
    const t = trimStartSec + frameToTime(nextGhostFrame, fps, durationSec);
    if (v.seeking) {
      nextPendingSeekRef.current = t;
    } else {
      nextPendingSeekRef.current = null;
      if (Math.abs(v.currentTime - t) > 0.002) {
        v.currentTime = t;
      }
    }
  }, [showNextVideoGhost, nextGhostFrame, fps, durationSec, trimStartSec, videoUrl]);

  const effectiveDrawingOnion = {
    ...study.onionSkin,
    enabled: study.onionSkin.enabled && studyOnionDrawings,
  };

  // Measure viewport container to compute exact aspect-locked stage dimensions
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setContainerSize({
        w: Math.max(100, el.clientWidth - 24),
        h: Math.max(100, el.clientHeight - 24),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const naturalAspect =
    videoWidth > 0 && videoHeight > 0 ? videoWidth / videoHeight : 16 / 9;
  const containerAspect = containerSize.w / Math.max(1, containerSize.h);

  const stageW =
    containerAspect > naturalAspect
      ? Math.round(containerSize.h * naturalAspect)
      : containerSize.w;
  const stageH =
    containerAspect > naturalAspect
      ? containerSize.h
      : Math.round(containerSize.w / naturalAspect);

  // Scroll wheel zoom centered on viewport
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const mx = e.clientX - rect.left - cx;
    const my = e.clientY - rect.top - cy;

    const step = 1 + 0.12 * (sceneSettings.zoomSensitivity || 1);
    const factor = e.deltaY < 0 ? step : 1 / step;
    const nextZoom = Math.max(0.25, Math.min(8, camera.zoom * factor));
    const ratio = nextZoom / camera.zoom;

    const nextX = mx - (mx - camera.x) * ratio;
    const nextY = my - (my - camera.y) * ratio;

    onCameraChange({ x: nextX, y: nextY, zoom: nextZoom });
  };

  // Middle-drag OR Space+Left-drag to pan viewport
  const handlePointerDown = (e: React.PointerEvent) => {
    const wantsPan =
      e.button === 1 || (e.button === 0 && (spacePanning || studyTool === 'view'));

    if (!wantsPan) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const startCamX = camera.x;
    const startCamY = camera.y;
    let didDrag = false;

    if (e.button === 1 || spacePanning) {
      e.preventDefault();
    }

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!didDrag && Math.hypot(dx, dy) > 4) {
        didDrag = true;
        setIsPanning(true);
      }
      if (didDrag) {
        onCameraChange({
          x: startCamX + dx,
          y: startCamY + dy,
          zoom: camera.zoom,
        });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setIsPanning(false);
      // Plain click in View mode toggles play/pause
      if (!didDrag && e.button === 0 && studyTool === 'view' && !spacePanning) {
        onVideoClick();
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const videoFilterCss =
    studyFilterMode === 'grayscale'
      ? 'grayscale(100%)'
      : studyFilterMode === 'silhouette'
      ? 'grayscale(100%) contrast(280%) brightness(85%)'
      : 'none';

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onAuxClick={(e) => {
        if (e.button === 1) e.preventDefault();
      }}
      className={`flex-1 min-h-0 relative flex items-center justify-center overflow-hidden bg-studio-bg select-none ${
        isPanning
          ? 'cursor-grabbing'
          : spacePanning || studyTool === 'view'
          ? 'cursor-grab'
          : 'cursor-default'
      }`}
    >
      {/* SINGLE Synced Aspect-Locked Transform Stage Container (SRD 5.4) */}
      <div
        ref={stageRef}
        style={{
          width: `${stageW}px`,
          height: `${stageH}px`,
          transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.zoom}) scaleX(${
            studyFlipH ? -1 : 1
          }) scaleY(${studyFlipV ? -1 : 1})`,
          transformOrigin: 'center center',
        }}
        className="relative bg-black shadow-2xl ring-1 ring-white/10 will-change-transform shrink-0"
      >
        {/* 1. Video Layer (with optional Grayscale / Silhouette filter) */}
        <video
          ref={videoRef}
          src={videoUrl}
          playsInline
          muted={muted}
          onLoadedMetadata={onLoadedMetadata}
          onSeeked={onSeeked}
          style={{ filter: videoFilterCss }}
          className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
        />

        {/* SVG Color Matrix Filters for Red/Cyan Video Onion Skinning */}
        {studyOnionTint && (showPrevVideoGhost || showNextVideoGhost) && (
          <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
            <defs>
              <filter id="anilyze-onion-prev-red">
                <feColorMatrix
                  type="matrix"
                  values="1.2 0.2 0.2 0 0.05
                          0   0.35 0  0 0
                          0   0   0.35 0 0
                          0   0   0   1 0"
                />
              </filter>
              <filter id="anilyze-onion-next-cyan">
                <feColorMatrix
                  type="matrix"
                  values="0.3 0   0   0 0
                          0   1.1 0.2 0 0.03
                          0   0.2 1.2 0 0.05
                          0   0   0   1 0"
                />
              </filter>
            </defs>
          </svg>
        )}

        {/* 1b. Previous Video Frame Onion Skin Ghost */}
        {showPrevVideoGhost && (
          <video
            ref={prevGhostRef}
            src={videoUrl}
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => {
              e.currentTarget.currentTime =
                trimStartSec + frameToTime(prevGhostFrame, fps, durationSec);
            }}
            onSeeked={() => {
              const v = prevGhostRef.current;
              if (v && prevPendingSeekRef.current !== null) {
                const nextT = prevPendingSeekRef.current;
                prevPendingSeekRef.current = null;
                v.currentTime = nextT;
              }
            }}
            style={{
              opacity: study.onionSkin.opacity,
              filter: studyOnionTint
                ? `${videoFilterCss !== 'none' ? videoFilterCss + ' ' : ''}url(#anilyze-onion-prev-red)`
                : videoFilterCss,
            }}
            className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none z-[5]"
          />
        )}

        {/* 1c. Next Video Frame Onion Skin Ghost */}
        {showNextVideoGhost && (
          <video
            ref={nextGhostRef}
            src={videoUrl}
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => {
              e.currentTarget.currentTime =
                trimStartSec + frameToTime(nextGhostFrame, fps, durationSec);
            }}
            onSeeked={() => {
              const v = nextGhostRef.current;
              if (v && nextPendingSeekRef.current !== null) {
                const nextT = nextPendingSeekRef.current;
                nextPendingSeekRef.current = null;
                v.currentTime = nextT;
              }
            }}
            style={{
              opacity: study.onionSkin.opacity,
              filter: studyOnionTint
                ? `${videoFilterCss !== 'none' ? videoFilterCss + ' ' : ''}url(#anilyze-onion-next-cyan)`
                : videoFilterCss,
            }}
            className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none z-[6]"
          />
        )}

        {/* 2. Rule-of-Thirds / Grid Overlay */}
        {studyGridMode !== 'off' && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full z-10 pointer-events-none"
          >
            {studyGridMode === 'thirds' ? (
              <>
                <line x1="33.333" y1="0" x2="33.333" y2="100" stroke="rgba(255,255,255,0.35)" strokeWidth="0.3" />
                <line x1="66.666" y1="0" x2="66.666" y2="100" stroke="rgba(255,255,255,0.35)" strokeWidth="0.3" />
                <line x1="0" y1="33.333" x2="100" y2="33.333" stroke="rgba(255,255,255,0.35)" strokeWidth="0.3" />
                <line x1="0" y1="66.666" x2="100" y2="66.666" stroke="rgba(255,255,255,0.35)" strokeWidth="0.3" />
              </>
            ) : (
              <>
                {[16.666, 33.333, 50, 66.666, 83.333].map((pos) => (
                  <React.Fragment key={pos}>
                    <line
                      x1={pos}
                      y1="0"
                      x2={pos}
                      y2="100"
                      stroke={pos === 50 ? 'rgba(245,158,11,0.45)' : 'rgba(255,255,255,0.22)'}
                      strokeWidth={pos === 50 ? '0.35' : '0.25'}
                    />
                    <line
                      x1="0"
                      y1={pos}
                      x2="100"
                      y2={pos}
                      stroke={pos === 50 ? 'rgba(245,158,11,0.45)' : 'rgba(255,255,255,0.22)'}
                      strokeWidth={pos === 50 ? '0.35' : '0.25'}
                    />
                  </React.Fragment>
                ))}
              </>
            )}
          </svg>
        )}

        {/* 3. Grease Pencil Canvas + Onion Skinning */}
        <GreaseCanvas
          stageRef={stageRef}
          currentFrame={currentFrame}
          strokes={study.strokes}
          onionSkin={effectiveDrawingOnion}
          active={studyTool === 'brush' || studyTool === 'eraser'}
          isEraser={studyTool === 'eraser'}
          color={studyColor}
          brushSize={studyBrushSize}
          usePressure={studyUsePressure}
          persistent={studyPersistent}
          flipH={studyFlipH}
          flipV={studyFlipV}
          spacePanning={spacePanning}
          onAddStroke={onAddStroke}
        />

        {/* 4. Interactive SVG Arc / Motion Curve Pen Overlay */}
        <ArcOverlay
          stageRef={stageRef}
          videoWidth={videoWidth}
          videoHeight={videoHeight}
          currentFrame={currentFrame}
          arcs={study.arcs}
          onionSkin={effectiveDrawingOnion}
          active={studyTool === 'arc'}
          color={studyColor}
          strokeWidth={studyBrushSize}
          persistent={studyPersistent}
          flipH={studyFlipH}
          flipV={studyFlipV}
          spacePanning={spacePanning}
          selectedArcId={selectedArcId}
          onSelectArc={onSelectArc}
          onAddArc={onAddArc}
          onUpdateArc={onUpdateArc}
          onPushUndoSnapshot={onPushUndoSnapshot}
          onDeleteArc={onDeleteArc}
        />

        {/* 5. Click-to-Track Joint Spacing & Arc Trail Overlay */}
        <MotionTrackOverlay
          stageRef={stageRef}
          videoWidth={videoWidth}
          videoHeight={videoHeight}
          currentFrame={currentFrame}
          tracks={study.tracks || []}
          activeTrackId={activeTrackId}
          active={studyTool === 'track'}
          flipH={studyFlipH}
          flipV={studyFlipV}
          spacePanning={spacePanning}
          onTrackClick={onTrackClick}
        />
      </div>

      {/* On-Frame Keyframe Marker Badge Overlay */}
      {markerAtCurrentFrame && (
        <div className="absolute top-3 left-3 pointer-events-none flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/75 backdrop-blur-md border border-white/15 shadow-xl z-40">
          <span
            style={{
              backgroundColor: MARKER_META[markerAtCurrentFrame.type].fill,
            }}
            className="w-2.5 h-2.5 rotate-45 inline-block shrink-0"
          />
          <span
            className={`text-xs font-semibold uppercase tracking-wide ${
              MARKER_META[markerAtCurrentFrame.type].badgeText
            }`}
          >
            {MARKER_META[markerAtCurrentFrame.type].label}
          </span>
          {markerAtCurrentFrame.note && (
            <span className="text-xs text-white/90 border-l border-white/20 pl-2">
              {markerAtCurrentFrame.note}
            </span>
          )}
        </div>
      )}

      {/* Subtle Viewport Status Pill (Zoom / Flips / Arc / Tracker Hint) */}
      {(Math.abs(camera.zoom - 1) > 0.02 ||
        studyFlipH ||
        studyFlipV ||
        studyTool === 'arc' ||
        studyTool === 'track') && (
        <div className="absolute bottom-3 right-3 pointer-events-none flex items-center gap-2 px-2.5 py-1 rounded-md bg-black/75 backdrop-blur-md border border-white/10 text-[11px] font-mono text-studio-muted z-40">
          {studyTool === 'arc' && (
            <span className="text-studio-accent">
              Arc Pen: Click points • Double-click / Enter to finish
            </span>
          )}
          {studyTool === 'track' && (
            <span className="text-studio-accent">
              Joint Tracker: Click joint on each frame to plot spacing &amp; arc
            </span>
          )}
          <span>{Math.round(camera.zoom * 100)}%</span>
          {studyFlipH && <span className="text-studio-accent">Flip H</span>}
          {studyFlipV && <span className="text-studio-accent">Flip V</span>}
        </div>
      )}
    </div>
  );
};
