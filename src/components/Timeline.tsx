import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Magnet,
  Maximize2,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import type { KeyframeMarker, KeyframeMarkerType } from '@/types/models';
import { useUIStore } from '@/store/uiStore';
import { clampFrame, getLoopFrameBounds } from '@/utils/frameMath';

export const MARKER_META: Record<
  KeyframeMarkerType,
  {
    label: string;
    hotkey: string;
    fill: string;
    ring: string;
    badgeBg: string;
    badgeText: string;
  }
> = {
  key: {
    label: 'Key',
    hotkey: '1',
    fill: '#facc15',
    ring: '#fef08a',
    badgeBg: 'bg-yellow-500/20 border-yellow-500/50',
    badgeText: 'text-yellow-300',
  },
  extreme: {
    label: 'Extreme',
    hotkey: '2',
    fill: '#f97316',
    ring: '#fdba74',
    badgeBg: 'bg-orange-500/20 border-orange-500/50',
    badgeText: 'text-orange-300',
  },
  breakdown: {
    label: 'Breakdown',
    hotkey: '3',
    fill: '#38bdf8',
    ring: '#bae6fd',
    badgeBg: 'bg-sky-500/20 border-sky-500/50',
    badgeText: 'text-sky-300',
  },
  hold: {
    label: 'Hold',
    hotkey: '4',
    fill: '#4ade80',
    ring: '#bbf7d0',
    badgeBg: 'bg-emerald-500/20 border-emerald-500/50',
    badgeText: 'text-emerald-300',
  },
};

const MARKER_TYPES: KeyframeMarkerType[] = ['key', 'extreme', 'breakdown', 'hold'];

type SnapMode = 'frame' | 'grid' | 'playhead';

interface TimelineProps {
  compact?: boolean;
  currentFrame: number;
  totalFrames: number;
  fps: number;
  loopInFrame: number | null;
  loopOutFrame: number | null;
  markers: KeyframeMarker[];
  markersVisible: boolean;
  selectedMarkerIds: string[];
  onSeekFrame: (frame: number) => void;
  onSetLoopIn: (frame: number | null) => void;
  onSetLoopOut: (frame: number | null) => void;
  onClearLoop: () => void;
  onDropMarker: (type: KeyframeMarkerType) => void;
  onSelectMarkers: (ids: string[]) => void;
  onUpdateMarker: (
    markerId: string,
    patch: Partial<Pick<KeyframeMarker, 'type' | 'note'>>
  ) => void;
  onMoveMarkers: (updates: Array<{ id: string; frame: number }>) => void;
  onDeleteMarkers: (markerIds: string[]) => void;
  onToggleMarkersVisible: () => void;
  onJumpMarker: (direction: 'prev' | 'next') => void;
}

function chooseMajorTickStep(visibleSpan: number): number {
  if (visibleSpan <= 16) return 1;
  if (visibleSpan <= 36) return 5;
  if (visibleSpan <= 90) return 10;
  if (visibleSpan <= 200) return 20;
  if (visibleSpan <= 500) return 50;
  if (visibleSpan <= 1200) return 100;
  return 200;
}

