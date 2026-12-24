import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  Contrast,
  Crosshair,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  Grid3x3,
  Hand,
  Infinity as InfinityIcon,
  Layers,
  Palette,
  PenTool,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Spline,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { ColorPickerPopover } from '@/components/ColorPickerPopover';
import { useUIStore } from '@/store/uiStore';
import type { MotionTrack, StudyClipData, ViewportTransform } from '@/types/models';

const QUICK_SWATCHES = ['#f59e0b', '#ef4444', '#38bdf8', '#22c55e', '#ffffff'];

export interface SavedCrop {
  id: string;
  label: string;
  camera: ViewportTransform;
}

interface StudyToolbarProps {
  compact?: boolean;
  onionSkin: StudyClipData['onionSkin'];
  canUndo: boolean;
  canRedo: boolean;
  selectedArcId: string | null;
  tracks: MotionTrack[];
  activeTrackId: string | null;
  savedCrops: SavedCrop[];
  onSelectTrack: (trackId: string) => void;
  onCreateTrack: () => void;
  onDeleteTrack: (trackId: string) => void;
  onSaveCrop: () => void;
  onApplyCrop: (camera: ViewportTransform) => void;
  onDeleteCrop: (cropId: string) => void;
  onUpdateOnionSkin: (patch: Partial<StudyClipData['onionSkin']>) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearFrame: () => void;
  onDeleteSelectedArc: () => void;
  onColorChange: (color: string) => void;
  onSizeChange: (size: number) => void;
  onResetViewport: () => void;
}

