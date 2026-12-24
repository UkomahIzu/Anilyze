import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Film,
  Loader2,
  Maximize,
  Pause,
  Play,
  Rewind,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { StudyToolbar, type SavedCrop } from '@/components/StudyToolbar';
import { StudyViewport } from '@/components/StudyViewport';
import { Timeline } from '@/components/Timeline';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import {
  PLAYBACK_SPEEDS,
  type KeyframeMarker,
  type KeyframeMarkerType,
  type ViewportTransform,
} from '@/types/models';
import {
  clampFrame,
  frameToTime,
  getEffectiveFps,
  getLoopFrameBounds,
  getTotalFrames,
  stepFrameWithLoop,
  timeToFrame,
} from '@/utils/frameMath';
import { formatFps, generateId } from '@/utils/format';

const FPS_PRESETS = [12, 24, 30, 60] as const;

export const StudyView: React.FC = () => {
  const activeStudyTarget = useProjectStore((s) => s.activeStudyTarget);
  const items = useProjectStore((s) => s.items);
  const libraryStudyData = useProjectStore((s) => s.libraryStudyData);
  const closeStudy = useProjectStore((s) => s.closeStudy);
  const updateActiveStudyData = useProjectStore((s) => s.updateActiveStudyData);
  const upsertMarkerAtFrame = useProjectStore((s) => s.upsertMarkerAtFrame);
  const updateMarker = useProjectStore((s) => s.updateMarker);
  const moveMarkers = useProjectStore((s) => s.moveMarkers);
  const deleteMarkers = useProjectStore((s) => s.deleteMarkers);
  const studyUndoStack = useProjectStore((s) => s.studyUndoStack);
  const studyRedoStack = useProjectStore((s) => s.studyRedoStack);
  const pushStudyUndoSnapshot = useProjectStore((s) => s.pushStudyUndoSnapshot);
  const addStudyStroke = useProjectStore((s) => s.addStudyStroke);
  const clearStudyFrame = useProjectStore((s) => s.clearStudyFrame);
  const addStudyArc = useProjectStore((s) => s.addStudyArc);
  const updateStudyArc = useProjectStore((s) => s.updateStudyArc);
  const deleteStudyArc = useProjectStore((s) => s.deleteStudyArc);
  const undoStudyDrawing = useProjectStore((s) => s.undoStudyDrawing);
  const redoStudyDrawing = useProjectStore((s) => s.redoStudyDrawing);
  const createMotionTrack = useProjectStore((s) => s.createMotionTrack);
  const upsertMotionTrackPoint = useProjectStore((s) => s.upsertMotionTrackPoint);
  const deleteMotionTrack = useProjectStore((s) => s.deleteMotionTrack);

  const setMode = useUIStore((s) => s.setMode);
  const overlayMode = useUIStore((s) => s.overlayMode);
  const showToast = useUIStore((s) => s.showToast);
  const studyTool = useUIStore((s) => s.studyTool);
  const setStudyTool = useUIStore((s) => s.setStudyTool);
  const studyColor = useUIStore((s) => s.studyColor);
  const setStudyColor = useUIStore((s) => s.setStudyColor);
  const setStudyBrushSize = useUIStore((s) => s.setStudyBrushSize);
  const studyStepCadence = useUIStore((s) => s.studyStepCadence);
  const setStudyStepCadence = useUIStore((s) => s.setStudyStepCadence);
  const studyTrackAutoStep = useUIStore((s) => s.studyTrackAutoStep);
  const resetStudyVisualAids = useUIStore((s) => s.resetStudyVisualAids);
  const keybindings = useUIStore((s) => s.sceneSettings.keybindings);

  // Reactive StudyClipData for the active clip
  const study = useMemo(() => {
    if (!activeStudyTarget) return null;
    if (activeStudyTarget.boardItemId) {
      const found = items.find((i) => i.id === activeStudyTarget.boardItemId);
      if (found) return found.study;
    }
    const key = activeStudyTarget.videoId || activeStudyTarget.filePath;
    return libraryStudyData[key] ?? {
      fpsOverride: null,
      loopInFrame: null,
      loopOutFrame: null,
      playbackSpeed: 1,
      markers: [],
      markersVisible: true,
      strokes: [],
      arcs: [],
      onionSkin: { enabled: false, prevFrames: 2, nextFrames: 2, opacity: 0.35 },
    };
  }, [activeStudyTarget, items, libraryStudyData]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pendingSeekTimeRef = useRef<number | null>(null);

  const [durationSec, setDurationSec] = useState(
    activeStudyTarget?.durationSec || 0
  );
  const [videoDims, setVideoDims] = useState({
    width: activeStudyTarget?.width || 1280,
    height: activeStudyTarget?.height || 720,
  });
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isReversed, setIsReversed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [selectedMarkerIds, setSelectedMarkerIds] = useState<string[]>([]);
  const [viewportCamera, setViewportCamera] = useState<ViewportTransform>({
    x: 0,
    y: 0,
    zoom: 1,
  });
  const [selectedArcId, setSelectedArcId] = useState<string | null>(null);
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [savedCrops, setSavedCrops] = useState<SavedCrop[]>([]);
  const [spacePanning, setSpacePanning] = useState(false);
  const spaceUsedForPanRef = useRef(false);
  const [customFpsMode, setCustomFpsMode] = useState(false);
  const [customFpsDraft, setCustomFpsDraft] = useState('');

  // Optional Tier-2 FFmpeg cached reverse proxy
  const [reverseProxyPath, setReverseProxyPath] = useState<string | null>(null);
  const [buildingReverseProxy, setBuildingReverseProxy] = useState(false);

  const detectedFps = activeStudyTarget?.detectedFps || 24;
  const effectiveFps = getEffectiveFps(study?.fpsOverride, detectedFps);
  const totalFrames = getTotalFrames(durationSec, effectiveFps);
  const playbackSpeed = study?.playbackSpeed ?? 1;

  const useReverseProxyVideo = Boolean(isReversed && reverseProxyPath);
  const baseSourcePath = activeStudyTarget
    ? activeStudyTarget.proxyPath || activeStudyTarget.filePath
    : '';
  const activeVideoUrl = activeStudyTarget
    ? window.anilyzeAPI.getMediaUrl(
        useReverseProxyVideo && reverseProxyPath ? reverseProxyPath : baseSourcePath
      )
    : '';

  const handleBack = useCallback(() => {
    setIsPlaying(false);
    closeStudy();
    setMode('board');
  }, [closeStudy, setMode]);

  // Coalesced frame-accurate seek helper
  const seekToFrame = useCallback(
    (targetFrame: number) => {
      const clamped = clampFrame(targetFrame, totalFrames);
      setCurrentFrame(clamped);

      const v = videoRef.current;
      if (!v || !Number.isFinite(durationSec) || durationSec <= 0) return;

      const origTime = frameToTime(clamped, effectiveFps, durationSec);
      const mediaTime = useReverseProxyVideo
        ? Math.max(0, Math.min(durationSec, durationSec - origTime))
        : origTime;

      if (v.seeking) {
        pendingSeekTimeRef.current = mediaTime;
      } else {
        pendingSeekTimeRef.current = null;
        v.currentTime = mediaTime;
      }
    },
    [totalFrames, durationSec, effectiveFps, useReverseProxyVideo]
  );

  const stepFrames = useCallback(
    (delta: number) => {
      setIsPlaying(false);
      const next = stepFrameWithLoop(
        currentFrame,
        delta,
        totalFrames,
        study?.loopInFrame ?? null,
        study?.loopOutFrame ?? null,
        true
      );
      seekToFrame(next);
    },
    [currentFrame, totalFrames, study?.loopInFrame, study?.loopOutFrame, seekToFrame]
  );

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (next && study) {
        const { startFrame, endFrame } = getLoopFrameBounds(
          study.loopInFrame,
          study.loopOutFrame,
          totalFrames
        );
        if (!isReversed && (currentFrame < startFrame || currentFrame >= endFrame)) {
          seekToFrame(startFrame);
        } else if (
          isReversed &&
          (currentFrame <= startFrame || currentFrame > endFrame)
        ) {
          seekToFrame(endFrame);
        }
      }
      return next;
    });
  }, [study, totalFrames, isReversed, currentFrame, seekToFrame]);

  // Sync mute & playbackRate
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = muted;
    v.playbackRate = playbackSpeed;
  }, [muted, playbackSpeed, activeVideoUrl]);

  // Keep video synced to currentFrame when switching between normal & reverse proxy src
  useEffect(() => {
    const v = videoRef.current;
    if (!v || durationSec <= 0) return;
    const origTime = frameToTime(currentFrame, effectiveFps, durationSec);
    const mediaTime = useReverseProxyVideo
      ? Math.max(0, Math.min(durationSec, durationSec - origTime))
      : origTime;
    const onLoaded = () => {
      v.currentTime = mediaTime;
      if (isPlaying) {
        v.playbackRate = playbackSpeed;
        v.play().catch(() => setIsPlaying(false));
      }
    };
    if (v.readyState >= 1) {
      onLoaded();
    } else {
      v.addEventListener('loadedmetadata', onLoaded, { once: true });
      return () => v.removeEventListener('loadedmetadata', onLoaded);
    }
  }, [activeVideoUrl]);

  // Hybrid Playback Engine:
  // - Forward (or Tier-2 Reversed Proxy): native <video>.play() + 60Hz RAF frame sync & A-B loop wrap
  // - Tier-1 Reverse (no proxy): paused <video> + RAF frame-stepping accumulator
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !study) return;

    if (!isPlaying) {
      v.pause();
      return;
    }

    const { startFrame, endFrame } = getLoopFrameBounds(
      study.loopInFrame,
      study.loopOutFrame,
      totalFrames
    );
    const startTime = frameToTime(startFrame, effectiveFps, durationSec);
    const endTime = frameToTime(endFrame, effectiveFps, durationSec);

    // Stepped Cadence Playback (On 2s / On 3s): hold every 2nd or 3rd frame cleanly!
    if (studyStepCadence > 1) {
      v.pause();
      let rafId = 0;
      let lastTs = performance.now();
      let accumulator = 0;
      let activeFrame = currentFrame;
      const stepIntervalSec =
        studyStepCadence / Math.max(1, effectiveFps * playbackSpeed);

      const tickStepped = (now: number) => {
        const dt = Math.min(0.15, (now - lastTs) / 1000);
        lastTs = now;
        accumulator += dt;

        if (accumulator >= stepIntervalSec) {
          const steps = Math.max(1, Math.floor(accumulator / stepIntervalSec));
          accumulator -= steps * stepIntervalSec;

          const dir = isReversed ? -1 : 1;
          activeFrame = stepFrameWithLoop(
            activeFrame,
            dir * steps * studyStepCadence,
            totalFrames,
            study.loopInFrame,
            study.loopOutFrame,
            true
          );
          setCurrentFrame(activeFrame);

          if (v.readyState >= 2 && durationSec > 0 && !v.seeking) {
            const origTime = frameToTime(activeFrame, effectiveFps, durationSec);
            v.currentTime = useReverseProxyVideo
              ? Math.max(0, Math.min(durationSec, durationSec - origTime))
              : origTime;
          }
        }

        rafId = requestAnimationFrame(tickStepped);
      };

      rafId = requestAnimationFrame(tickStepped);
      return () => cancelAnimationFrame(rafId);
    }

    // Native playback path (Forward OR Tier-2 Cached Reverse Proxy on 1s)
    if (!isReversed || useReverseProxyVideo) {
      v.playbackRate = playbackSpeed;
      v.play().catch(() => setIsPlaying(false));

      let rafId = 0;
      const tick = () => {
        if (v.readyState >= 2 && durationSec > 0) {
          const origTime = useReverseProxyVideo
            ? Math.max(0, durationSec - v.currentTime)
            : v.currentTime;
          const frame = clampFrame(timeToFrame(origTime, effectiveFps), totalFrames);
          setCurrentFrame(frame);

          if (!useReverseProxyVideo) {
            if (origTime >= endTime - 0.004 || frame >= endFrame) {
              v.currentTime = startTime;
              setCurrentFrame(startFrame);
            }
          } else {
            // In reverse proxy, moving forward in proxy moves backward in original time
            if (origTime <= startTime + 0.004 || frame <= startFrame) {
              v.currentTime = Math.max(0, durationSec - endTime);
              setCurrentFrame(endFrame);
            }
          }
        }
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(rafId);
    }

    // Tier-1 Instant Reverse Playback: RAF frame-stepping backward
    v.pause();
    let rafId = 0;
    let lastTs = performance.now();
    let virtualTime = frameToTime(currentFrame, effectiveFps, durationSec);

    const stepReverse = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      if (v.readyState >= 2 && durationSec > 0) {
        virtualTime -= dt * playbackSpeed;
        if (virtualTime <= startTime) {
          virtualTime = endTime;
        }
        const nextFrame = clampFrame(
          timeToFrame(virtualTime, effectiveFps),
          totalFrames
        );
        setCurrentFrame(nextFrame);

        if (!v.seeking) {
          v.currentTime = frameToTime(nextFrame, effectiveFps, durationSec);
        }
      }
      rafId = requestAnimationFrame(stepReverse);
    };

    rafId = requestAnimationFrame(stepReverse);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPlaying,
    isReversed,
    useReverseProxyVideo,
    playbackSpeed,
    effectiveFps,
    durationSec,
    totalFrames,
    study?.loopInFrame,
    study?.loopOutFrame,
    studyStepCadence,
  ]);

  // Marker actions
  const handleDropMarker = useCallback(
    (type: KeyframeMarkerType) => {
      const marker = upsertMarkerAtFrame(currentFrame, type);
      setSelectedMarkerIds([marker.id]);
    },
    [currentFrame, upsertMarkerAtFrame]
  );

  const handleJumpMarker = useCallback(
    (direction: 'prev' | 'next') => {
      if (!study || study.markers.length === 0) return;
      const sorted = [...study.markers].sort((a, b) => a.frame - b.frame);
      let target: KeyframeMarker | undefined;

      if (direction === 'prev') {
        for (let i = sorted.length - 1; i >= 0; i--) {
          if (sorted[i].frame < currentFrame) {
            target = sorted[i];
            break;
          }
        }
        if (!target) target = sorted[sorted.length - 1];
      } else {
        target = sorted.find((m) => m.frame > currentFrame) ?? sorted[0];
      }

      if (target) {
        setIsPlaying(false);
        setSelectedMarkerIds([target.id]);
        seekToFrame(target.frame);
      }
    },
    [study, currentFrame, seekToFrame]
  );

  // Study Mode Keyboard Shortcuts (PRD Section 4)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const isTyping =
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        (el instanceof HTMLElement && el.isContentEditable);

      if (e.key === 'Escape') {
        e.preventDefault();
        if (isTyping && el instanceof HTMLElement) {
          el.blur();
        } else {
          handleBack();
        }
        return;
      }

      if (isTyping) return;

      // Undo / Redo drawing & arc edits
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redoStudyDrawing();
        else undoStudyDrawing();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redoStudyDrawing();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) {
          spaceUsedForPanRef.current = false;
          setSpacePanning(true);
        }
      } else if (e.key === 'ArrowLeft' || e.key === ',') {
        e.preventDefault();
        stepFrames(e.shiftKey ? -5 * studyStepCadence : -studyStepCadence);
      } else if (e.key === 'ArrowRight' || e.key === '.') {
        e.preventDefault();
        stepFrames(e.shiftKey ? 5 * studyStepCadence : studyStepCadence);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleJumpMarker('prev');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleJumpMarker('next');
      } else if (e.key.toLowerCase() === keybindings.loopIn) {
        e.preventDefault();
        const maxFrame = Math.max(0, totalFrames - 1);
        const outBound = study?.loopOutFrame ?? maxFrame;
        updateActiveStudyData((prev) => ({
          ...prev,
          loopInFrame: Math.min(currentFrame, Math.max(0, outBound - 1)),
        }));
      } else if (e.key.toLowerCase() === keybindings.loopOut) {
        e.preventDefault();
        const maxFrame = Math.max(0, totalFrames - 1);
        const inBound = study?.loopInFrame ?? 0;
        updateActiveStudyData((prev) => ({
          ...prev,
          loopOutFrame: Math.max(currentFrame, Math.min(maxFrame, inBound + 1)),
        }));
      } else if (e.key.toLowerCase() === keybindings.selectTool) {
        setStudyTool('view');
      } else if (e.key.toLowerCase() === keybindings.drawTool) {
        setStudyTool('brush');
      } else if (e.key.toLowerCase() === keybindings.eraserTool) {
        setStudyTool('eraser');
      } else if (e.key.toLowerCase() === keybindings.arcTool) {
        setStudyTool('arc');
      } else if (e.key.toLowerCase() === 't') {
        setStudyTool('track');
      } else if (e.key.toLowerCase() === keybindings.markerKey) {
        e.preventDefault();
        handleDropMarker('key');
      } else if (e.key.toLowerCase() === keybindings.markerExtreme) {
        e.preventDefault();
        handleDropMarker('extreme');
      } else if (e.key.toLowerCase() === keybindings.markerBreakdown) {
        e.preventDefault();
        handleDropMarker('breakdown');
      } else if (e.key.toLowerCase() === keybindings.markerHold) {
        e.preventDefault();
        handleDropMarker('hold');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePanning(false);
        const el = document.activeElement;
        const isTyping =
          el instanceof HTMLInputElement ||
          el instanceof HTMLTextAreaElement ||
          (el instanceof HTMLElement && el.isContentEditable);
        if (!isTyping && !spaceUsedForPanRef.current) {
          togglePlay();
        }
        spaceUsedForPanRef.current = false;
      }
    };

    const onBlur = () => {
      setSpacePanning(false);
      spaceUsedForPanRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    handleBack,
    togglePlay,
    stepFrames,
    handleJumpMarker,
    handleDropMarker,
    currentFrame,
    totalFrames,
    study?.loopInFrame,
    study?.loopOutFrame,
    updateActiveStudyData,
    undoStudyDrawing,
    redoStudyDrawing,
    setStudyTool,
    keybindings,
    studyStepCadence,
  ]);

  const handleBuildReverseProxy = async () => {
    if (!activeStudyTarget || buildingReverseProxy) return;
    setBuildingReverseProxy(true);
    try {
      const cacheId =
        activeStudyTarget.videoId ||
        activeStudyTarget.boardItemId ||
        'study_clip';
      const revPath = await window.anilyzeAPI.buildReverseProxy(
        cacheId,
        activeStudyTarget.filePath
      );
      if (revPath) {
        setReverseProxyPath(revPath);
        setIsReversed(true);
        showToast('Smooth reverse proxy ready', 'success');
      } else {
        showToast('Could not generate reverse proxy', 'error');
      }
    } finally {
      setBuildingReverseProxy(false);
    }
  };

  if (!activeStudyTarget || !study) {
    return (
      <div className="flex-1 h-full bg-studio-bg flex items-center justify-center">
        <button
          onClick={handleBack}
          className="px-4 py-2 rounded bg-studio-panel border border-studio-border text-xs text-studio-text"
        >
          Back to Reference Board
        </button>
      </div>
    );
  }

  const markerAtCurrentFrame = study.markersVisible
    ? study.markers.find((m) => m.frame === currentFrame) ?? null
    : null;

  return (
    <div className="flex-1 h-full bg-[#0e0f12] flex flex-col min-w-0 overflow-hidden">
      {/* Study Mode Top Header */}
      {!overlayMode && (
        <div className="h-11 px-3 bg-studio-surface border-b border-studio-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={handleBack}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-studio-panel hover:bg-studio-elevated border border-studio-border text-studio-text transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Board</span>
              <span className="text-[10px] font-mono text-studio-dim ml-0.5">
                Esc
              </span>
            </button>

            <div className="flex items-center gap-1.5 min-w-0">
              <Film className="w-4 h-4 text-studio-accent shrink-0" />
              <span className="text-xs font-semibold text-studio-text truncate">
                {activeStudyTarget.title}
              </span>
              <span className="text-[10px] font-mono text-studio-dim hidden sm:inline shrink-0">
                {activeStudyTarget.width}×{activeStudyTarget.height}
              </span>
            </div>
          </div>

          {/* Right: Frame Counter + Detected FPS + Manual FPS Override + Fullscreen */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Frame Counter */}
            <div className="px-2.5 py-1 rounded bg-studio-bg border border-studio-border text-xs font-mono">
              <span className="text-studio-dim mr-1">Frame</span>
              <span className="text-studio-accent font-semibold">
                {currentFrame}
              </span>
              <span className="text-studio-dim"> / {Math.max(0, totalFrames - 1)}</span>
            </div>

            {/* FPS Selector + Custom FPS Input */}
            <div className="flex items-center gap-1 bg-studio-panel border border-studio-border rounded px-2 py-0.5 text-[11px]">
              <span className="text-studio-dim text-[10px]">FPS</span>
              <select
                value={
                  customFpsMode ||
                  (study.fpsOverride !== null &&
                    !(FPS_PRESETS as readonly number[]).includes(study.fpsOverride))
                    ? 'custom'
                    : study.fpsOverride === null
                    ? 'auto'
                    : String(study.fpsOverride)
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'custom') {
                    setCustomFpsMode(true);
                    setCustomFpsDraft(String(effectiveFps));
                    return;
                  }
                  setCustomFpsMode(false);
                  updateActiveStudyData((prev) => ({
                    ...prev,
                    fpsOverride: val === 'auto' ? null : Number(val),
                  }));
                }}
                className="bg-transparent text-studio-text font-mono text-[11px] outline-none cursor-pointer"
                title="Override playback & stepping FPS"
              >
                <option value="auto" className="bg-studio-panel">
                  Auto ({formatFps(detectedFps).replace(' fps', '')})
                </option>
                {FPS_PRESETS.map((preset) => (
                  <option key={preset} value={preset} className="bg-studio-panel">
                    {preset} fps
                  </option>
                ))}
                <option value="custom" className="bg-studio-panel">
                  Custom...
                </option>
              </select>

              {(customFpsMode ||
                (study.fpsOverride !== null &&
                  !(FPS_PRESETS as readonly number[]).includes(
                    study.fpsOverride
                  ))) && (
                <input
                  type="number"
                  min={1}
                  max={240}
                  step="any"
                  value={customFpsDraft || String(study.fpsOverride ?? effectiveFps)}
                  onChange={(e) => {
                    setCustomFpsDraft(e.target.value);
                    const n = parseFloat(e.target.value);
                    if (Number.isFinite(n) && n >= 1 && n <= 240) {
                      updateActiveStudyData((prev) => ({
                        ...prev,
                        fpsOverride: Math.round(n * 1000) / 1000,
                      }));
                    }
                  }}
                  className="w-14 bg-studio-bg border border-studio-accent rounded px-1 py-0.5 text-[11px] font-mono text-studio-text outline-none"
                  title="Enter custom FPS (1–240, e.g. 15 or 23.976)"
                />
              )}
            </div>

            <button
              onClick={() => window.anilyzeAPI.toggleFullscreen()}
              title="Toggle Fullscreen (F11)"
              className="p-1.5 rounded bg-studio-panel hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text transition-colors"
            >
              <Maximize className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Phase 3 Drawing & Visual Study Aids Toolbar */}
      {!overlayMode && (
        <StudyToolbar
          onionSkin={study.onionSkin}
          canUndo={studyUndoStack.length > 0}
          canRedo={studyRedoStack.length > 0}
          selectedArcId={selectedArcId}
          tracks={study.tracks || []}
          activeTrackId={activeTrackId ?? study.tracks?.[0]?.id ?? null}
          savedCrops={savedCrops}
          onSelectTrack={(id) => setActiveTrackId(id)}
          onCreateTrack={() => {
            const count = (study.tracks?.length ?? 0) + 1;
            const t = createMotionTrack(`Track ${count}`, studyColor);
            setActiveTrackId(t.id);
          }}
          onDeleteTrack={(id) => {
            deleteMotionTrack(id);
            if (activeTrackId === id) setActiveTrackId(null);
          }}
          onSaveCrop={() => {
            const nextNum = savedCrops.length + 1;
            setSavedCrops((prev) => [
              ...prev,
              {
                id: generateId('crop'),
                label: `Crop ${nextNum}`,
                camera: { ...viewportCamera },
              },
            ]);
            showToast(`Saved viewport bookmark (Crop ${nextNum})`, 'info');
          }}
          onApplyCrop={(cam) => setViewportCamera({ ...cam })}
          onDeleteCrop={(id) =>
            setSavedCrops((prev) => prev.filter((c) => c.id !== id))
          }
          onUpdateOnionSkin={(patch) =>
            updateActiveStudyData((prev) => ({
              ...prev,
              onionSkin: { ...prev.onionSkin, ...patch },
            }))
          }
          onUndo={undoStudyDrawing}
          onRedo={redoStudyDrawing}
          onClearFrame={() => clearStudyFrame(currentFrame)}
          onDeleteSelectedArc={() => {
            if (!selectedArcId) return;
            deleteStudyArc(selectedArcId);
            setSelectedArcId(null);
          }}
          onColorChange={(nextColor) => {
            setStudyColor(nextColor);
            if (studyTool === 'arc' && selectedArcId) {
              updateStudyArc(
                selectedArcId,
                (arc) => ({ ...arc, color: nextColor }),
                true
              );
            }
          }}
          onSizeChange={(nextSize) => {
            setStudyBrushSize(nextSize);
            if (studyTool === 'arc' && selectedArcId) {
              updateStudyArc(
                selectedArcId,
                (arc) => ({ ...arc, strokeWidth: nextSize }),
                false
              );
            }
          }}
          onResetViewport={() => {
            setViewportCamera({ x: 0, y: 0, zoom: 1 });
            resetStudyVisualAids();
          }}
        />
      )}

      {/* Synced Video + Grid + Grease Pencil + Arc Pen Viewport */}
      <StudyViewport
        videoRef={videoRef}
        videoUrl={activeVideoUrl}
        videoWidth={videoDims.width}
        videoHeight={videoDims.height}
        durationSec={durationSec}
        fps={effectiveFps}
        totalFrames={totalFrames}
        muted={muted}
        currentFrame={currentFrame}
        study={study}
        markerAtCurrentFrame={markerAtCurrentFrame}
        camera={viewportCamera}
        selectedArcId={selectedArcId}
        onCameraChange={(cam) => {
          if (spacePanning) spaceUsedForPanRef.current = true;
          setViewportCamera(cam);
        }}
        onVideoClick={togglePlay}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (Number.isFinite(v.duration) && v.duration > 0) {
            setDurationSec(v.duration);
          }
          if (v.videoWidth > 0 && v.videoHeight > 0) {
            setVideoDims({ width: v.videoWidth, height: v.videoHeight });
          }
        }}
        onSeeked={() => {
          const v = videoRef.current;
          if (v && pendingSeekTimeRef.current !== null) {
            const nextTime = pendingSeekTimeRef.current;
            pendingSeekTimeRef.current = null;
            v.currentTime = nextTime;
          }
        }}
        onAddStroke={addStudyStroke}
        onSelectArc={setSelectedArcId}
        onAddArc={addStudyArc}
        onUpdateArc={updateStudyArc}
        onPushUndoSnapshot={pushStudyUndoSnapshot}
        onDeleteArc={deleteStudyArc}
        activeTrackId={activeTrackId ?? study.tracks?.[0]?.id ?? null}
        onTrackClick={(normX, normY) => {
          let tid = activeTrackId ?? study.tracks?.[0]?.id ?? null;
          if (!tid) {
            const created = createMotionTrack('Track 1', studyColor);
            tid = created.id;
            setActiveTrackId(tid);
          }
          upsertMotionTrackPoint(tid, currentFrame, normX, normY);
          if (studyTrackAutoStep) {
            stepFrames(studyStepCadence);
          }
        }}
        spacePanning={spacePanning}
      />

      {/* Transport Controls Strip */}
      <div className="px-4 py-2 bg-studio-surface border-t border-studio-border flex flex-wrap items-center justify-between gap-3 shrink-0">
        {/* Left: Reverse + Optional Reverse Proxy */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setIsReversed((prev) => !prev)}
            title="Toggle Reverse Playback"
            className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
              isReversed
                ? 'bg-studio-accent text-studio-bg border-studio-accent'
                : 'bg-studio-panel hover:bg-studio-elevated text-studio-muted hover:text-studio-text border-studio-border'
            }`}
          >
            <Rewind className="w-3.5 h-3.5" />
            <span>Reverse</span>
          </button>

          {!reverseProxyPath ? (
            <button
              onClick={handleBuildReverseProxy}
              disabled={buildingReverseProxy}
              title="Generate a cached FFmpeg intra-frame reversed MP4 for silky-smooth reverse playback"
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-studio-panel hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text disabled:opacity-50 transition-colors"
            >
              {buildingReverseProxy ? (
                <Loader2 className="w-3 h-3 animate-spin text-studio-accent" />
              ) : (
                <Sparkles className="w-3 h-3 text-studio-accent" />
              )}
              <span>
                {buildingReverseProxy ? 'Building Rev Proxy...' : 'Smooth Rev Proxy'}
              </span>
            </button>
          ) : (
            <span className="px-2 py-1 rounded text-[10px] font-mono bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
              Smooth Rev Ready
            </span>
          )}
        </div>

        {/* Center: Frame Stepping & Play/Pause + On 1s/2s/3s Cadence */}
        <div className="flex items-center gap-1">
          <div
            className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5 mr-1.5 text-[10px] font-mono"
            title="Frame step cadence (On 1s, On 2s, On 3s)"
          >
            {([1, 2, 3] as const).map((cad) => (
              <button
                key={cad}
                onClick={() => setStudyStepCadence(cad)}
                className={`px-1.5 py-0.5 rounded transition-colors ${
                  studyStepCadence === cad
                    ? 'bg-studio-accent text-studio-bg font-semibold'
                    : 'text-studio-muted hover:text-studio-text'
                }`}
              >
                {cad}s
              </button>
            ))}
          </div>

          <button
            onClick={() => stepFrames(-5 * studyStepCadence)}
            title={`Step -${5 * studyStepCadence} frames (Shift+Left)`}
            className="p-1.5 rounded bg-studio-panel hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text transition-colors"
          >
            <ChevronFirst className="w-4 h-4" />
          </button>
          <button
            onClick={() => stepFrames(-studyStepCadence)}
            title={`Step -${studyStepCadence} frame(s) (Left / ,)`}
            className="p-1.5 rounded bg-studio-panel hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            onClick={togglePlay}
            title="Play / Pause (Space)"
            className="mx-1 px-4 py-1.5 rounded-md bg-studio-accent hover:bg-studio-accentHover text-studio-bg font-semibold flex items-center gap-1.5 text-xs transition-colors shadow"
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            onClick={() => stepFrames(studyStepCadence)}
            title={`Step +${studyStepCadence} frame(s) (Right / .)`}
            className="p-1.5 rounded bg-studio-panel hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => stepFrames(5 * studyStepCadence)}
            title={`Step +${5 * studyStepCadence} frames (Shift+Right)`}
            className="p-1.5 rounded bg-studio-panel hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text transition-colors"
          >
            <ChevronLast className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Speed Presets + Mute */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5">
            {PLAYBACK_SPEEDS.map((spd) => (
              <button
                key={spd}
                onClick={() =>
                  updateActiveStudyData((prev) => ({
                    ...prev,
                    playbackSpeed: spd,
                  }))
                }
                className={`px-1.5 py-0.5 rounded text-[11px] font-mono transition-colors ${
                  playbackSpeed === spd
                    ? 'bg-studio-accent text-studio-bg font-semibold'
                    : 'text-studio-muted hover:text-studio-text'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            onClick={() => setMuted((prev) => !prev)}
            title={muted ? 'Unmute' : 'Mute'}
            className="p-1.5 rounded bg-studio-panel hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text transition-colors"
          >
            {muted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4 text-studio-accent" />
            )}
          </button>
        </div>
      </div>

      {/* Blender-Style Keyframe Timeline */}
      <Timeline
        currentFrame={currentFrame}
        totalFrames={totalFrames}
        fps={effectiveFps}
        loopInFrame={study.loopInFrame}
        loopOutFrame={study.loopOutFrame}
        markers={study.markers}
        markersVisible={study.markersVisible}
        selectedMarkerIds={selectedMarkerIds}
        onSeekFrame={(frame) => {
          setIsPlaying(false);
          seekToFrame(frame);
        }}
        onSetLoopIn={(frame) =>
          updateActiveStudyData((prev) => ({ ...prev, loopInFrame: frame }))
        }
        onSetLoopOut={(frame) =>
          updateActiveStudyData((prev) => ({ ...prev, loopOutFrame: frame }))
        }
        onClearLoop={() =>
          updateActiveStudyData((prev) => ({
            ...prev,
            loopInFrame: null,
            loopOutFrame: null,
          }))
        }
        onDropMarker={handleDropMarker}
        onSelectMarkers={setSelectedMarkerIds}
        onUpdateMarker={(markerId, patch) => updateMarker(markerId, patch)}
        onMoveMarkers={moveMarkers}
        onDeleteMarkers={deleteMarkers}
        onToggleMarkersVisible={() =>
          updateActiveStudyData((prev) => ({
            ...prev,
            markersVisible: !prev.markersVisible,
          }))
        }
        onJumpMarker={handleJumpMarker}
      />
    </div>
  );
};
