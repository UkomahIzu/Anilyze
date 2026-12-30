import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Film,
  FolderOpen,
  Loader2,
  Maximize,
  Monitor,
  Pause,
  Play,
  Rewind,
  Smartphone,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LIBRARY_DRAG_MIME } from '@/components/LibrarySidebar';
import { StudyToolbar, type SavedCrop } from '@/components/StudyToolbar';
import { StudyViewport } from '@/components/StudyViewport';
import { Timeline } from '@/components/Timeline';
import { useLibraryStore } from '@/store/libraryStore';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import {
  PLAYBACK_SPEEDS,
  type KeyframeMarker,
  type KeyframeMarkerType,
  type LibraryVideoItem,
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
import {
  formatFps,
  generateId,
  getFileNameWithoutExt,
  isSupportedVideoPath,
} from '@/utils/format';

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

  const [rawDurationSec, setRawDurationSec] = useState(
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
  const [layoutPreference, setLayoutPreference] = useState<
    'auto' | 'landscape' | 'portrait'
  >('auto');
  const [portraitPanelWidth, setPortraitPanelWidth] = useState(440);

  // Toggleable Side-by-Side Comparison Mode (Reference vs Playblast)
  const libraryVideos = useLibraryStore((s) => s.videos);
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [compareFilePath, setCompareFilePath] = useState<string>('');
  const [compareTitle, setCompareTitle] = useState<string>('');
  const [compareFrameOffset, setCompareFrameOffset] = useState(0);
  const [compareDuration, setCompareDuration] = useState(0);
  const [compareTrimStart, setCompareTrimStart] = useState(0);
  const [compareTrimEnd, setCompareTrimEnd] = useState<number | null>(null);
  const [compareDragOver, setCompareDragOver] = useState(false);
  const compareVideoRef = useRef<HTMLVideoElement | null>(null);
  const comparePendingSeekRef = useRef<number | null>(null);

  const handleLoadCompareFile = async () => {
    const paths = await window.anilyzeAPI.openVideoDialog();
    if (paths.length > 0) {
      setCompareFilePath(paths[0]);
      setCompareTitle(getFileNameWithoutExt(paths[0]));
      setCompareFrameOffset(0);
      setCompareDuration(0);
      setCompareTrimStart(0);
      setCompareTrimEnd(null);
    }
  };

  const handleClearCompareVideo = () => {
    setCompareFilePath('');
    setCompareTitle('');
    setCompareFrameOffset(0);
    setCompareDuration(0);
    setCompareTrimStart(0);
    setCompareTrimEnd(null);
    comparePendingSeekRef.current = null;
  };

  const handleCompareDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCompareDragOver(false);

    // 1. Check if dragged from Library Sidebar
    const libJson = e.dataTransfer.getData(LIBRARY_DRAG_MIME);
    if (libJson) {
      try {
        const video = JSON.parse(libJson) as LibraryVideoItem;
        if (video?.filePath) {
          setCompareFilePath(video.proxyPath || video.filePath);
          setCompareTitle(video.title || getFileNameWithoutExt(video.filePath));
          setCompareFrameOffset(0);
          setCompareDuration(0);
          setCompareTrimStart(video.trimStartSec ?? 0);
          setCompareTrimEnd(video.trimEndSec ?? null);
          return;
        }
      } catch {
        // Ignore malformed drag data
      }
    }

    // 2. Check if dragged from Windows Explorer
    const files = Array.from(e.dataTransfer.files);
    for (const f of files) {
      const filePath = window.anilyzeAPI.getPathForFile(f);
      if (filePath && isSupportedVideoPath(filePath)) {
        setCompareFilePath(filePath);
        setCompareTitle(getFileNameWithoutExt(filePath));
        setCompareFrameOffset(0);
        setCompareDuration(0);
        setCompareTrimStart(0);
        setCompareTrimEnd(null);
        return;
      }
    }
  };

  const isPortraitVideo = videoDims.height > videoDims.width;
  const isPortraitLayout =
    layoutPreference === 'portrait' ||
    (layoutPreference === 'auto' && isPortraitVideo);

  const handleResizePortraitPanel = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startW = portraitPanelWidth;
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(
        320,
        Math.min(Math.round(window.innerWidth * 0.65), startW - (ev.clientX - startX))
      );
      setPortraitPanelWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Optional Tier-2 FFmpeg cached reverse proxy
  const [reverseProxyPath, setReverseProxyPath] = useState<string | null>(null);
  const [buildingReverseProxy, setBuildingReverseProxy] = useState(false);

  const detectedFps = activeStudyTarget?.detectedFps || 24;
  const effectiveFps = getEffectiveFps(study?.fpsOverride, detectedFps);

  // Respect trimmed clip bounds (frame 0 = trimStartSec, last frame = trimEndSec)
  const trimStartSec = Math.max(
    0,
    Math.min(
      activeStudyTarget?.trimStartSec ?? 0,
      rawDurationSec > 0
        ? Math.max(0, rawDurationSec - 0.05)
        : activeStudyTarget?.trimStartSec ?? 0
    )
  );
  const trimEndSec =
    activeStudyTarget?.trimEndSec != null &&
    activeStudyTarget.trimEndSec > trimStartSec
      ? rawDurationSec > 0
        ? Math.min(activeStudyTarget.trimEndSec, rawDurationSec)
        : activeStudyTarget.trimEndSec
      : rawDurationSec;
  const durationSec = Math.max(0, trimEndSec - trimStartSec);
  const totalFrames = getTotalFrames(durationSec, effectiveFps);

  // Sync comparison video frame-for-frame with master Study Mode playhead (respecting trim bounds)
  useEffect(() => {
    if (!compareEnabled || !compareFilePath) return;
    const cv = compareVideoRef.current;
    if (!cv || compareDuration <= 0) return;

    const cStart = Math.max(
      0,
      Math.min(compareTrimStart, Math.max(0, compareDuration - 0.05))
    );
    const cEnd =
      compareTrimEnd != null && compareTrimEnd > cStart
        ? Math.min(compareTrimEnd, compareDuration)
        : compareDuration;
    const cSpan = Math.max(0.01, cEnd - cStart);

    const targetFrame = Math.max(0, currentFrame + compareFrameOffset);
    const targetTime = cStart + frameToTime(targetFrame, effectiveFps, cSpan);

    if (cv.seeking) {
      comparePendingSeekRef.current = targetTime;
    } else {
      comparePendingSeekRef.current = null;
      if (Math.abs(cv.currentTime - targetTime) > 0.004) {
        cv.currentTime = targetTime;
      }
    }
  }, [
    compareEnabled,
    compareFilePath,
    currentFrame,
    compareFrameOffset,
    effectiveFps,
    compareDuration,
    compareTrimStart,
    compareTrimEnd,
  ]);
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

  // Coalesced frame-accurate seek helper (mapped into trimStartSec..trimEndSec)
  const seekToFrame = useCallback(
    (targetFrame: number) => {
      const clamped = clampFrame(targetFrame, totalFrames);
      setCurrentFrame(clamped);

      const v = videoRef.current;
      if (!v || !Number.isFinite(durationSec) || durationSec <= 0) return;

      const relTime = frameToTime(clamped, effectiveFps, durationSec);
      const sourceTime = trimStartSec + relTime;
      const mediaTime = useReverseProxyVideo
        ? Math.max(0, Math.min(rawDurationSec, rawDurationSec - sourceTime))
        : sourceTime;

      if (v.seeking) {
        pendingSeekTimeRef.current = mediaTime;
      } else {
        pendingSeekTimeRef.current = null;
        v.currentTime = mediaTime;
      }
    },
    [
      totalFrames,
      durationSec,
      rawDurationSec,
      trimStartSec,
      effectiveFps,
      useReverseProxyVideo,
    ]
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
    const relTime = frameToTime(currentFrame, effectiveFps, durationSec);
    const sourceTime = trimStartSec + relTime;
    const mediaTime = useReverseProxyVideo
      ? Math.max(0, Math.min(rawDurationSec, rawDurationSec - sourceTime))
      : sourceTime;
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
            const relTime = frameToTime(activeFrame, effectiveFps, durationSec);
            const sourceTime = trimStartSec + relTime;
            v.currentTime = useReverseProxyVideo
              ? Math.max(0, Math.min(rawDurationSec, rawDurationSec - sourceTime))
              : sourceTime;
          }
        }

        rafId = requestAnimationFrame(tickStepped);
      };

      rafId = requestAnimationFrame(tickStepped);
      return () => cancelAnimationFrame(rafId);
    }

    const startSourceTime = trimStartSec + startTime;
    const endSourceTime = trimStartSec + endTime;

    // Native playback path (Forward OR Tier-2 Cached Reverse Proxy on 1s)
    if (!isReversed || useReverseProxyVideo) {
      if (!useReverseProxyVideo) {
        if (v.currentTime < startSourceTime - 0.01 || v.currentTime >= endSourceTime - 0.01) {
          v.currentTime = startSourceTime;
        }
      } else {
        const curSource = Math.max(0, rawDurationSec - v.currentTime);
        if (curSource <= startSourceTime + 0.01 || curSource > endSourceTime + 0.01) {
          v.currentTime = Math.max(0, rawDurationSec - endSourceTime);
        }
      }

      v.playbackRate = playbackSpeed;
      v.play().catch(() => setIsPlaying(false));

      let rafId = 0;
      const tick = () => {
        if (v.readyState >= 2 && durationSec > 0) {
          const sourceTime = useReverseProxyVideo
            ? Math.max(0, rawDurationSec - v.currentTime)
            : v.currentTime;
          const relTime = Math.max(
            0,
            Math.min(durationSec, sourceTime - trimStartSec)
          );
          const frame = clampFrame(
            timeToFrame(relTime, effectiveFps),
            totalFrames
          );
          setCurrentFrame(frame);

          if (!useReverseProxyVideo) {
            if (sourceTime >= endSourceTime - 0.004 || frame >= endFrame) {
              v.currentTime = startSourceTime;
              setCurrentFrame(startFrame);
            }
          } else {
            // In reverse proxy, moving forward in proxy moves backward in original time
            if (sourceTime <= startSourceTime + 0.004 || frame <= startFrame) {
              v.currentTime = Math.max(0, rawDurationSec - endSourceTime);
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
          v.currentTime =
            trimStartSec + frameToTime(nextFrame, effectiveFps, durationSec);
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
    rawDurationSec,
    trimStartSec,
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
    const isModalOpen = () => {
      const ui = useUIStore.getState();
      return Boolean(
        ui.sceneSettingsOpen ||
          ui.pendingUnsavedAction ||
          ui.editingBoardItemId ||
          ui.importQueue.length > 0
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isModalOpen()) return;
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
      if (isModalOpen()) return;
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

  const toolbarEl = !overlayMode && (
    <StudyToolbar
      compact={isPortraitLayout}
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
  );

  const viewportEl = (
    <StudyViewport
      videoRef={videoRef}
      videoUrl={activeVideoUrl}
      videoWidth={videoDims.width}
      videoHeight={videoDims.height}
      durationSec={durationSec}
      trimStartSec={trimStartSec}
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
          setRawDurationSec(v.duration);
          const initTrimStart = Math.max(
            0,
            Math.min(activeStudyTarget?.trimStartSec ?? 0, Math.max(0, v.duration - 0.05))
          );
          const initTrimEnd =
            activeStudyTarget?.trimEndSec != null &&
            activeStudyTarget.trimEndSec > initTrimStart
              ? Math.min(activeStudyTarget.trimEndSec, v.duration)
              : v.duration;
          const initClipDur = Math.max(0, initTrimEnd - initTrimStart);
          const relTime = frameToTime(currentFrame, effectiveFps, initClipDur);
          const sourceTime = initTrimStart + relTime;
          v.currentTime = useReverseProxyVideo
            ? Math.max(0, Math.min(v.duration, v.duration - sourceTime))
            : sourceTime;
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
  );

  const playbackClusterEl = (
    <div className="flex items-center gap-1">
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
        className="mx-0.5 px-3.5 py-1.5 rounded-md bg-studio-accent hover:bg-studio-accentHover text-studio-bg font-semibold flex items-center gap-1.5 text-xs transition-colors shadow"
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
  );

  const transportEl = (
    <div className="px-3 py-2 bg-studio-surface border-t border-studio-border flex flex-wrap items-center justify-between gap-2 shrink-0">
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
              {buildingReverseProxy ? 'Building...' : 'Smooth Rev'}
            </span>
          </button>
        ) : (
          <span className="px-2 py-1 rounded text-[10px] font-mono bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
            Smooth Rev Ready
          </span>
        )}
      </div>

      {/* Center: On 1s/2s/3s Cadence (+ Frame Stepping & Play/Pause in Landscape mode) */}
      <div className="flex items-center gap-1">
        <div
          className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5 mr-1 text-[10px] font-mono"
          title="Frame step & playback cadence (On 1s, On 2s, On 3s)"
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

        {!isPortraitLayout && playbackClusterEl}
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
  );

  const portraitPlaybackCardEl = (
    <div className="px-3 py-2.5 bg-studio-surface border-b border-studio-border space-y-2.5 shrink-0">
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-wider text-studio-dim font-semibold">
          Playback &amp; Speed
        </span>
        <button
          onClick={() => setMuted((prev) => !prev)}
          title={muted ? 'Unmute' : 'Mute'}
          className="flex items-center gap-1 px-2 py-0.5 rounded bg-studio-panel hover:bg-studio-elevated border border-studio-border text-[11px] text-studio-muted hover:text-studio-text transition-colors"
        >
          {muted ? (
            <>
              <VolumeX className="w-3.5 h-3.5" />
              <span>Muted</span>
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5 text-studio-accent" />
              <span>Sound</span>
            </>
          )}
        </button>
      </div>

      {/* Speed Presets Row */}
      <div className="grid grid-cols-5 gap-1 bg-studio-bg border border-studio-border rounded p-0.5">
        {PLAYBACK_SPEEDS.map((spd) => (
          <button
            key={spd}
            onClick={() =>
              updateActiveStudyData((prev) => ({
                ...prev,
                playbackSpeed: spd,
              }))
            }
            className={`py-1 rounded text-[11px] font-mono text-center transition-colors ${
              playbackSpeed === spd
                ? 'bg-studio-accent text-studio-bg font-semibold'
                : 'text-studio-muted hover:text-studio-text'
            }`}
          >
            {spd}x
          </button>
        ))}
      </div>

      {/* Cadence (1s/2s/3s) + Reverse Controls Row */}
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5 text-[11px] font-mono"
          title="Frame step & playback cadence (On 1s, On 2s, On 3s)"
        >
          {([1, 2, 3] as const).map((cad) => (
            <button
              key={cad}
              onClick={() => setStudyStepCadence(cad)}
              className={`px-2 py-0.5 rounded transition-colors ${
                studyStepCadence === cad
                  ? 'bg-studio-accent text-studio-bg font-semibold'
                  : 'text-studio-muted hover:text-studio-text'
              }`}
            >
              {cad}s
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setIsReversed((prev) => !prev)}
            title="Toggle Reverse Playback"
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
              isReversed
                ? 'bg-studio-accent text-studio-bg border-studio-accent'
                : 'bg-studio-panel hover:bg-studio-elevated text-studio-muted hover:text-studio-text border-studio-border'
            }`}
          >
            <Rewind className="w-3.5 h-3.5" />
            <span>Rev</span>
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
              <span>{buildingReverseProxy ? 'Building...' : 'Smooth Rev'}</span>
            </button>
          ) : (
            <span className="px-2 py-1 rounded text-[10px] font-mono bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
              Rev Ready
            </span>
          )}
        </div>
      </div>
    </div>
  );

  const timelineEl = (
    <Timeline
      compact={isPortraitLayout}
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
  );

  const comparePaneEl = compareEnabled && (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        if (!compareDragOver) setCompareDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setCompareDragOver(false);
        }
      }}
      onDrop={handleCompareDrop}
      className={`flex-1 min-w-0 h-full bg-studio-bg border-l border-studio-border flex flex-col overflow-hidden transition-shadow ${
        compareDragOver ? 'ring-2 ring-inset ring-studio-accent' : ''
      }`}
    >
      {/* Compare Top Control Strip */}
      <div className="px-2.5 py-1.5 bg-studio-panel border-b border-studio-border flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Columns2 className="w-3.5 h-3.5 text-studio-accent shrink-0" />
          <select
            value={compareFilePath}
            onChange={(e) => {
              const path = e.target.value;
              if (!path) {
                handleClearCompareVideo();
                return;
              }
              setCompareFilePath(path);
              const found = libraryVideos.find((v) => v.filePath === path);
              setCompareTitle(found?.title || getFileNameWithoutExt(path));
              setCompareFrameOffset(0);
              setCompareDuration(0);
              setCompareTrimStart(found?.trimStartSec ?? 0);
              setCompareTrimEnd(found?.trimEndSec ?? null);
            }}
            className="bg-studio-bg border border-studio-border rounded px-2 py-0.5 text-[11px] text-studio-text outline-none max-w-[150px] truncate"
          >
            <option value="" className="bg-studio-panel">
              Pick Library clip...
            </option>
            {libraryVideos.map((v) => (
              <option key={v.id} value={v.filePath} className="bg-studio-panel">
                {v.title}
              </option>
            ))}
          </select>

          <button
            onClick={handleLoadCompareFile}
            title={
              compareFilePath
                ? 'Load a different video file from disk'
                : 'Load a playblast or reference video file from disk'
            }
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[11px] text-studio-text transition-colors shrink-0"
          >
            <FolderOpen className="w-3 h-3 text-studio-accent" />
            <span>{compareFilePath ? 'Change' : 'Load File'}</span>
          </button>

          {compareFilePath && (
            <button
              onClick={handleClearCompareVideo}
              title="Remove comparison video"
              className="p-1 rounded bg-studio-bg hover:bg-red-500/20 border border-studio-border text-studio-muted hover:text-red-400 transition-colors shrink-0"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="text-[10px] font-mono text-studio-muted"
            title="Shift comparison video timing relative to master timeline"
          >
            Offset:
          </span>
          <button
            onClick={() => setCompareFrameOffset((o) => o - 1)}
            className="px-1.5 py-0.5 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[10px] font-mono"
          >
            -1f
          </button>
          <span className="text-[11px] font-mono text-studio-accent w-9 text-center">
            {compareFrameOffset >= 0 ? `+${compareFrameOffset}` : compareFrameOffset}f
          </span>
          <button
            onClick={() => setCompareFrameOffset((o) => o + 1)}
            className="px-1.5 py-0.5 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[10px] font-mono"
          >
            +1f
          </button>
          <button
            onClick={() => setCompareEnabled(false)}
            title="Close Side-by-Side Compare"
            className="p-1 rounded hover:bg-studio-elevated text-studio-muted hover:text-studio-text ml-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Synced Comparison Video Stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-3 overflow-hidden relative bg-studio-bg">
        {compareDragOver && (
          <div className="absolute inset-0 z-30 bg-studio-accent/15 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
            <div className="px-4 py-2 rounded-lg bg-studio-surface/95 border border-studio-accent text-xs font-semibold text-studio-accent shadow-xl">
              Drop video here to compare
            </div>
          </div>
        )}
        {compareFilePath ? (
          <>
            <video
              ref={compareVideoRef}
              src={window.anilyzeAPI.getMediaUrl(compareFilePath)}
              muted
              playsInline
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (Number.isFinite(v.duration) && v.duration > 0) {
                  setCompareDuration(v.duration);
                  const cStart = Math.max(
                    0,
                    Math.min(compareTrimStart, Math.max(0, v.duration - 0.05))
                  );
                  const cEnd =
                    compareTrimEnd != null && compareTrimEnd > cStart
                      ? Math.min(compareTrimEnd, v.duration)
                      : v.duration;
                  const cSpan = Math.max(0.01, cEnd - cStart);
                  v.currentTime =
                    cStart +
                    frameToTime(
                      Math.max(0, currentFrame + compareFrameOffset),
                      effectiveFps,
                      cSpan
                    );
                }
              }}
              onSeeked={() => {
                const v = compareVideoRef.current;
                if (v && comparePendingSeekRef.current !== null) {
                  const nextT = comparePendingSeekRef.current;
                  comparePendingSeekRef.current = null;
                  v.currentTime = nextT;
                }
              }}
              className="max-w-full max-h-full object-contain rounded shadow-2xl select-none"
            />
            <div className="absolute bottom-3 left-3 px-2 py-0.5 rounded bg-black/75 border border-white/10 text-[10px] font-mono text-studio-muted pointer-events-none">
              {compareTitle} • F{Math.max(0, currentFrame + compareFrameOffset)}
            </div>
          </>
        ) : (
          <div className="text-center max-w-xs space-y-2 text-studio-muted">
            <Columns2 className="w-8 h-8 mx-auto text-studio-dim opacity-50" />
            <p className="text-xs font-medium text-studio-text">
              Side-by-Side Comparison
            </p>
            <p className="text-[11px]">
              <strong>Drag a video</strong> from the Library Sidebar or Windows
              Explorer onto this pane, pick a clip above, or click{' '}
              <strong>Load File</strong>.
            </p>
            <button
              onClick={handleLoadCompareFile}
              className="mt-1 px-3 py-1.5 rounded text-xs font-semibold bg-studio-accent hover:bg-studio-accentHover text-studio-bg transition-colors"
            >
              Load Playblast / Video...
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const stageWithCompareEl = compareEnabled ? (
    <div className="flex-1 min-h-0 flex overflow-hidden">
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        {viewportEl}
      </div>
      {comparePaneEl}
    </div>
  ) : (
    viewportEl
  );

  return (
    <div className="flex-1 h-full bg-studio-bg flex flex-col min-w-0 overflow-hidden">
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

            {/* Side-by-Side Compare Toggle */}
            <button
              onClick={() => setCompareEnabled((prev) => !prev)}
              title="Toggle Side-by-Side Synced Comparison Mode (Reference vs. Playblast)"
              className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors ${
                compareEnabled
                  ? 'bg-studio-accent text-studio-bg border-studio-accent'
                  : 'bg-studio-panel hover:bg-studio-elevated border-studio-border text-studio-muted hover:text-studio-text'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Compare</span>
            </button>

            {/* Portrait / Landscape Layout Switcher */}
            <div
              className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5 text-[11px]"
              title="Switch Study Mode between Landscape and Portrait (Vertical Shorts) layout"
            >
              <button
                onClick={() => setLayoutPreference('landscape')}
                title="Landscape Layout"
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors ${
                  !isPortraitLayout
                    ? 'bg-studio-accent text-studio-bg font-semibold'
                    : 'text-studio-muted hover:text-studio-text'
                }`}
              >
                <Monitor className="w-3 h-3" />
                <span className="hidden lg:inline">Landscape</span>
              </button>
              <button
                onClick={() => setLayoutPreference('portrait')}
                title="Portrait Layout (Full-Height Vertical Video + Side Controls)"
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors ${
                  isPortraitLayout
                    ? 'bg-studio-accent text-studio-bg font-semibold'
                    : 'text-studio-muted hover:text-studio-text'
                }`}
              >
                <Smartphone className="w-3 h-3" />
                <span className="hidden lg:inline">Portrait</span>
              </button>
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

      {isPortraitLayout ? (
        /* PORTRAIT LAYOUT: Full-Height Vertical Video Stage + Bottom Play/Step Controls (Left) + Resizable Side Controls & Timeline Panel (Right) */
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
            {stageWithCompareEl}
            <div className="px-3 py-2 bg-studio-surface border-t border-studio-border flex items-center justify-center shrink-0">
              {playbackClusterEl}
            </div>
          </div>
          <aside
            style={{ width: `${portraitPanelWidth}px` }}
            className="shrink-0 h-full bg-studio-surface border-l border-studio-border flex flex-col overflow-y-auto relative"
          >
            {/* Left-Edge Drag Resize Handle */}
            <div
              onPointerDown={handleResizePortraitPanel}
              title="Drag to resize Portrait sidebar"
              className="absolute top-0 left-0 bottom-0 w-1.5 cursor-col-resize hover:bg-studio-accent/60 active:bg-studio-accent transition-colors z-40"
            />
            {toolbarEl}
            {portraitPlaybackCardEl}
            <div className="flex-1 flex flex-col justify-end">
              {timelineEl}
            </div>
          </aside>
        </div>
      ) : (
        /* LANDSCAPE LAYOUT: Top Toolbar -> Full-Width Video Stage -> Bottom Transport & Timeline */
        <>
          {toolbarEl}
          {stageWithCompareEl}
          {transportEl}
          {timelineEl}
        </>
      )}
    </div>
  );
};
