import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Film,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  X,
} from 'lucide-react';
import { useLibraryStore } from '@/store/libraryStore';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { formatFps } from '@/utils/format';

function formatPreciseTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00.00';
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  return `${mins}:${rem.toFixed(2).padStart(5, '0')}`;
}

export const VideoTrimModal: React.FC = () => {
  const importQueue = useUIStore((s) => s.importQueue);
  const shiftImportQueue = useUIStore((s) => s.shiftImportQueue);
  const clearImportQueue = useUIStore((s) => s.clearImportQueue);
  const editingBoardItemId = useUIStore((s) => s.editingBoardItemId);
  const setEditingBoardItemId = useUIStore((s) => s.setEditingBoardItemId);

  const importConfiguredVideo = useLibraryStore((s) => s.importConfiguredVideo);
  const updateLibraryVideo = useLibraryStore((s) => s.updateVideo);

  const items = useProjectStore((s) => s.items);
  const addBoardItemFromLibrary = useProjectStore(
    (s) => s.addBoardItemFromLibrary
  );
  const updateBoardItem = useProjectStore((s) => s.updateBoardItem);

  const editingItem = useMemo(
    () =>
      editingBoardItemId
        ? items.find((i) => i.id === editingBoardItemId) ?? null
        : null,
    [editingBoardItemId, items]
  );

  const activeImport = editingItem ? null : importQueue[0] ?? null;
  const isOpen = Boolean(editingItem || activeImport);

  const sourceFilePath = editingItem
    ? editingItem.proxyPath || editingItem.filePath
    : activeImport?.filePath || '';
  const detectedFps = editingItem?.detectedFps || activeImport?.detectedFps || 24;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Initialize fields whenever the target clip changes
  useEffect(() => {
    if (editingItem) {
      const dur = editingItem.durationSec || 0;
      const start = Math.max(0, editingItem.trimStartSec ?? 0);
      const end =
        editingItem.trimEndSec != null && editingItem.trimEndSec > start
          ? editingItem.trimEndSec
          : dur;
      setTitle(editingItem.title);
      setDuration(dur);
      setTrimStart(start);
      setTrimEnd(end);
      setCurrentTime(start);
      setIsPlaying(false);
    } else if (activeImport) {
      const dur = activeImport.durationSec || 0;
      setTitle(activeImport.title);
      setDuration(dur);
      setTrimStart(0);
      setTrimEnd(dur);
      setCurrentTime(0);
      setIsPlaying(false);
    }
  }, [editingItem?.id, activeImport?.filePath]);

  // Keyboard shortcuts inside modal (Space play/pause, Escape close)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const typing =
        el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCancel();
      } else if (e.code === 'Space' && !typing) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isPlaying, trimStart, trimEnd]);

  if (!isOpen) return null;

  const mediaUrl = sourceFilePath
    ? window.anilyzeAPI.getMediaUrl(sourceFilePath)
    : '';
  const safeDuration = Math.max(duration, 0.01);
  const effectiveEnd = trimEnd > trimStart ? trimEnd : safeDuration;

  const seekTo = (t: number) => {
    const clamped = Math.max(0, Math.min(safeDuration, t));
    setCurrentTime(clamped);
    if (videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (isPlaying) {
      v.pause();
      setIsPlaying(false);
    } else {
      if (v.currentTime < trimStart || v.currentTime >= effectiveEnd - 0.02) {
        v.currentTime = trimStart;
      }
      v.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const handleTrackPointerDown =
    (mode: 'scrub' | 'start' | 'end') => (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const track = trackRef.current;
      if (!track) return;

      const updateFromClientX = (clientX: number) => {
        const rect = track.getBoundingClientRect();
        const ratio = Math.max(
          0,
          Math.min(1, (clientX - rect.left) / Math.max(1, rect.width))
        );
        const t = Math.round(ratio * safeDuration * 100) / 100;

        if (mode === 'scrub') {
          seekTo(t);
        } else if (mode === 'start') {
          const nextStart = Math.max(0, Math.min(t, effectiveEnd - 0.05));
          setTrimStart(nextStart);
          seekTo(nextStart);
        } else if (mode === 'end') {
          const nextEnd = Math.min(safeDuration, Math.max(t, trimStart + 0.05));
          setTrimEnd(nextEnd);
          seekTo(nextEnd);
        }
      };

      updateFromClientX(e.clientX);

      const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

  const handleCancel = () => {
    if (videoRef.current) videoRef.current.pause();
    setIsPlaying(false);
    if (editingItem) {
      setEditingBoardItemId(null);
    } else {
      shiftImportQueue();
    }
  };

  const handleConfirm = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (videoRef.current) videoRef.current.pause();
      setIsPlaying(false);

      const cleanStart = Math.max(0, Math.round(trimStart * 1000) / 1000);
      const isFullEnd = Math.abs(effectiveEnd - safeDuration) < 0.04;
      const cleanEnd = isFullEnd
        ? null
        : Math.min(safeDuration, Math.round(effectiveEnd * 1000) / 1000);
      const cleanTitle = title.trim() || editingItem?.title || activeImport?.title || 'Untitled';

      if (editingItem) {
        updateBoardItem(editingItem.id, {
          title: cleanTitle,
          trimStartSec: cleanStart,
          trimEndSec: cleanEnd,
          durationSec: duration || editingItem.durationSec,
        });
        if (editingItem.videoId) {
          await updateLibraryVideo(editingItem.videoId, {
            title: cleanTitle,
            trimStartSec: cleanStart,
            trimEndSec: cleanEnd,
          });
        }
        setEditingBoardItemId(null);
      } else if (activeImport) {
        const video = await importConfiguredVideo({
          filePath: activeImport.filePath,
          title: cleanTitle,
          folderId: activeImport.folderId,
          detectedFps: activeImport.detectedFps,
          durationSec: duration || activeImport.durationSec,
          width: activeImport.width,
          height: activeImport.height,
          format: activeImport.format,
          trimStartSec: cleanStart,
          trimEndSec: cleanEnd,
        });

        if (activeImport.target === 'board') {
          addBoardItemFromLibrary(
            video,
            activeImport.worldX ?? 320,
            activeImport.worldY ?? 240
          );
        }
        shiftImportQueue();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleImportAllRemaining = async () => {
    if (isSaving || editingItem) return;
    setIsSaving(true);
    try {
      if (videoRef.current) videoRef.current.pause();
      setIsPlaying(false);
      const queueCopy = [...importQueue];
      clearImportQueue();
      for (const pending of queueCopy) {
        const video = await importConfiguredVideo({
          filePath: pending.filePath,
          title: pending.title,
          folderId: pending.folderId,
          detectedFps: pending.detectedFps,
          durationSec: pending.durationSec,
          width: pending.width,
          height: pending.height,
          format: pending.format,
          trimStartSec: 0,
          trimEndSec: null,
        });
        if (pending.target === 'board') {
          addBoardItemFromLibrary(
            video,
            pending.worldX ?? 320,
            pending.worldY ?? 240
          );
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const startPct = (trimStart / safeDuration) * 100;
  const endPct = (effectiveEnd / safeDuration) * 100;
  const playheadPct = (currentTime / safeDuration) * 100;
  const trimmedLength = Math.max(0, effectiveEnd - trimStart);

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl rounded-xl bg-studio-surface border border-studio-border shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 bg-studio-panel border-b border-studio-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scissors className="w-4 h-4 text-studio-accent" />
            <h2 className="text-sm font-semibold text-studio-text">
              {editingItem ? 'Edit Video Clip' : 'Import & Trim Video'}
            </h2>
            {!editingItem && importQueue.length > 1 && (
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-studio-bg text-studio-muted border border-studio-border">
                1 of {importQueue.length}
              </span>
            )}
          </div>
          <button
            onClick={handleCancel}
            className="p-1 rounded hover:bg-studio-elevated text-studio-muted hover:text-studio-text transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4">
          {/* Clip Title + Meta */}
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <label className="block text-[10px] uppercase tracking-wider text-studio-muted mb-1">
                Clip Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-studio-bg border border-studio-border focus:border-studio-accent rounded px-2.5 py-1.5 text-xs text-studio-text outline-none"
              />
            </div>
            <div className="text-right pt-4">
              <div className="flex items-center gap-1.5 text-[11px] font-mono text-studio-muted bg-studio-panel px-2.5 py-1.5 rounded border border-studio-border">
                <Film className="w-3.5 h-3.5 text-studio-accent" />
                <span>{formatFps(detectedFps)}</span>
                <span>•</span>
                <span>Cut: {formatPreciseTime(trimmedLength)}</span>
              </div>
            </div>
          </div>

          {/* Video Preview */}
          <div className="relative rounded-lg overflow-hidden bg-black border border-studio-border aspect-video max-h-[300px] mx-auto flex items-center justify-center">
            <video
              ref={videoRef}
              src={mediaUrl}
              playsInline
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (Number.isFinite(v.duration) && v.duration > 0) {
                  setDuration(v.duration);
                  if (trimEnd <= 0 || trimEnd > v.duration) {
                    setTrimEnd(v.duration);
                  }
                  v.currentTime = Math.min(trimStart, v.duration);
                }
              }}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                setCurrentTime(v.currentTime);
                if (isPlaying && v.currentTime >= effectiveEnd) {
                  v.currentTime = trimStart;
                  setCurrentTime(trimStart);
                }
              }}
              onClick={togglePlay}
              className="w-full h-full object-contain cursor-pointer"
            />
          </div>

          {/* Interactive Trim Timeline */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-studio-muted">
              <span>In: {formatPreciseTime(trimStart)}</span>
              <span className="text-studio-text">
                Playhead: {formatPreciseTime(currentTime)} (Frame{' '}
                {Math.round(currentTime * detectedFps)})
              </span>
              <span>Out: {formatPreciseTime(effectiveEnd)}</span>
            </div>

            {/* Range Track */}
            <div
              ref={trackRef}
              onPointerDown={handleTrackPointerDown('scrub')}
              className="relative h-9 rounded-md bg-studio-bg border border-studio-border cursor-pointer select-none overflow-visible"
            >
              {/* Dimmed outside regions */}
              <div
                style={{ width: `${startPct}%` }}
                className="absolute top-0 bottom-0 left-0 bg-black/60 rounded-l-md pointer-events-none"
              />
              <div
                style={{ left: `${endPct}%`, right: 0 }}
                className="absolute top-0 bottom-0 bg-black/60 rounded-r-md pointer-events-none"
              />

              {/* Active Trim Selection Bar */}
              <div
                style={{
                  left: `${startPct}%`,
                  width: `${Math.max(0.5, endPct - startPct)}%`,
                }}
                className="absolute top-0 bottom-0 bg-studio-accent/20 border-y-2 border-studio-accent pointer-events-none"
              />

              {/* Playhead Needle */}
              <div
                style={{ left: `${playheadPct}%` }}
                className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-white shadow pointer-events-none z-20"
              />

              {/* Start Handle */}
              <div
                onPointerDown={handleTrackPointerDown('start')}
                style={{ left: `${startPct}%` }}
                title="Drag Trim Start (In)"
                className="absolute top-0 bottom-0 -ml-2 w-3.5 bg-studio-accent hover:bg-studio-accentHover rounded-l cursor-ew-resize z-30 flex items-center justify-center shadow"
              >
                <div className="w-0.5 h-3.5 bg-studio-bg rounded-full" />
              </div>

              {/* End Handle */}
              <div
                onPointerDown={handleTrackPointerDown('end')}
                style={{ left: `${endPct}%` }}
                title="Drag Trim End (Out)"
                className="absolute top-0 bottom-0 -ml-1.5 w-3.5 bg-studio-accent hover:bg-studio-accentHover rounded-r cursor-ew-resize z-30 flex items-center justify-center shadow"
              >
                <div className="w-0.5 h-3.5 bg-studio-bg rounded-full" />
              </div>
            </div>

            {/* Playback & Quick Trim Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={togglePlay}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-studio-elevated hover:bg-studio-hover text-studio-text border border-studio-border transition-colors"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Preview Cut</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => {
                    const nextStart = Math.max(
                      0,
                      Math.min(currentTime, effectiveEnd - 0.05)
                    );
                    setTrimStart(nextStart);
                  }}
                  className="px-2 py-1 rounded text-[11px] bg-studio-panel hover:bg-studio-elevated text-studio-muted hover:text-studio-text border border-studio-border transition-colors"
                >
                  Set In Here
                </button>

                <button
                  onClick={() => {
                    const nextEnd = Math.min(
                      safeDuration,
                      Math.max(currentTime, trimStart + 0.05)
                    );
                    setTrimEnd(nextEnd);
                  }}
                  className="px-2 py-1 rounded text-[11px] bg-studio-panel hover:bg-studio-elevated text-studio-muted hover:text-studio-text border border-studio-border transition-colors"
                >
                  Set Out Here
                </button>

                <button
                  onClick={() => {
                    setTrimStart(0);
                    setTrimEnd(safeDuration);
                    seekTo(0);
                  }}
                  title="Reset to full video"
                  className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-studio-panel hover:bg-studio-elevated text-studio-muted hover:text-studio-text border border-studio-border transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Full Clip</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-studio-panel border-t border-studio-border flex items-center justify-between gap-2">
          <div>
            {!editingItem && importQueue.length > 1 && (
              <button
                onClick={handleImportAllRemaining}
                disabled={isSaving}
                className="px-3 py-1.5 rounded text-xs text-studio-muted hover:text-studio-text hover:bg-studio-elevated transition-colors"
              >
                Import All ({importQueue.length}) as Full Clips
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCancel}
              className="px-3 py-1.5 rounded text-xs font-medium bg-studio-elevated hover:bg-studio-hover text-studio-text border border-studio-border transition-colors"
            >
              {editingItem ? 'Cancel' : 'Skip'}
            </button>
            <button
              onClick={handleConfirm}
              disabled={isSaving}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded text-xs font-semibold bg-studio-accent hover:bg-studio-accentHover text-studio-bg disabled:opacity-50 transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {isSaving
                  ? 'Saving...'
                  : editingItem
                  ? 'Save Changes'
                  : 'Import Clip'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
