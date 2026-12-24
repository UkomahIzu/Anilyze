import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Contrast,
  FlipHorizontal2,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Rewind,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import {
  PLAYBACK_SPEEDS,
  type BoardItem,
  type ViewportTransform,
} from '@/types/models';
import { formatFps } from '@/utils/format';

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

interface VideoCardProps {
  item: BoardItem;
  camera: ViewportTransform;
  isSelected: boolean;
  isMissing: boolean;
  isInViewport: boolean;
  thumbnailPath?: string | null;
  onOpenContextMenu: (e: React.MouseEvent, item: BoardItem) => void;
  onFocusCard: (item: BoardItem) => void;
}

const VideoCardComponent: React.FC<VideoCardProps> = ({
  item,
  camera,
  isSelected,
  isMissing,
  isInViewport,
  thumbnailPath,
  onOpenContextMenu,
  onFocusCard,
}) => {
  const bringToFront = useProjectStore((s) => s.bringToFront);
  const toggleSelectItem = useProjectStore((s) => s.toggleSelectItem);
  const updateBoardItem = useProjectStore((s) => s.updateBoardItem);
  const moveItemsTo = useProjectStore((s) => s.moveItemsTo);
  const relocateBoardItem = useProjectStore((s) => s.relocateBoardItem);
  const markItemMissing = useProjectStore((s) => s.markItemMissing);
  const openStudyForBoardItem = useProjectStore((s) => s.openStudyForBoardItem);
  const pushBoardUndoSnapshot = useProjectStore((s) => s.pushBoardUndoSnapshot);

  const setMode = useUIStore((s) => s.setMode);
  const cardSelectionWidth = useUIStore((s) => s.sceneSettings.cardSelectionWidth);
  const accentColor = useUIStore((s) => s.sceneSettings.accentColor);
  const videoPreload = useUIStore((s) => s.sceneSettings.videoPreload);
  const showCardBadges = useUIStore((s) => s.sceneSettings.showCardBadges);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pendingScrubTimeRef = useRef<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loadError, setLoadError] = useState(false);

  const mediaUrl = window.anilyzeAPI.getMediaUrl(item.proxyPath || item.filePath);
  const zoom = camera.zoom;
  const isImage = item.mediaType === 'image';

  const getTrimBounds = (dur: number) => {
    const safeDur = Number.isFinite(dur) && dur > 0 ? dur : item.durationSec || 0;
    const start = Math.max(0, Math.min(item.trimStartSec ?? 0, Math.max(0, safeDur - 0.05)));
    const end =
      item.trimEndSec != null && item.trimEndSec > start
        ? Math.min(item.trimEndSec, safeDur || item.trimEndSec)
        : safeDur;
    return { start, end: Math.max(start + 0.01, end) };
  };

  const isTrimmed =
    (item.trimStartSec ?? 0) > 0.02 ||
    (item.trimEndSec != null && item.trimEndSec > 0);

  // Sync playbackRate, loop, muted to <video>
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = item.speed;
    v.loop = item.loop && !isTrimmed;
    v.muted = item.muted;
  }, [item.speed, item.loop, item.muted, isTrimmed]);

  // Automatically pause video when scrolled offscreen (Optimization 1a)
  useEffect(() => {
    if (!isInViewport && isPlaying) {
      setIsPlaying(false);
    }
  }, [isInViewport, isPlaying]);

  // Reset load error when source path changes
  useEffect(() => {
    setLoadError(false);
  }, [mediaUrl]);

  // Keep playhead within updated trim bounds when trim changes
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
    const { start, end } = getTrimBounds(v.duration);
    if (v.currentTime < start || v.currentTime > end) {
      v.currentTime = start;
      setProgress(0);
    }
  }, [item.trimStartSec, item.trimEndSec]);

  // Forward & Reverse playback controller (respecting trimStartSec..trimEndSec)
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;

    if (!isPlaying) {
      v.pause();
      return;
    }

    if (!item.isReversed) {
      const { start, end } = getTrimBounds(v.duration);
      if (v.currentTime < start || v.currentTime >= end - 0.02) {
        v.currentTime = start;
      }
      v.playbackRate = item.speed;
      v.play().catch(() => {
        setIsPlaying(false);
      });
      return;
    }

    // Reverse mode: pause native playback and step backward via RAF
    v.pause();
    let rafId = 0;
    let lastTs = performance.now();

    const stepReverse = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      if (v.readyState >= 2 && Number.isFinite(v.duration) && v.duration > 0) {
        if (!v.seeking) {
          const { start, end } = getTrimBounds(v.duration);
          const span = Math.max(0.01, end - start);
          let nextTime = v.currentTime - dt * item.speed;
          if (nextTime <= start + 0.001) {
            if (item.loop) {
              nextTime = Math.max(start, end - 0.01);
            } else {
              v.currentTime = start;
              setProgress(0);
              setIsPlaying(false);
              return;
            }
          }
          v.currentTime = nextTime;
          setProgress((nextTime - start) / span);
        }
      }
      rafId = requestAnimationFrame(stepReverse);
    };

    rafId = requestAnimationFrame(stepReverse);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, item.isReversed, item.speed, item.loop, item.trimStartSec, item.trimEndSec]);

  const handleTogglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    if (!isPlaying && v.duration > 0) {
      const { start, end } = getTrimBounds(v.duration);
      if (item.isReversed && v.currentTime <= start + 0.02) {
        v.currentTime = Math.max(start, end - 0.01);
      } else if (!item.isReversed && (v.currentTime < start || v.currentTime >= end - 0.02)) {
        v.currentTime = start;
      }
    }
    setIsPlaying((prev) => !prev);
  };

  const handleCycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const idx = PLAYBACK_SPEEDS.indexOf(
      item.speed as (typeof PLAYBACK_SPEEDS)[number]
    );
    const nextSpeed = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length];
    updateBoardItem(item.id, { speed: nextSpeed });
  };

  const handleOpenStudy = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setIsPlaying(false);
    openStudyForBoardItem(item.id);
    setMode('study');
  };

  // Card drag to reposition (supports multi-selected group drag + Shift+Click toggle)
  const handleCardPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    if (e.shiftKey) {
      toggleSelectItem(item.id);
      return;
    }

    bringToFront(item.id);

    const stateAfterSelect = useProjectStore.getState();
    const dragIds = stateAfterSelect.selectedItemIds.includes(item.id)
      ? stateAfterSelect.selectedItemIds
      : [item.id];
    const startPositions = stateAfterSelect.items
      .filter((i) => dragIds.includes(i.id))
      .map((i) => ({ id: i.id, startX: i.x, startY: i.y }));

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    let pushedUndo = false;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / zoom;
      const dy = (ev.clientY - startClientY) / zoom;
      if (!pushedUndo && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
        pushedUndo = true;
        pushBoardUndoSnapshot();
      }
      moveItemsTo(
        startPositions.map((p) => ({
          id: p.id,
          x: Math.round(p.startX + dx),
          y: Math.round(p.startY + dy),
        }))
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Aspect-ratio locked resize from all 4 edges and 4 corners
  const handleResizePointerDown = (dir: ResizeDir) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    bringToFront(item.id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = item.x;
    const startY = item.y;
    const startW = item.displayWidth;
    const startH = item.displayHeight;
    const aspect = startH > 0 ? startW / startH : 16 / 9;

    const minW = 180;
    const maxW = 2600;
    const minH = Math.max(90, Math.round(minW / aspect));
    const maxH = Math.round(maxW / aspect);
    let pushedUndo = false;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / zoom;
      const dy = (ev.clientY - startClientY) / zoom;
      if (!pushedUndo && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
        pushedUndo = true;
        pushBoardUndoSnapshot();
      }

      let nextW = startW;
      let nextH = startH;
      let nextX = startX;
      let nextY = startY;

      if (dir === 'e') {
        nextW = Math.max(minW, Math.min(maxW, Math.round(startW + dx)));
        nextH = Math.round(nextW / aspect);
        nextY = Math.round(startY + (startH - nextH) / 2);
      } else if (dir === 'w') {
        nextW = Math.max(minW, Math.min(maxW, Math.round(startW - dx)));
        nextH = Math.round(nextW / aspect);
        nextX = Math.round(startX + (startW - nextW));
        nextY = Math.round(startY + (startH - nextH) / 2);
      } else if (dir === 's') {
        nextH = Math.max(minH, Math.min(maxH, Math.round(startH + dy)));
        nextW = Math.round(nextH * aspect);
        nextX = Math.round(startX + (startW - nextW) / 2);
      } else if (dir === 'n') {
        nextH = Math.max(minH, Math.min(maxH, Math.round(startH - dy)));
        nextW = Math.round(nextH * aspect);
        nextX = Math.round(startX + (startW - nextW) / 2);
        nextY = Math.round(startY + (startH - nextH));
      } else if (dir === 'se') {
        const delta = Math.abs(dx) >= Math.abs(dy * aspect) ? dx : dy * aspect;
        nextW = Math.max(minW, Math.min(maxW, Math.round(startW + delta)));
        nextH = Math.round(nextW / aspect);
      } else if (dir === 'sw') {
        const delta = Math.abs(dx) >= Math.abs(dy * aspect) ? -dx : dy * aspect;
        nextW = Math.max(minW, Math.min(maxW, Math.round(startW + delta)));
        nextH = Math.round(nextW / aspect);
        nextX = Math.round(startX + (startW - nextW));
      } else if (dir === 'ne') {
        const delta = Math.abs(dx) >= Math.abs(dy * aspect) ? dx : -dy * aspect;
        nextW = Math.max(minW, Math.min(maxW, Math.round(startW + delta)));
        nextH = Math.round(nextW / aspect);
        nextY = Math.round(startY + (startH - nextH));
      } else if (dir === 'nw') {
        const delta = Math.abs(dx) >= Math.abs(dy * aspect) ? -dx : -dy * aspect;
        nextW = Math.max(minW, Math.min(maxW, Math.round(startW + delta)));
        nextH = Math.round(nextW / aspect);
        nextX = Math.round(startX + (startW - nextW));
        nextY = Math.round(startY + (startH - nextH));
      }

      updateBoardItem(item.id, {
        x: nextX,
        y: nextY,
        displayWidth: nextW,
        displayHeight: nextH,
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Compute native screen-space geometry directly (no CSS scale() -> razor-sharp text at any zoom!)
  const screenX = Math.round(camera.x + item.x * zoom);
  const screenY = Math.round(camera.y + item.y * zoom);
  const screenW = Math.max(40, Math.round(item.displayWidth * zoom));
  const screenH = Math.max(24, Math.round(item.displayHeight * zoom));

  const showMissingOverlay = isMissing || loadError;

  return (
    <div
      data-video-card="true"
      onPointerDown={handleCardPointerDown}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onFocusCard(item);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        bringToFront(item.id);
        onOpenContextMenu(e, item);
      }}
      style={{
        transform: `translate3d(${screenX}px, ${screenY}px, 0)`,
        width: `${screenW}px`,
        height: `${screenH}px`,
        zIndex: item.zIndex,
        boxShadow: isSelected
          ? `0 0 0 ${cardSelectionWidth}px ${accentColor}, 0 20px 35px rgba(0,0,0,0.75)`
          : undefined,
      }}
      className={`group absolute top-0 left-0 rounded-md overflow-hidden bg-black shadow-2xl transition-shadow ${
        isSelected
          ? ''
          : 'ring-1 ring-studio-border hover:ring-studio-muted/60 shadow-black/60'
      }`}
    >
      {/* Media Element (Video or Still Image Reference) */}
      {!showMissingOverlay ? (
        isImage ? (
          <img
            src={mediaUrl}
            alt={item.title}
            draggable={false}
            onError={() => {
              setLoadError(true);
              markItemMissing(item.id, true);
            }}
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                const naturalAspect = img.naturalWidth / img.naturalHeight;
                const currentAspect = item.displayWidth / item.displayHeight;
                if (Math.abs(naturalAspect - currentAspect) > 0.05) {
                  updateBoardItem(item.id, {
                    width: img.naturalWidth,
                    height: img.naturalHeight,
                    displayHeight: Math.round(item.displayWidth / naturalAspect),
                  });
                }
              }
            }}
            style={{
              transform: item.flipH ? 'scaleX(-1)' : undefined,
              filter: item.grayscale ? 'grayscale(100%)' : undefined,
            }}
            className="w-full h-full object-contain pointer-events-none select-none bg-black"
          />
        ) : !isInViewport ? (
          thumbnailPath ? (
            <img
              src={window.anilyzeAPI.getMediaUrl(thumbnailPath)}
              alt={item.title}
              draggable={false}
              className="w-full h-full object-contain pointer-events-none select-none bg-black"
            />
          ) : (
            <div className="w-full h-full bg-studio-surface/90 flex items-center justify-center text-[11px] text-studio-dim select-none pointer-events-none px-3 text-center truncate">
              {item.title}
            </div>
          )
        ) : (
        <video
          ref={videoRef}
          src={mediaUrl}
          preload={videoPreload}
          playsInline
          loop={item.loop && !isTrimmed}
          muted={item.muted}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (!Number.isFinite(v.duration) || v.duration <= 0) return;
            const { start, end } = getTrimBounds(v.duration);
            const span = Math.max(0.01, end - start);

            if (!item.isReversed && isPlaying && v.currentTime >= end - 0.02) {
              if (item.loop) {
                v.currentTime = start;
                setProgress(0);
              } else {
                v.pause();
                v.currentTime = end;
                setProgress(1);
                setIsPlaying(false);
              }
              return;
            }
            setProgress(Math.max(0, Math.min(1, (v.currentTime - start) / span)));
          }}
          onEnded={() => {
            const v = videoRef.current;
            if (item.loop && v) {
              const { start } = getTrimBounds(v.duration);
              v.currentTime = start;
              v.play().catch(() => setIsPlaying(false));
            } else {
              setIsPlaying(false);
            }
          }}
          onSeeked={() => {
            const v = videoRef.current;
            if (v && pendingScrubTimeRef.current !== null) {
              const nextT = pendingScrubTimeRef.current;
              pendingScrubTimeRef.current = null;
              v.currentTime = nextT;
            }
          }}
          onError={() => {
            setLoadError(true);
            markItemMissing(item.id, true);
          }}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (v.videoWidth > 0 && v.videoHeight > 0) {
              const naturalAspect = v.videoWidth / v.videoHeight;
              const currentAspect = item.displayWidth / item.displayHeight;
              if (Math.abs(naturalAspect - currentAspect) > 0.08) {
                updateBoardItem(item.id, {
                  width: v.videoWidth,
                  height: v.videoHeight,
                  durationSec: v.duration || item.durationSec,
                  displayHeight: Math.round(item.displayWidth / naturalAspect),
                });
              }
            }
            if ((item.trimStartSec ?? 0) > 0 && v.duration > 0) {
              v.currentTime = Math.min(item.trimStartSec ?? 0, v.duration);
            }
          }}
          className="w-full h-full object-contain pointer-events-none select-none bg-black"
        />
        )
      ) : (
        <div className="w-full h-full bg-studio-surface flex flex-col items-center justify-center p-4 text-center">
          <AlertTriangle className="w-7 h-7 text-red-400 mb-2" />
          <p className="text-xs font-medium text-studio-text truncate max-w-full">
            {item.title}
          </p>
          <p className="text-[11px] text-red-300/80 mt-0.5">
            Video file missing or unreadable
          </p>
          <button
            onClick={(e) => {
              e.stopPropagation();
              relocateBoardItem(item.id);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            className="mt-3 px-3 py-1 rounded text-xs font-medium bg-red-500/20 hover:bg-red-500/35 text-red-200 border border-red-500/40 transition-colors"
          >
            Relocate Video
          </button>
        </div>
      )}

      {/* Top Hover Header (crisp 1:1 pixels at any zoom) */}
      {screenW >= 140 && (
        <div
          className={`absolute top-0 left-0 right-0 px-2.5 py-1.5 bg-gradient-to-b from-black/85 via-black/45 to-transparent flex items-center justify-between gap-2 transition-opacity ${
            isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-medium text-white truncate drop-shadow">
              {item.title}
            </span>
            {showCardBadges && !isImage && (
              <>
                <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-black/60 text-studio-muted shrink-0">
                  {formatFps(item.detectedFps)}
                </span>
                {isTrimmed && (
                  <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-studio-accent/25 text-studio-accent shrink-0">
                    TRIM
                  </span>
                )}
              </>
            )}
          </div>

          <div
            className="flex items-center gap-1 shrink-0"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            {isImage ? (
              <>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    updateBoardItem(item.id, { flipH: !item.flipH });
                  }}
                  title="Flip Image Horizontal"
                  className={`p-1 rounded transition-colors ${
                    item.flipH
                      ? 'bg-studio-accent text-studio-bg'
                      : 'bg-black/60 text-white/80 hover:text-white'
                  }`}
                >
                  <FlipHorizontal2 className="w-3 h-3" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    updateBoardItem(item.id, { grayscale: !item.grayscale });
                  }}
                  title="Toggle Grayscale"
                  className={`p-1 rounded transition-colors ${
                    item.grayscale
                      ? 'bg-studio-accent text-studio-bg'
                      : 'bg-black/60 text-white/80 hover:text-white'
                  }`}
                >
                  <Contrast className="w-3 h-3" />
                </button>
              </>
            ) : (
              <button
                onClick={handleOpenStudy}
                title="Enter Study Mode"
                className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-studio-accent text-studio-bg hover:bg-studio-accentHover transition-colors"
              >
                <Maximize2 className="w-3 h-3" />
                <span>Study</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom Hover Playback Controls (Videos only) */}
      {!showMissingOverlay && !isImage && screenW >= 160 && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className={`absolute bottom-0 left-0 right-0 px-2.5 pb-2 pt-4 bg-gradient-to-t from-black/90 via-black/60 to-transparent transition-opacity ${
            isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {/* Live Drag-Scrub Bar mapped to trimmed range */}
          <div
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              e.stopPropagation();
              const barEl = e.currentTarget;
              const v = videoRef.current;
              if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;

              setIsPlaying(false);
              setIsScrubbing(true);
              v.pause();

              const seekFromClientX = (clientX: number) => {
                const rect = barEl.getBoundingClientRect();
                const ratio = Math.max(
                  0,
                  Math.min(1, (clientX - rect.left) / Math.max(1, rect.width))
                );
                const { start, end } = getTrimBounds(v.duration);
                const targetTime = start + ratio * (end - start);
                setProgress(ratio);
                if (v.seeking) {
                  pendingScrubTimeRef.current = targetTime;
                } else {
                  pendingScrubTimeRef.current = null;
                  v.currentTime = targetTime;
                }
              };

              seekFromClientX(e.clientX);

              const onMove = (ev: PointerEvent) => seekFromClientX(ev.clientX);
              const onUp = () => {
                setIsScrubbing(false);
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
              };
              window.addEventListener('pointermove', onMove);
              window.addEventListener('pointerup', onUp);
            }}
            className="relative w-full h-3 flex items-center mb-1 cursor-ew-resize group/scrub"
          >
            <div className="w-full h-1.5 group-hover/scrub:h-2 bg-white/20 rounded-full overflow-hidden transition-all">
              <div
                className="h-full bg-studio-accent"
                style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }}
              />
            </div>
            <div
              style={{ left: `${Math.min(100, Math.max(0, progress * 100))}%` }}
              className={`absolute -translate-x-1/2 rounded-full bg-white border border-studio-accent shadow pointer-events-none transition-transform ${
                isScrubbing
                  ? 'w-3 h-3 scale-110'
                  : 'w-2.5 h-2.5 opacity-0 group-hover/scrub:opacity-100'
              }`}
            />
          </div>

          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <button
                onClick={handleTogglePlay}
                title={isPlaying ? 'Pause' : 'Play'}
                className="p-1 rounded bg-white/15 hover:bg-white/25 text-white transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  updateBoardItem(item.id, { isReversed: !item.isReversed });
                }}
                title="Toggle Reverse Playback"
                className={`p-1 rounded transition-colors ${
                  item.isReversed
                    ? 'bg-studio-accent text-studio-bg'
                    : 'bg-white/10 hover:bg-white/20 text-white/85'
                }`}
              >
                <Rewind className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={handleCycleSpeed}
                title="Cycle Playback Speed (0.25x, 0.5x, 1x, 1.5x, 2x)"
                className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-mono text-white transition-colors"
              >
                {item.speed}x
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  updateBoardItem(item.id, { loop: !item.loop });
                }}
                title={item.loop ? 'Loop Enabled' : 'Loop Disabled'}
                className={`p-1 rounded transition-colors ${
                  item.loop
                    ? 'text-studio-accent bg-studio-accent/15'
                    : 'text-white/60 hover:text-white bg-white/10'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  updateBoardItem(item.id, { muted: !item.muted });
                }}
                title={item.muted ? 'Unmute' : 'Mute'}
                className={`p-1 rounded transition-colors ${
                  item.muted
                    ? 'text-white/60 hover:text-white bg-white/10'
                    : 'text-studio-accent bg-studio-accent/15'
                }`}
              >
                {item.muted ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invisible 4-edge & 4-corner aspect-ratio resize handles */}
      <div
        onPointerDown={handleResizePointerDown('n')}
        onDoubleClick={(e) => e.stopPropagation()}
        className="absolute top-0 left-2.5 right-2.5 h-1.5 cursor-ns-resize z-20"
      />
      <div
        onPointerDown={handleResizePointerDown('s')}
        onDoubleClick={(e) => e.stopPropagation()}
        className="absolute bottom-0 left-2.5 right-2.5 h-1.5 cursor-ns-resize z-20"
      />
      <div
        onPointerDown={handleResizePointerDown('w')}
        onDoubleClick={(e) => e.stopPropagation()}
        className="absolute left-0 top-2.5 bottom-2.5 w-1.5 cursor-ew-resize z-20"
      />
      <div
        onPointerDown={handleResizePointerDown('e')}
        onDoubleClick={(e) => e.stopPropagation()}
        className="absolute right-0 top-2.5 bottom-2.5 w-1.5 cursor-ew-resize z-20"
      />
      <div
        onPointerDown={handleResizePointerDown('nw')}
        onDoubleClick={(e) => e.stopPropagation()}
        className="absolute top-0 left-0 w-2.5 h-2.5 cursor-nwse-resize z-30"
      />
      <div
        onPointerDown={handleResizePointerDown('ne')}
        onDoubleClick={(e) => e.stopPropagation()}
        className="absolute top-0 right-0 w-2.5 h-2.5 cursor-nesw-resize z-30"
      />
      <div
        onPointerDown={handleResizePointerDown('sw')}
        onDoubleClick={(e) => e.stopPropagation()}
        className="absolute bottom-0 left-0 w-2.5 h-2.5 cursor-nesw-resize z-30"
      />
      <div
        onPointerDown={handleResizePointerDown('se')}
        onDoubleClick={(e) => e.stopPropagation()}
        className="absolute bottom-0 right-0 w-2.5 h-2.5 cursor-nwse-resize z-30"
      />
    </div>
  );
};

export const VideoCard = React.memo(VideoCardComponent);