export const StudyToolbar: React.FC<StudyToolbarProps> = ({
  compact = false,
  onionSkin,
  canUndo,
  canRedo,
  selectedArcId,
  tracks,
  activeTrackId,
  savedCrops,
  onSelectTrack,
  onCreateTrack,
  onDeleteTrack,
  onSaveCrop,
  onApplyCrop,
  onDeleteCrop,
  onUpdateOnionSkin,
  onUndo,
  onRedo,
  onClearFrame,
  onDeleteSelectedArc,
  onColorChange,
  onSizeChange,
  onResetViewport,
}) => {
  const {
    studyTool,
    setStudyTool,
    studyColor,
    studyBrushSize,
    studyUsePressure,
    setStudyUsePressure,
    studyPersistent,
    setStudyPersistent,
    studyFlipH,
    toggleStudyFlipH,
    studyFlipV,
    toggleStudyFlipV,
    studyGridMode,
    cycleStudyGridMode,
    studyFilterMode,
    cycleStudyFilterMode,
    studyOnionVideo,
    setStudyOnionVideo,
    studyOnionDrawings,
    setStudyOnionDrawings,
    studyOnionTint,
    setStudyOnionTint,
    studyTrackAutoStep,
    setStudyTrackAutoStep,
    sceneSettings,
  } = useUIStore();
  const kb = sceneSettings.keybindings;

  const [onionPopoverOpen, setOnionPopoverOpen] = useState(false);
  const [compactMenu, setCompactMenu] = useState<'style' | 'aids' | null>(null);
  const onionRef = useRef<HTMLDivElement | null>(null);
  const compactRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!onionPopoverOpen && !compactMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        onionPopoverOpen &&
        onionRef.current &&
        !onionRef.current.contains(e.target as Node)
      ) {
        setOnionPopoverOpen(false);
      }
      if (
        compactMenu &&
        compactRef.current &&
        !compactRef.current.contains(e.target as Node)
      ) {
        setCompactMenu(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [onionPopoverOpen, compactMenu]);

  // Compact Portrait Layout Toolbar: Tools + Clean "Style ▾" & "Aids ▾" Dropdowns
  if (compact) {
    return (
      <div
        ref={compactRef}
        className="px-3 py-2 bg-studio-panel border-b border-studio-border space-y-2 text-xs shrink-0 select-none z-30 relative"
      >
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          {/* Core Drawing Tools */}
          <div className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5 gap-0.5">
            <button
              onClick={() => setStudyTool('view')}
              title={`View / Play (${kb.selectTool.toUpperCase()})`}
              className={`p-1.5 rounded transition-colors ${
                studyTool === 'view'
                  ? 'bg-studio-accent text-studio-bg'
                  : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setStudyTool('brush')}
              title={`Brush (${kb.drawTool.toUpperCase()})`}
              className={`p-1.5 rounded transition-colors ${
                studyTool === 'brush'
                  ? 'bg-studio-accent text-studio-bg'
                  : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setStudyTool('eraser')}
              title={`Eraser (${kb.eraserTool.toUpperCase()})`}
              className={`p-1.5 rounded transition-colors ${
                studyTool === 'eraser'
                  ? 'bg-studio-accent text-studio-bg'
                  : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setStudyTool('arc')}
              title={`Arc Pen (${kb.arcTool.toUpperCase()})`}
              className={`p-1.5 rounded transition-colors ${
                studyTool === 'arc'
                  ? 'bg-studio-accent text-studio-bg'
                  : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
              }`}
            >
              <Spline className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setStudyTool('track')}
              title="Joint Tracker (T)"
              className={`p-1.5 rounded transition-colors ${
                studyTool === 'track'
                  ? 'bg-studio-accent text-studio-bg'
                  : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Dropdown Triggers: Style & Aids + Undo/Redo */}
          <div className="flex items-center gap-1">
            <button
              onClick={() =>
                setCompactMenu((prev) => (prev === 'style' ? null : 'style'))
              }
              className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors ${
                compactMenu === 'style'
                  ? 'bg-studio-elevated border-studio-accent text-studio-text'
                  : 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
              }`}
            >
              <span
                style={{ backgroundColor: studyColor }}
                className="w-2.5 h-2.5 rounded-full border border-white/30"
              />
              <span>Style</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            <button
              onClick={() =>
                setCompactMenu((prev) => (prev === 'aids' ? null : 'aids'))
              }
              className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors ${
                compactMenu === 'aids' ||
                onionSkin.enabled ||
                studyFlipH ||
                studyFlipV ||
                studyGridMode !== 'off' ||
                studyFilterMode !== 'none'
                  ? 'bg-studio-accent/15 border-studio-accent/50 text-studio-accent'
                  : 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Aids</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            <button
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded text-studio-muted hover:text-studio-text hover:bg-studio-elevated disabled:opacity-35"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              className="p-1.5 rounded text-studio-muted hover:text-studio-text hover:bg-studio-elevated disabled:opacity-35"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Joint Tracker Mini Row when active */}
        {studyTool === 'track' && (
          <div className="flex items-center justify-between gap-1 bg-studio-bg border border-studio-accent/40 rounded px-2 py-1 text-[11px]">
            <div className="flex items-center gap-1">
              <select
                value={activeTrackId || ''}
                onChange={(e) => onSelectTrack(e.target.value)}
                className="bg-transparent text-studio-text outline-none cursor-pointer"
              >
                {tracks.length === 0 ? (
                  <option value="" className="bg-studio-panel">
                    Track 1
                  </option>
                ) : (
                  tracks.map((t) => (
                    <option key={t.id} value={t.id} className="bg-studio-panel">
                      {t.name} ({t.points.length})
                    </option>
                  ))
                )}
              </select>
              <button
                onClick={onCreateTrack}
                title="New Joint Track"
                className="p-0.5 rounded hover:bg-studio-elevated text-studio-accent"
              >
                <Plus className="w-3 h-3" />
              </button>
              {activeTrackId && (
                <button
                  onClick={() => onDeleteTrack(activeTrackId)}
                  title="Delete Track"
                  className="p-0.5 rounded hover:bg-red-500/20 text-studio-dim hover:text-red-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <label className="flex items-center gap-1 text-[10px] text-studio-muted cursor-pointer">
              <input
                type="checkbox"
                checked={studyTrackAutoStep}
                onChange={(e) => setStudyTrackAutoStep(e.target.checked)}
                className="accent-amber-500 w-3 h-3"
              />
              <span>Auto-Step</span>
            </label>
          </div>
        )}

        {/* Style Dropdown Panel */}
        {compactMenu === 'style' && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="rounded-lg bg-studio-surface border border-studio-border p-3 space-y-3 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-studio-text flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-studio-accent" />
                <span>Brush &amp; Stroke Style</span>
              </span>
              <div className="flex items-center gap-1">
                {QUICK_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    onClick={() => onColorChange(swatch)}
                    style={{ backgroundColor: swatch }}
                    className={`w-4 h-4 rounded-full border ${
                      studyColor.toLowerCase() === swatch.toLowerCase()
                        ? 'border-white scale-110 ring-1 ring-studio-accent'
                        : 'border-white/20'
                    }`}
                  />
                ))}
                <ColorPickerPopover
                  color={studyColor}
                  onChange={onColorChange}
                  placement="bottom"
                  align="right"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-studio-muted w-10">Size</span>
              <input
                type="range"
                min={1}
                max={28}
                step={1}
                value={studyBrushSize}
                onChange={(e) => onSizeChange(Number(e.target.value))}
                className="studio-slider flex-1"
              />
              <span className="text-[10px] font-mono text-studio-text w-7 text-right">
                {studyBrushSize}px
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-studio-border">
              <div className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5 text-[11px]">
                <button
                  onClick={() => setStudyPersistent(false)}
                  className={`px-2 py-0.5 rounded ${
                    !studyPersistent
                      ? 'bg-studio-elevated text-studio-text font-medium'
                      : 'text-studio-dim'
                  }`}
                >
                  Frame
                </button>
                <button
                  onClick={() => setStudyPersistent(true)}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded ${
                    studyPersistent
                      ? 'bg-studio-accent text-studio-bg font-semibold'
                      : 'text-studio-dim'
                  }`}
                >
                  <InfinityIcon className="w-3 h-3" />
                  <span>All</span>
                </button>
              </div>

              <button
                onClick={() => setStudyUsePressure(!studyUsePressure)}
                className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] ${
                  studyUsePressure
                    ? 'bg-studio-blue/20 border-studio-blue/50 text-blue-300'
                    : 'bg-studio-bg border-studio-border text-studio-dim'
                }`}
              >
                <PenTool className="w-3 h-3" />
                <span>Pressure</span>
              </button>

              <button
                onClick={onClearFrame}
                className="flex items-center gap-1 px-2 py-1 rounded bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-[11px]"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear</span>
              </button>
            </div>

            {selectedArcId && studyTool === 'arc' && (
              <button
                onClick={onDeleteSelectedArc}
                className="w-full py-1 rounded text-[11px] bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/35"
              >
                Delete Selected Arc
              </button>
            )}
          </div>
        )}

        {/* Visual Aids & Onion Skin Dropdown Panel */}
        {compactMenu === 'aids' && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="rounded-lg bg-studio-surface border border-studio-border p-3 space-y-3 shadow-xl"
          >
            {/* Transforms & Filters Grid */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={toggleStudyFlipH}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded border text-[11px] ${
                  studyFlipH
                    ? 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent'
                    : 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span>Flip H</span>
              </button>
              <button
                onClick={toggleStudyFlipV}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded border text-[11px] ${
                  studyFlipV
                    ? 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent'
                    : 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
                }`}
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                <span>Flip V</span>
              </button>
              <button
                onClick={cycleStudyGridMode}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded border text-[11px] ${
                  studyGridMode !== 'off'
                    ? 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent'
                    : 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
                }`}
              >
                <Grid3x3 className="w-3.5 h-3.5" />
                <span>
                  {studyGridMode === 'off'
                    ? 'Grid: Off'
                    : studyGridMode === 'thirds'
                    ? 'Thirds'
                    : 'Grid 6×6'}
                </span>
              </button>
              <button
                onClick={cycleStudyFilterMode}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded border text-[11px] ${
                  studyFilterMode !== 'none'
                    ? 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent'
                    : 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
                }`}
              >
                <Contrast className="w-3.5 h-3.5" />
                <span>
                  {studyFilterMode === 'none'
                    ? 'Filter: Off'
                    : studyFilterMode === 'grayscale'
                    ? 'Grayscale'
                    : 'Silhouette'}
                </span>
              </button>
            </div>

            {/* Onion Skin Section */}
            <div className="pt-2 border-t border-studio-border space-y-2">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => onUpdateOnionSkin({ enabled: !onionSkin.enabled })}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-medium ${
                    onionSkin.enabled
                      ? 'bg-studio-blue text-white'
                      : 'bg-studio-bg border border-studio-border text-studio-muted'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Onion Skin: {onionSkin.enabled ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  onClick={onResetViewport}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-studio-bg border border-studio-border text-[11px] text-studio-muted hover:text-studio-text"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset View</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-[11px]">
                <label className="flex items-center gap-1 cursor-pointer text-studio-text">
                  <input
                    type="checkbox"
                    checked={studyOnionVideo}
                    onChange={(e) => setStudyOnionVideo(e.target.checked)}
                    className="accent-blue-500 w-3.5 h-3.5"
                  />
                  <span>Video</span>
                </label>
                <label className="flex items-center gap-1 cursor-pointer text-studio-text">
                  <input
                    type="checkbox"
                    checked={studyOnionDrawings}
                    onChange={(e) => setStudyOnionDrawings(e.target.checked)}
                    className="accent-blue-500 w-3.5 h-3.5"
                  />
                  <span>Drawings</span>
                </label>
                <label className="flex items-center gap-1 cursor-pointer text-studio-muted">
                  <input
                    type="checkbox"
                    checked={studyOnionTint}
                    onChange={(e) => setStudyOnionTint(e.target.checked)}
                    className="accent-amber-500 w-3.5 h-3.5"
                  />
                  <span>Tint</span>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2 text-[10px]">
                <div>
                  <div className="flex justify-between text-studio-muted mb-0.5">
                    <span>Prev</span>
                    <span className="font-mono text-red-400">
                      {onionSkin.prevFrames}f
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    step={1}
                    value={onionSkin.prevFrames}
                    onChange={(e) =>
                      onUpdateOnionSkin({
                        prevFrames: Number(e.target.value),
                        enabled: true,
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-studio-muted mb-0.5">
                    <span>Next</span>
                    <span className="font-mono text-sky-400">
                      {onionSkin.nextFrames}f
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    step={1}
                    value={onionSkin.nextFrames}
                    onChange={(e) =>
                      onUpdateOnionSkin({
                        nextFrames: Number(e.target.value),
                        enabled: true,
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-studio-muted mb-0.5">
                    <span>Alpha</span>
                    <span className="font-mono">
                      {Math.round(onionSkin.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.85}
                    step={0.05}
                    value={onionSkin.opacity}
                    onChange={(e) =>
                      onUpdateOnionSkin({
                        opacity: Number(e.target.value),
                        enabled: true,
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            </div>

            {/* Saved Zoom Crops */}
            <div className="pt-2 border-t border-studio-border flex flex-wrap items-center gap-1">
              {savedCrops.map((crop) => (
                <div
                  key={crop.id}
                  className="flex items-center bg-studio-bg border border-studio-border rounded overflow-hidden text-[10px]"
                >
                  <button
                    onClick={() => onApplyCrop(crop.camera)}
                    className="px-1.5 py-1 text-studio-text hover:bg-studio-elevated"
                  >
                    {crop.label}
                  </button>
                  <button
                    onClick={() => onDeleteCrop(crop.id)}
                    className="px-1 py-1 text-studio-dim hover:text-red-400"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
              {savedCrops.length < 4 && (
                <button
                  onClick={onSaveCrop}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-studio-bg border border-studio-border text-[10px] text-studio-muted hover:text-studio-text"
                >
                  <Bookmark className="w-3 h-3 text-studio-accent" />
                  <span>Save Crop</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="px-3 py-1.5 bg-studio-panel border-b border-studio-border flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 select-none z-30">
      {/* Left: Drawing Tools + Color + Size + Frame/Persistent */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {/* Tool Switcher */}
        <div className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5 gap-0.5">
          <button
            onClick={() => setStudyTool('view')}
            title={`View / Play Click Mode (${kb.selectTool.toUpperCase()})`}
            className={`p-1.5 rounded transition-colors ${
              studyTool === 'view'
                ? 'bg-studio-accent text-studio-bg'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setStudyTool('brush')}
            title={`Grease Pencil Brush (${kb.drawTool.toUpperCase()})`}
            className={`p-1.5 rounded transition-colors ${
              studyTool === 'brush'
                ? 'bg-studio-accent text-studio-bg'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setStudyTool('eraser')}
            title={`Grease Pencil Eraser (${kb.eraserTool.toUpperCase()})`}
            className={`p-1.5 rounded transition-colors ${
              studyTool === 'eraser'
                ? 'bg-studio-accent text-studio-bg'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setStudyTool('arc')}
            title={`Arc / Motion Curve Pen Tool (${kb.arcTool.toUpperCase()}) — Click points, Double-Click or Enter to finish`}
            className={`p-1.5 rounded transition-colors ${
              studyTool === 'arc'
                ? 'bg-studio-accent text-studio-bg'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
            }`}
          >
            <Spline className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setStudyTool('track')}
            title="Click-to-Track Joint Spacing & Arc Trail (T)"
            className={`p-1.5 rounded transition-colors ${
              studyTool === 'track'
                ? 'bg-studio-accent text-studio-bg'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Joint Tracker Inline Controls */}
        {studyTool === 'track' && (
          <div className="flex items-center gap-1 bg-studio-bg border border-studio-accent/40 rounded px-1.5 py-0.5 text-[11px]">
            <select
              value={activeTrackId || ''}
              onChange={(e) => onSelectTrack(e.target.value)}
              className="bg-transparent text-studio-text outline-none cursor-pointer max-w-[96px]"
            >
              {tracks.length === 0 ? (
                <option value="" className="bg-studio-panel">
                  Track 1
                </option>
              ) : (
                tracks.map((t) => (
                  <option key={t.id} value={t.id} className="bg-studio-panel">
                    {t.name} ({t.points.length})
                  </option>
                ))
              )}
            </select>
            <button
              onClick={onCreateTrack}
              title="New Joint Track"
              className="p-0.5 rounded hover:bg-studio-elevated text-studio-accent"
            >
              <Plus className="w-3 h-3" />
            </button>
            {activeTrackId && (
              <button
                onClick={() => onDeleteTrack(activeTrackId)}
                title="Delete Current Track"
                className="p-0.5 rounded hover:bg-red-500/20 text-studio-dim hover:text-red-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
            <label
              title="Automatically step forward after each tracked click"
              className="flex items-center gap-1 pl-1 border-l border-studio-border text-[10px] text-studio-muted cursor-pointer"
            >
              <input
                type="checkbox"
                checked={studyTrackAutoStep}
                onChange={(e) => setStudyTrackAutoStep(e.target.checked)}
                className="accent-amber-500 w-3 h-3"
              />
              <span>Auto-Step</span>
            </label>
          </div>
        )}

        <div className="w-px h-5 bg-studio-border" />

        {/* Colors */}
        <div className="flex items-center gap-1">
          {QUICK_SWATCHES.map((swatch) => (
            <button
              key={swatch}
              onClick={() => onColorChange(swatch)}
              title={`Color ${swatch}`}
              style={{ backgroundColor: swatch }}
              className={`w-4 h-4 rounded-full border transition-transform ${
                studyColor.toLowerCase() === swatch.toLowerCase()
                  ? 'border-white scale-110 ring-1 ring-studio-accent'
                  : 'border-white/20 hover:scale-105'
              }`}
            />
          ))}
          <ColorPickerPopover
            color={studyColor}
            onChange={onColorChange}
            placement="bottom"
          />
        </div>

        {/* Size Slider */}
        <div className="flex items-center gap-1.5 px-1" title="Stroke / Arc Width">
          <input
            type="range"
            min={1}
            max={28}
            step={1}
            value={studyBrushSize}
            onChange={(e) => onSizeChange(Number(e.target.value))}
            className="studio-slider w-16"
          />
          <span className="text-[10px] font-mono text-studio-muted w-6 text-right">
            {studyBrushSize}px
          </span>
        </div>

        {/* Pen Pressure Toggle */}
        <button
          onClick={() => setStudyUsePressure(!studyUsePressure)}
          title={
            studyUsePressure
              ? 'Stylus Pen Pressure: ON'
              : 'Stylus Pen Pressure: OFF (Uniform width)'
          }
          className={`p-1.5 rounded border transition-colors ${
            studyUsePressure
              ? 'bg-studio-blue/20 border-studio-blue/50 text-blue-300'
              : 'bg-studio-bg border-studio-border text-studio-dim hover:text-studio-text'
          }`}
        >
          <PenTool className="w-3.5 h-3.5" />
        </button>

        {/* Frame-Locked vs Persistent Toggle */}
        <div
          className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5 text-[11px]"
          title="Choose whether new strokes/arcs stay on this frame only or persist across all frames"
        >
          <button
            onClick={() => setStudyPersistent(false)}
            className={`px-2 py-0.5 rounded transition-colors ${
              !studyPersistent
                ? 'bg-studio-elevated text-studio-text font-medium'
                : 'text-studio-dim hover:text-studio-text'
            }`}
          >
            Frame
          </button>
          <button
            onClick={() => setStudyPersistent(true)}
            className={`flex items-center gap-1 px-2 py-0.5 rounded transition-colors ${
              studyPersistent
                ? 'bg-studio-accent text-studio-bg font-semibold'
                : 'text-studio-dim hover:text-studio-text'
            }`}
          >
            <InfinityIcon className="w-3 h-3" />
            <span>All</span>
          </button>
        </div>

        <div className="w-px h-5 bg-studio-border" />

        {/* Onion Skinning Toggle & Settings Popover */}
        <div ref={onionRef} className="relative flex items-center">
          <div className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5">
            <button
              onClick={() => onUpdateOnionSkin({ enabled: !onionSkin.enabled })}
              title="Toggle Onion Skinning (Prev = Red, Next = Cyan)"
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] transition-colors ${
                onionSkin.enabled
                  ? 'bg-studio-blue text-white font-medium'
                  : 'text-studio-muted hover:text-studio-text'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Onion</span>
            </button>
            <button
              onClick={() => setOnionPopoverOpen((prev) => !prev)}
              title="Onion Skin Range & Opacity Settings"
              className="p-1 rounded text-studio-muted hover:text-studio-text hover:bg-studio-elevated transition-colors"
            >
              <SlidersHorizontal className="w-3 h-3" />
            </button>
          </div>

          {onionPopoverOpen && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-full left-0 mt-2 w-56 rounded-xl bg-studio-surface/95 backdrop-blur-md border border-studio-border shadow-2xl p-3 space-y-2.5 z-50"
            >
              <div className="text-[11px] font-semibold text-studio-text flex items-center justify-between">
                <span>Onion Skinning</span>
                <span className="text-[10px] font-mono text-studio-dim">
                  <span className="text-red-400">Prev</span> /{' '}
                  <span className="text-sky-400">Next</span>
                </span>
              </div>

              {/* Layer Toggles: Video + Drawings + Tint */}
              <div className="space-y-1.5 pb-2 border-b border-studio-border text-[11px]">
                <label className="flex items-center justify-between cursor-pointer text-studio-text">
                  <span>Video Frames</span>
                  <input
                    type="checkbox"
                    checked={studyOnionVideo}
                    onChange={(e) => setStudyOnionVideo(e.target.checked)}
                    className="accent-blue-500 w-3.5 h-3.5"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer text-studio-text">
                  <span>Drawings &amp; Arcs</span>
                  <input
                    type="checkbox"
                    checked={studyOnionDrawings}
                    onChange={(e) => setStudyOnionDrawings(e.target.checked)}
                    className="accent-blue-500 w-3.5 h-3.5"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer text-studio-muted">
                  <span>Red / Cyan Video Tint</span>
                  <input
                    type="checkbox"
                    checked={studyOnionTint}
                    onChange={(e) => setStudyOnionTint(e.target.checked)}
                    className="accent-amber-500 w-3.5 h-3.5"
                  />
                </label>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-studio-muted">
                  <span>Previous Frames</span>
                  <span className="font-mono text-red-400">
                    {onionSkin.prevFrames}f
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={1}
                  value={onionSkin.prevFrames}
                  onChange={(e) =>
                    onUpdateOnionSkin({
                      prevFrames: Number(e.target.value),
                      enabled: true,
                    })
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-studio-muted">
                  <span>Next Frames</span>
                  <span className="font-mono text-sky-400">
                    {onionSkin.nextFrames}f
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={1}
                  value={onionSkin.nextFrames}
                  onChange={(e) =>
                    onUpdateOnionSkin({
                      nextFrames: Number(e.target.value),
                      enabled: true,
                    })
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-studio-muted">
                  <span>Ghost Opacity</span>
                  <span className="font-mono text-studio-text">
                    {Math.round(onionSkin.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.85}
                  step={0.05}
                  value={onionSkin.opacity}
                  onChange={(e) =>
                    onUpdateOnionSkin({
                      opacity: Number(e.target.value),
                      enabled: true,
                    })
                  }
                  className="studio-slider w-full"
                />
              </div>
            </div>
          )}
        </div>

        {/* Undo / Redo / Clear Frame / Delete Selected Arc */}
        <div className="flex items-center gap-0.5">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo Drawing / Arc (Ctrl+Z)"
            className="p-1.5 rounded text-studio-muted hover:text-studio-text hover:bg-studio-elevated disabled:opacity-35 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo Drawing / Arc (Ctrl+Y)"
            className="p-1.5 rounded text-studio-muted hover:text-studio-text hover:bg-studio-elevated disabled:opacity-35 transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClearFrame}
            title="Clear Drawings & Arcs on Current Frame"
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-studio-muted hover:text-red-300 hover:bg-red-500/15 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Clear Frame</span>
          </button>
          {selectedArcId && studyTool === 'arc' && (
            <button
              onClick={onDeleteSelectedArc}
              title="Delete Selected Arc (Delete)"
              className="px-2 py-1 rounded text-[11px] bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/35 transition-colors"
            >
              Delete Arc
            </button>
          )}
        </div>
      </div>

      {/* Right: Synced Viewport Visual Aids (Flip H/V, Grid, Grayscale/Silhouette, Reset View) */}
      <div className="flex items-center gap-1">
        <button
          onClick={toggleStudyFlipH}
          title="Flip Horizontal (Check silhouette & balance)"
          className={`p-1.5 rounded border transition-colors ${
            studyFlipH
              ? 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent'
              : 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
          }`}
        >
          <FlipHorizontal2 className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={toggleStudyFlipV}
          title="Flip Vertical"
          className={`p-1.5 rounded border transition-colors ${
            studyFlipV
              ? 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent'
              : 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
          }`}
        >
          <FlipVertical2 className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={cycleStudyGridMode}
          title="Cycle Overlay: Off → Rule of Thirds → Grid"
          className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] transition-colors ${
            studyGridMode !== 'off'
              ? 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent'
              : 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
          }`}
        >
          <Grid3x3 className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">
            {studyGridMode === 'off'
              ? 'Grid'
              : studyGridMode === 'thirds'
              ? 'Thirds'
              : 'Grid 6×6'}
          </span>
        </button>

        <button
          onClick={cycleStudyFilterMode}
          title="Cycle Video Filter: Off → Grayscale → High-Contrast Silhouette"
          className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] transition-colors ${
            studyFilterMode !== 'none'
              ? 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent'
              : 'bg-studio-bg border-studio-border text-studio-muted hover:text-studio-text'
          }`}
        >
          <Contrast className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">
            {studyFilterMode === 'none'
              ? 'Filter'
              : studyFilterMode === 'grayscale'
              ? 'Grayscale'
              : 'Silhouette'}
          </span>
        </button>

        {/* Saved Zoom Crop Bookmarks */}
        <div className="flex items-center gap-1">
          {savedCrops.map((crop) => (
            <div
              key={crop.id}
              className="flex items-center bg-studio-bg border border-studio-border rounded overflow-hidden text-[10px]"
            >
              <button
                onClick={() => onApplyCrop(crop.camera)}
                title={`Jump to ${crop.label} (${Math.round(crop.camera.zoom * 100)}%)`}
                className="px-1.5 py-1 text-studio-text hover:bg-studio-elevated transition-colors"
              >
                {crop.label}
              </button>
              <button
                onClick={() => onDeleteCrop(crop.id)}
                title="Remove Crop"
                className="px-1 py-1 text-studio-dim hover:text-red-400 hover:bg-red-500/15 transition-colors"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}
          {savedCrops.length < 4 && (
            <button
              onClick={onSaveCrop}
              title="Save current zoom & pan as a quick crop bookmark"
              className="flex items-center gap-1 px-1.5 py-1 rounded bg-studio-bg border border-studio-border text-[10px] text-studio-muted hover:text-studio-text hover:bg-studio-elevated transition-colors"
            >
              <Bookmark className="w-3 h-3 text-studio-accent" />
              <span className="hidden xl:inline">Save Crop</span>
            </button>
          )}
        </div>

        <button
          onClick={onResetViewport}
          title="Reset Zoom, Pan & Flips"
          className="p-1.5 rounded bg-studio-bg border border-studio-border text-studio-muted hover:text-studio-text hover:bg-studio-elevated transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