export const Timeline: React.FC<TimelineProps> = ({
  compact = false,
  currentFrame,
  totalFrames,
  fps,
  loopInFrame,
  loopOutFrame,
  markers,
  markersVisible,
  selectedMarkerIds,
  onSeekFrame,
  onSetLoopIn,
  onSetLoopOut,
  onClearLoop,
  onDropMarker,
  onSelectMarkers,
  onUpdateMarker,
  onMoveMarkers,
  onDeleteMarkers,
  onToggleMarkersVisible,
  onJumpMarker,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const keybindings = useUIStore((s) => s.sceneSettings.keybindings);
  const maxFrame = Math.max(1, totalFrames - 1);

  const markerHotkeyFor = (type: KeyframeMarkerType) => {
    if (type === 'key') return keybindings.markerKey.toUpperCase();
    if (type === 'extreme') return keybindings.markerExtreme.toUpperCase();
    if (type === 'breakdown') return keybindings.markerBreakdown.toUpperCase();
    return keybindings.markerHold.toUpperCase();
  };

  // Blender-style zoom/pan visible frame window
  const [viewRange, setViewRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: maxFrame,
  });

  // Snapping controls (Frame vs Grid vs Playhead Scrubber)
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [snapMode, setSnapMode] = useState<SnapMode>('frame');
  const [snappedToPlayhead, setSnappedToPlayhead] = useState(false);
  const [dragPreview, setDragPreview] = useState<{
    deltaFloat: number;
    anchorFrame: number;
    activeIds: Set<string>;
  } | null>(null);

  // Box-selection marquee in Dope Sheet channel
  const [marquee, setMarquee] = useState<{
    leftPct: number;
    widthPct: number;
    topPx: number;
    heightPx: number;
  } | null>(null);

  // Right-click marker context menu + inline pose note editor
  const [markerMenu, setMarkerMenu] = useState<{
    x: number;
    y: number;
    markerId: string;
    editingNote: boolean;
    noteDraft: string;
  } | null>(null);

  // Hover tooltip for markers (live lookup by ID so notes are always up to date)
  const [hoveredMarker, setHoveredMarker] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);

  // Toggleable Timing / Beat Interval X-Sheet Strip
  const [showTimingStrip, setShowTimingStrip] = useState(false);

  // Reset view range whenever clip length changes significantly
  useEffect(() => {
    setViewRange({ start: 0, end: Math.max(1, totalFrames - 1) });
  }, [totalFrames]);

  // Home key resets timeline zoom; Delete/X deletes selected markers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const isTyping =
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        (el instanceof HTMLElement && el.isContentEditable);
      if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Home') {
        e.preventDefault();
        setViewRange({ start: 0, end: maxFrame });
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace' || e.key.toLowerCase() === 'x') &&
        selectedMarkerIds.length > 0
      ) {
        e.preventDefault();
        onDeleteMarkers(selectedMarkerIds);
        onSelectMarkers([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [maxFrame, selectedMarkerIds, onDeleteMarkers, onSelectMarkers]);

  // Close marker context menu on outside click or Escape
  useEffect(() => {
    if (!markerMenu) return;
    const onPointerDown = () => setMarkerMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMarkerMenu(null);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [markerMenu]);

  const viewSpan = Math.max(4, viewRange.end - viewRange.start);
  const isZoomed = viewRange.start > 0.05 || viewRange.end < maxFrame - 0.05;

  const clampViewRange = (start: number, end: number) => {
    const minSpan = Math.min(maxFrame, 4);
    let span = Math.max(minSpan, Math.min(maxFrame, end - start));
    let nextStart = Math.max(0, Math.min(maxFrame - span, start));
    let nextEnd = Math.min(maxFrame, nextStart + span);
    return { start: nextStart, end: nextEnd };
  };

  const frameToPct = (frame: number) =>
    ((frame - viewRange.start) / viewSpan) * 100;

  const clientXToFloatFrame = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return currentFrame;
    const rect = el.getBoundingClientRect();
    const ratio = (clientX - rect.left) / Math.max(1, rect.width);
    return viewRange.start + ratio * viewSpan;
  };

  const { startFrame: loopStart, endFrame: loopEnd, hasCustomLoop } =
    getLoopFrameBounds(loopInFrame, loopOutFrame, totalFrames);

  const selectedSet = useMemo(
    () => new Set(selectedMarkerIds),
    [selectedMarkerIds]
  );

  const menuMarker = useMemo(
    () =>
      markerMenu
        ? markers.find((m) => m.id === markerMenu.markerId) ?? null
        : null,
    [markerMenu, markers]
  );

  const liveHoveredMarker = useMemo(
    () =>
      hoveredMarker
        ? markers.find((m) => m.id === hoveredMarker.id) ?? null
        : null,
    [hoveredMarker, markers]
  );

  const ticks = useMemo(() => {
    const majorStep = chooseMajorTickStep(viewSpan);
    const minorStep = majorStep >= 5 ? Math.max(1, Math.floor(majorStep / 5)) : 1;
    const firstTick = Math.max(0, Math.floor(viewRange.start / minorStep) * minorStep);
    const lastTick = Math.min(maxFrame, Math.ceil(viewRange.end));
    const list: Array<{ frame: number; major: boolean; pct: number }> = [];

    for (let f = firstTick; f <= lastTick; f += minorStep) {
      const pct = ((f - viewRange.start) / viewSpan) * 100;
      if (pct < -1 || pct > 101) continue;
      list.push({
        frame: f,
        major: f % majorStep === 0,
        pct,
      });
    }
    return list;
  }, [viewRange.start, viewRange.end, viewSpan, maxFrame]);

  // Blender-style Wheel Zoom (centered on cursor) & Shift+Wheel Pan
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.shiftKey) {
      const shift = (e.deltaY > 0 ? 1 : -1) * viewSpan * 0.14;
      setViewRange((prev) => clampViewRange(prev.start + shift, prev.end + shift));
      return;
    }

    const cursorFrame = clientXToFloatFrame(e.clientX);
    const zoomFactor = e.deltaY < 0 ? 0.82 : 1 / 0.82;
    const nextSpan = Math.max(
      Math.min(maxFrame, 4),
      Math.min(maxFrame, viewSpan * zoomFactor)
    );
    const cursorRatio = (cursorFrame - viewRange.start) / viewSpan;
    const nextStart = cursorFrame - cursorRatio * nextSpan;
    const nextEnd = nextStart + nextSpan;
    setViewRange(clampViewRange(nextStart, nextEnd));
  };

  // Blender-style Middle-Drag Pan & Ctrl+Middle-Drag Zoom
  const handleMiddleMouseNavigation = (e: React.PointerEvent): boolean => {
    if (e.button !== 1) return false;
    e.preventDefault();
    e.stopPropagation();

    const startClientX = e.clientX;
    const startRange = { ...viewRange };
    const startSpan = Math.max(4, startRange.end - startRange.start);
    const anchorFrame = clientXToFloatFrame(e.clientX);
    const anchorRatio = (anchorFrame - startRange.start) / startSpan;
    const isCtrlZoom = e.ctrlKey;

    const onMove = (ev: PointerEvent) => {
      const el = trackRef.current;
      if (!el) return;
      const width = Math.max(1, el.getBoundingClientRect().width);
      const dx = ev.clientX - startClientX;

      if (isCtrlZoom) {
        // Blender Ctrl + Middle-Drag horizontal zoom
        const scale = Math.pow(1.006, -dx);
        const nextSpan = Math.max(
          Math.min(maxFrame, 4),
          Math.min(maxFrame, startSpan * scale)
        );
        const nextStart = anchorFrame - anchorRatio * nextSpan;
        setViewRange(clampViewRange(nextStart, nextStart + nextSpan));
      } else {
        // Blender Middle-Drag pan
        const deltaFrames = -(dx / width) * startSpan;
        setViewRange(
          clampViewRange(
            startRange.start + deltaFrames,
            startRange.end + deltaFrames
          )
        );
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return true;
  };

  // Playhead & Loop handle scrubbing (ONLY on the Frame Ruler & loop handles!)
  const startRulerScrub =
    (mode: 'playhead' | 'loopIn' | 'loopOut') => (e: React.PointerEvent) => {
      if (handleMiddleMouseNavigation(e)) return;
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const apply = (clientX: number) => {
        const frame = clampFrame(
          Math.round(clientXToFloatFrame(clientX)),
          totalFrames
        );
        if (mode === 'playhead') {
          onSeekFrame(frame);
        } else if (mode === 'loopIn') {
          const boundOut = loopOutFrame ?? maxFrame;
          onSetLoopIn(Math.min(frame, Math.max(0, boundOut - 1)));
        } else if (mode === 'loopOut') {
          const boundIn = loopInFrame ?? 0;
          onSetLoopOut(Math.max(frame, Math.min(maxFrame, boundIn + 1)));
        }
      };

      apply(e.clientX);

      const onMove = (ev: PointerEvent) => apply(ev.clientX);
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

  // Click & Drag in Dope Sheet Channel = Box-Select Markers (does NOT move playhead!)
  const handleChannelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (handleMiddleMouseNavigation(e)) return;
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const channelEl = e.currentTarget;
    const rect = channelEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const additive = e.shiftKey;
    const initialSelection = new Set(selectedMarkerIds);
    let didDrag = false;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!didDrag && Math.hypot(dx, dy) > 4) {
        didDrag = true;
      }
      if (!didDrag) return;

      const x1 = Math.max(rect.left, Math.min(startX, ev.clientX));
      const x2 = Math.min(rect.right, Math.max(startX, ev.clientX));
      const y1 = Math.max(rect.top, Math.min(startY, ev.clientY));
      const y2 = Math.min(rect.bottom, Math.max(startY, ev.clientY));

      const leftPct = ((x1 - rect.left) / Math.max(1, rect.width)) * 100;
      const widthPct = ((x2 - x1) / Math.max(1, rect.width)) * 100;
      setMarquee({
        leftPct,
        widthPct,
        topPx: y1 - rect.top,
        heightPx: Math.max(2, y2 - y1),
      });

      const minFrame = clientXToFloatFrame(x1);
      const maxFrameBox = clientXToFloatFrame(x2);

      const hitIds = markers
        .filter((m) => m.frame >= minFrame - 0.35 && m.frame <= maxFrameBox + 0.35)
        .map((m) => m.id);

      if (additive) {
        const merged = new Set(initialSelection);
        hitIds.forEach((id) => merged.add(id));
        onSelectMarkers(Array.from(merged));
      } else {
        onSelectMarkers(hitIds);
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setMarquee(null);
      if (!didDrag && !additive) {
        onSelectMarkers([]);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Click / Drag Keyframe Marker(s) with Frame or Playhead Snapping
  const handleMarkerPointerDown =
    (marker: KeyframeMarker) => (e: React.PointerEvent) => {
      if (handleMiddleMouseNavigation(e)) return;
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      let activeIds: string[];
      if (e.shiftKey) {
        if (selectedSet.has(marker.id)) {
          activeIds = selectedMarkerIds.filter((id) => id !== marker.id);
        } else {
          activeIds = [...selectedMarkerIds, marker.id];
        }
        onSelectMarkers(activeIds);
        return;
      }

      if (selectedSet.has(marker.id)) {
        activeIds = selectedMarkerIds;
      } else {
        activeIds = [marker.id];
        onSelectMarkers(activeIds);
      }

      const startClientX = e.clientX;
      const startPointerFrame = clientXToFloatFrame(e.clientX);
      const initialPositions = markers
        .filter((m) => activeIds.includes(m.id))
        .map((m) => ({ id: m.id, startFrame: m.frame }));
      const activeIdSet = new Set(activeIds);
      const anchorStartFrame = marker.frame;
      const majorStep = chooseMajorTickStep(viewSpan);
      let didDrag = false;
      let latestDeltaFloat = 0;

      const onMove = (ev: PointerEvent) => {
        if (!didDrag && Math.abs(ev.clientX - startClientX) > 3) {
          didDrag = true;
        }
        if (!didDrag) return;

        const el = trackRef.current;
        const pxPerFrame = el
          ? Math.max(1, el.getBoundingClientRect().width) / viewSpan
          : 4;

        const currPointerFrame = clientXToFloatFrame(ev.clientX);
        let delta = currPointerFrame - startPointerFrame;

        // Clamp float delta so no selected marker leaves [0, maxFrame]
        let minAllowedDelta = -Infinity;
        let maxAllowedDelta = Infinity;
        for (const item of initialPositions) {
          minAllowedDelta = Math.max(minAllowedDelta, -item.startFrame);
          maxAllowedDelta = Math.min(maxAllowedDelta, maxFrame - item.startFrame);
        }
        delta = Math.max(minAllowedDelta, Math.min(maxAllowedDelta, delta));

        let didSnapPlayhead = false;
        if (snapEnabled) {
          if (snapMode === 'playhead') {
            const candidateAnchor = anchorStartFrame + delta;
            const distPx = Math.abs(candidateAnchor - currentFrame) * pxPerFrame;
            if (distPx <= 18) {
              delta = Math.max(
                minAllowedDelta,
                Math.min(maxAllowedDelta, currentFrame - anchorStartFrame)
              );
              didSnapPlayhead = true;
            } else {
              delta = Math.round(delta);
            }
          } else if (snapMode === 'grid') {
            const snappedAnchor = Math.round((anchorStartFrame + delta) / majorStep) * majorStep;
            delta = Math.max(
              minAllowedDelta,
              Math.min(maxAllowedDelta, snappedAnchor - anchorStartFrame)
            );
          } else {
            // 'frame': discrete integer frame snapping
            delta = Math.round(delta);
          }
        }

        latestDeltaFloat = delta;
        setSnappedToPlayhead(didSnapPlayhead);
        setDragPreview({
          deltaFloat: delta,
          anchorFrame: Math.round(anchorStartFrame + delta),
          activeIds: activeIdSet,
        });

        if (snapEnabled) {
          const intDelta = Math.round(delta);
          onMoveMarkers(
            initialPositions.map((item) => ({
              id: item.id,
              frame: clampFrame(item.startFrame + intDelta, totalFrames),
            }))
          );
        }
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (didDrag && !snapEnabled) {
          const finalDelta = Math.round(latestDeltaFloat);
          onMoveMarkers(
            initialPositions.map((item) => ({
              id: item.id,
              frame: clampFrame(item.startFrame + finalDelta, totalFrames),
            }))
          );
        }
        setSnappedToPlayhead(false);
        setDragPreview(null);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

  const handleSnapMarkersToPlayhead = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const targetMarkers = markers.filter((m) => idSet.has(m.id));
    if (targetMarkers.length === 0) return;
    const anchorFrame = targetMarkers[0].frame;
    const delta = currentFrame - anchorFrame;
    onMoveMarkers(
      targetMarkers.map((m) => ({
        id: m.id,
        frame: clampFrame(m.frame + delta, totalFrames),
      }))
    );
  };

  const handleMarkerContextMenu =
    (marker: KeyframeMarker) => (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setHoveredMarker(null);
      if (!selectedSet.has(marker.id)) {
        onSelectMarkers([marker.id]);
      }
      const menuW = 224;
      const menuH = 190;
      const x = Math.max(8, Math.min(e.clientX, window.innerWidth - menuW - 8));
      const y = Math.max(8, Math.min(e.clientY - menuH, window.innerHeight - menuH - 8));
      setMarkerMenu({
        x,
        y,
        markerId: marker.id,
        editingNote: false,
        noteDraft: marker.note || '',
      });
    };

  const playheadPct = frameToPct(clampFrame(currentFrame, totalFrames));
  const loopStartPct = frameToPct(loopStart);
  const loopEndPct = frameToPct(loopEnd);

  return (
    <div
      onWheel={handleWheel}
      onAuxClick={(e) => {
        if (e.button === 1) e.preventDefault();
      }}
      className="bg-studio-surface border-t border-studio-border select-none flex flex-col shrink-0"
    >
      {/* Timeline Top Action Bar: Keyframe Markers + Snapping + A-B Loop */}
      {compact ? (
        <div className="px-3 py-2.5 bg-studio-panel/70 border-b border-studio-border space-y-2.5 text-xs">
          {/* Row 1: Markers header + quick icon actions */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider text-studio-dim font-semibold">
              Keyframe Markers
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => onJumpMarker('prev')}
                disabled={markers.length === 0}
                title="Jump to Previous Marker (Up Arrow)"
                className="p-1 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text disabled:opacity-35 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onJumpMarker('next')}
                disabled={markers.length === 0}
                title="Jump to Next Marker (Down Arrow)"
                className="p-1 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text disabled:opacity-35 transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onToggleMarkersVisible}
                title={
                  markersVisible
                    ? 'Hide Markers (Self-Test Mode)'
                    : 'Show Keyframe Markers'
                }
                className={`p-1 rounded border transition-colors ${
                  markersVisible
                    ? 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
                    : 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent'
                }`}
              >
                {markersVisible ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                onClick={() => setShowTimingStrip((prev) => !prev)}
                title="Toggle Timing & Hold Interval Readout"
                className={`flex items-center gap-1 px-1.5 py-1 rounded border text-[10px] transition-colors ${
                  showTimingStrip
                    ? 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent font-medium'
                    : 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>Timing</span>
              </button>
            </div>
          </div>

          {/* Row 2: 2x2 Balanced Marker Type Buttons */}
          <div className="grid grid-cols-2 gap-1.5">
            {MARKER_TYPES.map((type) => {
              const meta = MARKER_META[type];
              const hotkey = markerHotkeyFor(type);
              return (
                <button
                  key={type}
                  onClick={() => onDropMarker(type)}
                  title={`Drop ${meta.label} marker on current frame (Hotkey ${hotkey})`}
                  className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[11px] text-studio-text transition-colors"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      style={{ backgroundColor: meta.fill }}
                      className="w-2 h-2 rotate-45 inline-block shrink-0"
                    />
                    <span className="truncate">{meta.label}</span>
                  </span>
                  <span className="text-[10px] font-mono text-studio-dim shrink-0">
                    {hotkey}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Row 3: Snapping + Fit + A-B Loop */}
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-studio-border/60">
            <div className="flex items-center gap-1.5">
              <div className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5">
                <button
                  onClick={() => setSnapEnabled((prev) => !prev)}
                  title={snapEnabled ? 'Snapping Enabled' : 'Snapping Disabled'}
                  className={`p-1 rounded transition-colors ${
                    snapEnabled
                      ? 'bg-studio-blue text-white'
                      : 'text-studio-dim hover:text-studio-text'
                  }`}
                >
                  <Magnet className="w-3 h-3" />
                </button>
                <select
                  value={snapMode}
                  onChange={(e) => {
                    setSnapMode(e.target.value as SnapMode);
                    setSnapEnabled(true);
                  }}
                  title="Marker Snapping Target"
                  className="bg-transparent text-[11px] text-studio-text px-1 outline-none cursor-pointer"
                >
                  <option value="frame" className="bg-studio-panel">
                    Snap: Frame
                  </option>
                  <option value="grid" className="bg-studio-panel">
                    Snap: Grid ({chooseMajorTickStep(viewSpan)}f)
                  </option>
                  <option value="playhead" className="bg-studio-panel">
                    Snap: Scrubber
                  </option>
                </select>
              </div>

              {isZoomed && (
                <button
                  onClick={() => setViewRange({ start: 0, end: maxFrame })}
                  title="Reset Timeline Zoom (Home)"
                  className="flex items-center gap-1 px-1.5 py-1 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[10px] text-studio-muted hover:text-studio-text transition-colors"
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  const outBound = loopOutFrame ?? maxFrame;
                  onSetLoopIn(Math.min(currentFrame, Math.max(0, outBound - 1)));
                }}
                title={`Set Loop In at current frame (${keybindings.loopIn.toUpperCase()})`}
                className="px-2 py-1 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[11px] text-studio-text transition-colors"
              >
                In{' '}
                <span className="font-mono text-[10px] text-studio-dim">
                  {keybindings.loopIn.toUpperCase()}
                </span>
              </button>
              <button
                onClick={() => {
                  const inBound = loopInFrame ?? 0;
                  onSetLoopOut(Math.max(currentFrame, Math.min(maxFrame, inBound + 1)));
                }}
                title={`Set Loop Out at current frame (${keybindings.loopOut.toUpperCase()})`}
                className="px-2 py-1 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[11px] text-studio-text transition-colors"
              >
                Out{' '}
                <span className="font-mono text-[10px] text-studio-dim">
                  {keybindings.loopOut.toUpperCase()}
                </span>
              </button>
              {hasCustomLoop && (
                <button
                  onClick={onClearLoop}
                  title={`Clear A–B Loop (${loopStart}–${loopEnd})`}
                  className="p-1 rounded bg-studio-accent/15 border border-studio-accent/40 text-studio-accent hover:text-white transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
      <div className="px-3 py-1.5 bg-studio-panel border-b border-studio-border flex flex-wrap items-center justify-between gap-2 text-xs">
        {/* Left: Keyframe Training Marker Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] uppercase tracking-wider text-studio-dim font-semibold mr-0.5">
            Markers
          </span>

          {MARKER_TYPES.map((type) => {
            const meta = MARKER_META[type];
            const hotkey = markerHotkeyFor(type);
            return (
              <button
                key={type}
                onClick={() => onDropMarker(type)}
                title={`Drop ${meta.label} marker on current frame (Hotkey ${hotkey})`}
                className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[11px] text-studio-text transition-colors"
              >
                <span
                  style={{ backgroundColor: meta.fill }}
                  className="w-2 h-2 rotate-45 inline-block shrink-0"
                />
                <span>{meta.label}</span>
                <span className="text-[9px] font-mono text-studio-dim">
                  {hotkey}
                </span>
              </button>
            );
          })}

          <div className="w-px h-4 bg-studio-border mx-0.5" />

          <button
            onClick={() => onJumpMarker('prev')}
            disabled={markers.length === 0}
            title="Jump to Previous Marker (Up Arrow)"
            className="p-1 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text disabled:opacity-35 transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onJumpMarker('next')}
            disabled={markers.length === 0}
            title="Jump to Next Marker (Down Arrow)"
            className="p-1 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text disabled:opacity-35 transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onToggleMarkersVisible}
            title={
              markersVisible
                ? 'Hide Markers (Self-Test Mode)'
                : 'Show Keyframe Markers'
            }
            className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] transition-colors ${
              markersVisible
                ? 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
                : 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent'
            }`}
          >
            {markersVisible ? (
              <Eye className="w-3 h-3" />
            ) : (
              <EyeOff className="w-3 h-3" />
            )}
            <span>{markersVisible ? 'Visible' : 'Hidden'}</span>
          </button>

          <button
            onClick={() => setShowTimingStrip((prev) => !prev)}
            title="Toggle Timing & Hold Interval Readout between Keyframe Markers"
            className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] transition-colors ${
              showTimingStrip
                ? 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent font-medium'
                : 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
            }`}
          >
            <Clock className="w-3 h-3" />
            <span>Timing</span>
          </button>
        </div>

        {/* Center/Right: Snapping + Zoom Fit + A–B Loop */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Blender-Style Snapping Control */}
          <div className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5">
            <button
              onClick={() => setSnapEnabled((prev) => !prev)}
              title={snapEnabled ? 'Snapping Enabled' : 'Snapping Disabled'}
              className={`p-1 rounded transition-colors ${
                snapEnabled
                  ? 'bg-studio-blue text-white'
                  : 'text-studio-dim hover:text-studio-text'
              }`}
            >
              <Magnet className="w-3 h-3" />
            </button>
            <select
              value={snapMode}
              onChange={(e) => {
                setSnapMode(e.target.value as SnapMode);
                setSnapEnabled(true);
              }}
              title="Marker Snapping Target"
              className="bg-transparent text-[11px] text-studio-text px-1.5 outline-none cursor-pointer"
            >
              <option value="frame" className="bg-studio-panel">
                Snap: Frame
              </option>
              <option value="grid" className="bg-studio-panel">
                Snap: Grid ({chooseMajorTickStep(viewSpan)}f)
              </option>
              <option value="playhead" className="bg-studio-panel">
                Snap: Scrubber
              </option>
            </select>
          </div>

          {isZoomed && (
            <button
              onClick={() => setViewRange({ start: 0, end: maxFrame })}
              title="Reset Timeline Zoom (Home)"
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[11px] text-studio-muted hover:text-studio-text transition-colors"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Fit</span>
            </button>
          )}

          <div className="w-px h-4 bg-studio-border" />

          {/* A–B Loop Controls */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                const outBound = loopOutFrame ?? maxFrame;
                onSetLoopIn(Math.min(currentFrame, Math.max(0, outBound - 1)));
              }}
              title={`Set Loop In at current frame (${keybindings.loopIn.toUpperCase()})`}
              className="px-2 py-0.5 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[11px] text-studio-text transition-colors"
            >
              In{' '}
              <span className="font-mono text-[10px] text-studio-dim ml-0.5">
                {keybindings.loopIn.toUpperCase()}
              </span>
            </button>
            <button
              onClick={() => {
                const inBound = loopInFrame ?? 0;
                onSetLoopOut(Math.max(currentFrame, Math.min(maxFrame, inBound + 1)));
              }}
              title={`Set Loop Out at current frame (${keybindings.loopOut.toUpperCase()})`}
              className="px-2 py-0.5 rounded bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[11px] text-studio-text transition-colors"
            >
              Out{' '}
              <span className="font-mono text-[10px] text-studio-dim ml-0.5">
                {keybindings.loopOut.toUpperCase()}
              </span>
            </button>

            {hasCustomLoop && (
              <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-studio-accent/15 border border-studio-accent/40 text-[11px] font-mono text-studio-accent">
                <Repeat className="w-3 h-3" />
                <span>
                  {loopStart}–{loopEnd}
                </span>
                <button
                  onClick={onClearLoop}
                  title="Clear A–B Loop"
                  className="ml-0.5 hover:text-white transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Timing & Beat Interval Strip (Auto X-Sheet Readout) */}
      {showTimingStrip && (
        <div className="px-4 py-1.5 bg-studio-bg/90 border-b border-studio-border flex items-center gap-1.5 overflow-x-auto text-[11px]">
          {markers.length < 2 ? (
            <span className="text-studio-dim">
              Drop at least 2 keyframe markers (keys 1–4) to inspect frame intervals and holds.
            </span>
          ) : (
            [...markers]
              .sort((a, b) => a.frame - b.frame)
              .map((m, idx, arr) => {
                const meta = MARKER_META[m.type];
                const next = arr[idx + 1];
                const gap = next ? next.frame - m.frame : null;
                const isCurrent = m.frame === currentFrame;
                return (
                  <React.Fragment key={m.id}>
                    <button
                      onClick={() => onSeekFrame(m.frame)}
                      title={`${meta.label} @ Frame ${m.frame}${m.note ? ` — ${m.note}` : ''}`}
                      className={`flex items-center gap-1 px-2 py-0.5 rounded border shrink-0 transition-colors ${
                        isCurrent
                          ? `${meta.badgeBg} ${meta.badgeText} font-semibold`
                          : 'bg-studio-panel border-studio-border text-studio-text hover:border-studio-accent/60'
                      }`}
                    >
                      <span
                        style={{ backgroundColor: meta.fill }}
                        className="w-1.5 h-1.5 rotate-45 inline-block"
                      />
                      <span className="font-mono">F{m.frame}</span>
                    </button>
                    {gap !== null && (
                      <span
                        title={`${gap} frames (${(gap / Math.max(1, fps)).toFixed(2)}s)`}
                        className="font-mono text-[10px] text-studio-accent px-1 shrink-0"
                      >
                        ─ +{gap}f ─
                      </span>
                    )}
                  </React.Fragment>
                );
              })
          )}
        </div>
      )}

      {/* Frame Ruler (Scrubbable) + Keyframe Track (Box-Select & Drag Markers) */}
      <div className="px-5 py-3 bg-studio-surface">
        <div ref={trackRef} className="relative h-16 overflow-hidden">
          {/* Top Frame Ruler — ONLY area where left-click scrubs the playhead */}
          <div
            onPointerDown={startRulerScrub('playhead')}
            title="Click or drag on the frame ruler to scrub"
            className="absolute top-0 left-0 right-0 h-7 border-b border-studio-border/90 bg-studio-panel hover:bg-studio-elevated rounded-t cursor-ew-resize z-20 transition-colors"
          >
            {ticks.map((tick) => (
              <div
                key={tick.frame}
                style={{ left: `${tick.pct}%` }}
                className="absolute bottom-0 flex flex-col items-center -translate-x-1/2 pointer-events-none"
              >
                {tick.major && (
                  <span className="text-[10px] font-mono text-studio-muted mb-0.5 leading-none">
                    {tick.frame}
                  </span>
                )}
                <div
                  className={
                    tick.major
                      ? 'w-px h-2.5 bg-studio-muted/75'
                      : 'w-px h-1.5 bg-studio-border'
                  }
                />
              </div>
            ))}
          </div>

          {/* Dope Sheet Channel Strip — Click & Drag to Box-Select Markers */}
          <div
            onPointerDown={handleChannelPointerDown}
            className="absolute top-7 left-0 right-0 bottom-0 bg-studio-bg/95 rounded-b border-x border-b border-studio-border/80 cursor-default"
          >
            {/* A–B Loop Band */}
            {hasCustomLoop && (
              <>
                <div
                  style={{
                    left: `${Math.max(0, loopStartPct)}%`,
                    width: `${Math.max(
                      0,
                      Math.min(100, loopEndPct) - Math.max(0, loopStartPct)
                    )}%`,
                  }}
                  className="absolute inset-y-0 bg-studio-accent/15 border-y border-studio-accent/50 pointer-events-none"
                />
                {loopStartPct >= -2 && loopStartPct <= 102 && (
                  <div
                    onPointerDown={startRulerScrub('loopIn')}
                    style={{ left: `${loopStartPct}%` }}
                    title={`Loop In: Frame ${loopStart} (drag to adjust)`}
                    className="absolute inset-y-0 -ml-1.5 w-3 cursor-ew-resize z-20 flex items-center justify-center group"
                  >
                    <div className="w-1 h-full bg-studio-accent group-hover:w-1.5 transition-all" />
                  </div>
                )}
                {loopEndPct >= -2 && loopEndPct <= 102 && (
                  <div
                    onPointerDown={startRulerScrub('loopOut')}
                    style={{ left: `${loopEndPct}%` }}
                    title={`Loop Out: Frame ${loopEnd} (drag to adjust)`}
                    className="absolute inset-y-0 -ml-1.5 w-3 cursor-ew-resize z-20 flex items-center justify-center group"
                  >
                    <div className="w-1 h-full bg-studio-accent group-hover:w-1.5 transition-all" />
                  </div>
                )}
              </>
            )}

            {/* Box-Selection Marquee Rectangle */}
            {marquee && (
              <div
                style={{
                  left: `${marquee.leftPct}%`,
                  width: `${marquee.widthPct}%`,
                  top: `${marquee.topPx}px`,
                  height: `${marquee.heightPx}px`,
                }}
                className="absolute bg-studio-blue/20 border border-dashed border-studio-blue rounded-sm pointer-events-none z-30"
              />
            )}

            {/* Color-Coded Movable Keyframe Diamond Pins */}
            {markersVisible &&
              markers.map((marker) => {
                const visualFrame =
                  dragPreview && !snapEnabled && dragPreview.activeIds.has(marker.id)
                    ? marker.frame + dragPreview.deltaFloat
                    : clampFrame(marker.frame, totalFrames);
                const pct = frameToPct(visualFrame);
                if (pct < -2 || pct > 102) return null;
                const meta = MARKER_META[marker.type];
                const isSelected = selectedSet.has(marker.id);
                return (
                  <button
                    key={marker.id}
                    onPointerDown={handleMarkerPointerDown(marker)}
                    onContextMenu={handleMarkerContextMenu(marker)}
                    onMouseEnter={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setHoveredMarker({
                        id: marker.id,
                        x: rect.left + rect.width / 2,
                        y: rect.top,
                      });
                    }}
                    onMouseLeave={() => setHoveredMarker(null)}
                    style={{ left: `${pct}%` }}
                    className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 p-1.5 z-25 group cursor-grab active:cursor-grabbing focus:outline-none"
                  >
                    <span
                      style={{
                        backgroundColor: meta.fill,
                        boxShadow: isSelected
                          ? `0 0 0 1.5px #16171a, 0 0 0 3px #ffffff`
                          : '0 1px 2px rgba(0,0,0,0.85)',
                      }}
                      className={`block rotate-45 transition-transform ${
                        isSelected
                          ? 'w-2.5 h-2.5 scale-110'
                          : 'w-2 h-2 group-hover:scale-125'
                      }`}
                    />
                  </button>
                );
              })}

            {/* Live Snap Guide Line & Frame Pill while dragging a marker */}
            {dragPreview && (
              <div
                style={{ left: `${frameToPct(dragPreview.anchorFrame)}%` }}
                className="absolute top-0 bottom-0 -translate-x-1/2 pointer-events-none z-30 flex flex-col items-center"
              >
                <div className="px-1.5 py-0.5 -mt-5 rounded bg-studio-accent text-studio-bg text-[10px] font-mono font-bold shadow">
                  F{dragPreview.anchorFrame}
                </div>
                <div className="w-px flex-1 bg-studio-accent/80" />
              </div>
            )}
          </div>

          {/* Blender-Style Playhead Needle */}
          {playheadPct >= -2 && playheadPct <= 102 && (
            <div
              style={{ left: `${playheadPct}%` }}
              className="absolute top-0 bottom-0 -translate-x-1/2 pointer-events-none z-30 flex flex-col items-center"
            >
              <div
                className={`px-1.5 py-0.5 rounded text-white text-[10px] font-mono font-semibold leading-none shadow-md ${
                  snappedToPlayhead ? 'bg-studio-accent text-studio-bg' : 'bg-studio-blue'
                }`}
              >
                {currentFrame}
              </div>
              <div
                className={`w-0.5 flex-1 ${
                  snappedToPlayhead
                    ? 'bg-studio-accent shadow-[0_0_8px_rgba(245,158,11,0.9)]'
                    : 'bg-studio-blue shadow-[0_0_6px_rgba(59,130,246,0.7)]'
                }`}
              />
            </div>
          )}
        </div>

        {/* Subtle footer hint */}
        <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-studio-dim">
          <span>
            {fps} fps • View {Math.round(viewRange.start)}–{Math.round(viewRange.end)} •{' '}
            {markers.length} {markers.length === 1 ? 'marker' : 'markers'}
          </span>
          <span>
            Wheel / Ctrl+Mid-Drag: Zoom • Mid-Drag: Pan • Ruler: Scrub • Right-Click Marker: Menu
          </span>
        </div>
      </div>

      {/* Hover Tooltip Showing Marker Info & Pose Note */}
      {hoveredMarker && liveHoveredMarker && !markerMenu && (
        <div
          style={{
            left: `${Math.max(
              140,
              Math.min(window.innerWidth - 140, hoveredMarker.x)
            )}px`,
            top: `${Math.max(60, hoveredMarker.y - 12)}px`,
          }}
          className="fixed -translate-x-1/2 -translate-y-full z-50 pointer-events-none min-w-[150px] max-w-[280px] rounded-lg bg-studio-surface/95 backdrop-blur-md border border-studio-border shadow-2xl px-3 py-2"
        >
          <div className="flex items-center gap-2 text-xs">
            <span
              style={{
                backgroundColor: MARKER_META[liveHoveredMarker.type].fill,
              }}
              className="w-2.5 h-2.5 rotate-45 inline-block shrink-0"
            />
            <span
              className={`font-semibold tracking-wide ${
                MARKER_META[liveHoveredMarker.type].badgeText
              }`}
            >
              {MARKER_META[liveHoveredMarker.type].label}
            </span>
            <span className="font-mono text-[11px] text-studio-muted ml-auto">
              Frame {liveHoveredMarker.frame}
            </span>
          </div>
          {liveHoveredMarker.note ? (
            <p className="mt-1.5 pt-1.5 border-t border-white/10 text-[13px] font-normal text-white leading-snug break-words">
              {liveHoveredMarker.note}
            </p>
          ) : (
            <p className="mt-1 text-[11px] text-studio-dim">
              Right-click to add a pose note
            </p>
          )}
        </div>
      )}

      {/* Right-Click Marker Context Menu */}
      {markerMenu && menuMarker && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          style={{ left: `${markerMenu.x}px`, top: `${markerMenu.y}px` }}
          className="fixed z-50 w-56 rounded-lg bg-studio-panel border border-studio-border shadow-2xl py-1.5 text-xs text-studio-text"
        >
          <div className="px-3 py-1 flex items-center justify-between text-[10px] font-mono text-studio-dim">
            <span>
              {selectedMarkerIds.length > 1
                ? `${selectedMarkerIds.length} Markers Selected`
                : `Frame ${menuMarker.frame}`}
            </span>
            <span className={MARKER_META[menuMarker.type].badgeText}>
              {MARKER_META[menuMarker.type].label}
            </span>
          </div>

          {/* Type Switcher Row */}
          <div className="px-2.5 py-1 flex items-center gap-1">
            {MARKER_TYPES.map((type) => {
              const meta = MARKER_META[type];
              const active = menuMarker.type === type;
              return (
                <button
                  key={type}
                  onClick={() => onUpdateMarker(menuMarker.id, { type })}
                  title={`Set as ${meta.label}`}
                  className={`flex-1 py-1 rounded border flex items-center justify-center transition-colors ${
                    active
                      ? `${meta.badgeBg}`
                      : 'bg-studio-bg border-studio-border hover:bg-studio-elevated'
                  }`}
                >
                  <span
                    style={{ backgroundColor: meta.fill }}
                    className="w-2 h-2 rotate-45 inline-block"
                  />
                </button>
              );
            })}
          </div>

          <div className="my-1 border-t border-studio-border" />

          {/* Add / Edit Pose Note */}
          {markerMenu.editingNote ? (
            <div className="px-2.5 py-1 space-y-1.5">
              <input
                autoFocus
                type="text"
                value={markerMenu.noteDraft}
                onChange={(e) =>
                  setMarkerMenu((prev) =>
                    prev ? { ...prev, noteDraft: e.target.value } : null
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onUpdateMarker(menuMarker.id, {
                      note: markerMenu.noteDraft.trim(),
                    });
                    setMarkerMenu(null);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setMarkerMenu(null);
                  }
                }}
                placeholder="Pose note (e.g. contact, overshoot)..."
                className="w-full bg-studio-bg border border-studio-accent rounded px-2 py-1 text-xs text-studio-text placeholder:text-studio-dim outline-none"
              />
              <div className="flex justify-end gap-1">
                <button
                  onClick={() => setMarkerMenu(null)}
                  className="px-2 py-0.5 rounded text-[11px] text-studio-muted hover:text-studio-text"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    onUpdateMarker(menuMarker.id, {
                      note: markerMenu.noteDraft.trim(),
                    });
                    setMarkerMenu(null);
                  }}
                  className="px-2.5 py-0.5 rounded text-[11px] font-semibold bg-studio-accent text-studio-bg hover:bg-studio-accentHover"
                >
                  Save Note
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() =>
                setMarkerMenu((prev) =>
                  prev ? { ...prev, editingNote: true } : null
                )
              }
              className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-studio-hover transition-colors text-left"
            >
              <span>{menuMarker.note ? 'Edit Pose Note...' : 'Add Pose Note...'}</span>
            </button>
          )}

          {/* Snap to Scrubber */}
          <button
            onClick={() => {
              const ids =
                selectedMarkerIds.length > 0 && selectedSet.has(menuMarker.id)
                  ? selectedMarkerIds
                  : [menuMarker.id];
              handleSnapMarkersToPlayhead(ids);
              setMarkerMenu(null);
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-studio-hover transition-colors text-left"
          >
            <Magnet className="w-3.5 h-3.5 text-studio-blue" />
            <span>Snap to Scrubber</span>
          </button>

          <div className="my-1 border-t border-studio-border" />

          {/* Delete */}
          <button
            onClick={() => {
              const ids =
                selectedMarkerIds.length > 0 && selectedSet.has(menuMarker.id)
                  ? selectedMarkerIds
                  : [menuMarker.id];
              onDeleteMarkers(ids);
              onSelectMarkers([]);
              setMarkerMenu(null);
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors text-left"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>
              {selectedMarkerIds.length > 1 && selectedSet.has(menuMarker.id)
                ? `Delete (${selectedMarkerIds.length})`
                : 'Delete'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
