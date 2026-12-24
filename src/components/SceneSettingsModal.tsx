import React, { useEffect, useState } from 'react';
import {
  AppWindow,
  Cpu,
  HardDrive,
  Keyboard,
  Palette,
  RotateCcw,
  Settings,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { ColorPickerPopover } from '@/components/ColorPickerPopover';
import { useProjectStore } from '@/store/projectStore';
import {
  DEFAULT_SCENE_SETTINGS,
  useUIStore,
  type SceneSettings,
  type ThemePreset,
} from '@/store/uiStore';
import { APP_THEMES } from '@/utils/themes';

type SettingsTab =
  | 'appearance'
  | 'performance'
  | 'saving'
  | 'window'
  | 'keybindings'
  | 'scene';

const KEYBINDING_ROWS: Array<{
  action: keyof SceneSettings['keybindings'];
  label: string;
  scope: string;
  prefix?: string;
}> = [
  { action: 'copy', label: 'Copy Selection', scope: 'Board', prefix: 'Ctrl + ' },
  { action: 'paste', label: 'Paste Selection', scope: 'Board', prefix: 'Ctrl + ' },
  { action: 'duplicate', label: 'Duplicate Selection', scope: 'Board', prefix: 'Ctrl + ' },
  { action: 'frameSelection', label: 'Frame Selected / All', scope: 'Board' },
  { action: 'groupBox', label: 'Group / Comment Box', scope: 'Board' },
  { action: 'stickyNote', label: 'Add Sticky Note', scope: 'Board' },
  { action: 'selectTool', label: 'Select / View Tool', scope: 'Board & Study' },
  { action: 'drawTool', label: 'Draw / Grease Brush', scope: 'Board & Study' },
  { action: 'eraserTool', label: 'Eraser Tool', scope: 'Board & Study' },
  { action: 'arcTool', label: 'Arc / Motion Curve Pen', scope: 'Study Mode' },
  { action: 'loopIn', label: 'Set A–B Loop In', scope: 'Study Mode' },
  { action: 'loopOut', label: 'Set A–B Loop Out', scope: 'Study Mode' },
  { action: 'markerKey', label: 'Drop Key Marker (Gold)', scope: 'Study Mode' },
  { action: 'markerExtreme', label: 'Drop Extreme Marker (Orange)', scope: 'Study Mode' },
  { action: 'markerBreakdown', label: 'Drop Breakdown Marker (Cyan)', scope: 'Study Mode' },
  { action: 'markerHold', label: 'Drop Hold Marker (Green)', scope: 'Study Mode' },
];

const FIXED_SHORTCUTS = [
  { label: 'Toggle Overlay Mode (Global)', keys: 'Ctrl + Shift + O' },
  { label: 'Toggle Click-Through (Global)', keys: 'Ctrl + Shift + T' },
  { label: 'Save / Save As Project', keys: 'Ctrl + S / Ctrl + Shift + S' },
  { label: 'Open Project', keys: 'Ctrl + O' },
  { label: 'Undo / Redo', keys: 'Ctrl + Z / Ctrl + Y' },
  { label: 'Cut / Select All (Board)', keys: 'Ctrl + X / Ctrl + A' },
  { label: 'Delete Selection (Board)', keys: 'Del / Backspace' },
  { label: 'Pan Canvas / Viewport', keys: 'Middle-Drag / Space + Drag' },
  { label: 'Play / Pause (Study Mode)', keys: 'Space' },
  { label: 'Step ±1 / ±5 Frames', keys: '← → / Shift + ← →' },
  { label: 'Jump Prev / Next Marker', keys: '↑ / ↓' },
  { label: 'Fullscreen / Back to Board', keys: 'F11 / Esc' },
];

export const SceneSettingsModal: React.FC = () => {
  const sceneSettingsOpen = useUIStore((s) => s.sceneSettingsOpen);
  const setSceneSettingsOpen = useUIStore((s) => s.setSceneSettingsOpen);
  const settings = useUIStore((s) => s.sceneSettings);
  const updateSettings = useUIStore((s) => s.updateSceneSettings);
  const updateKeybinding = useUIStore((s) => s.updateKeybinding);
  const resetSettings = useUIStore((s) => s.resetSceneSettings);
  const showToast = useUIStore((s) => s.showToast);

  const projectName = useProjectStore((s) => s.projectName);
  const setProjectName = useProjectStore((s) => s.setProjectName);
  const resetCamera = useProjectStore((s) => s.resetCamera);

  const [activeTab, setActiveTab] = useState<SettingsTab>('appearance');
  const [recordingKey, setRecordingKey] = useState<
    keyof SceneSettings['keybindings'] | null
  >(null);
  const [cacheStats, setCacheStats] = useState<{
    bytes: number;
    fileCount: number;
  } | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  useEffect(() => {
    if (!sceneSettingsOpen || activeTab !== 'performance') return;
    window.anilyzeAPI.getMediaCacheStats().then(setCacheStats);
  }, [sceneSettingsOpen, activeTab]);

  const handleClearMediaCache = async () => {
    if (clearingCache) return;
    setClearingCache(true);
    try {
      const res = await window.anilyzeAPI.clearMediaCache();
      const refreshed = await window.anilyzeAPI.getMediaCacheStats();
      setCacheStats(refreshed);
      const freedMb = (res.freedBytes / (1024 * 1024)).toFixed(1);
      showToast(
        res.deletedFiles > 0
          ? `Cleared ${res.deletedFiles} cached files (${freedMb} MB freed)`
          : 'Media cache is already clean',
        'success'
      );
    } finally {
      setClearingCache(false);
    }
  };

  useEffect(() => {
    if (!sceneSettingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (recordingKey) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          setRecordingKey(null);
          return;
        }
        const key = e.key.length === 1 ? e.key.toLowerCase() : '';
        if (key && /^[a-z0-9]$/.test(key)) {
          updateKeybinding(recordingKey, key);
          setRecordingKey(null);
        }
        return;
      }
      if (e.key === 'Escape') {
        setSceneSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [sceneSettingsOpen, recordingKey, updateKeybinding, setSceneSettingsOpen]);

  if (!sceneSettingsOpen) return null;

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'appearance', label: 'Appearance', icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'performance', label: 'Performance', icon: <Cpu className="w-3.5 h-3.5" /> },
    { id: 'saving', label: 'Saving & Loading', icon: <HardDrive className="w-3.5 h-3.5" /> },
    { id: 'window', label: 'Window & Overlay', icon: <AppWindow className="w-3.5 h-3.5" /> },
    { id: 'keybindings', label: 'Keybindings', icon: <Keyboard className="w-3.5 h-3.5" /> },
    { id: 'scene', label: 'Current Scene', icon: <Sliders className="w-3.5 h-3.5" /> },
  ];

  const applyThemePreset = (preset: ThemePreset) => {
    const t = APP_THEMES[preset];
    updateSettings({
      themePreset: preset,
      canvasBgColor: t.bg,
      gridColor: t.gridColor,
      accentColor: t.accent,
    });
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-[65] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-3xl h-[540px] max-h-[88vh] rounded-xl bg-studio-surface border border-studio-border shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 bg-studio-panel border-b border-studio-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-studio-accent" />
            <h2 className="text-sm font-semibold text-studio-text">
              Anilyze Settings
            </h2>
          </div>
          <button
            onClick={() => setSceneSettingsOpen(false)}
            className="p-1 rounded hover:bg-studio-elevated text-studio-muted hover:text-studio-text transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two-Pane Body (PureRef Style) */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Category Sidebar */}
          <nav className="w-48 shrink-0 bg-studio-panel/60 border-r border-studio-border p-2 space-y-0.5 overflow-y-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setRecordingKey(null);
                  setActiveTab(tab.id);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-xs font-medium transition-colors text-left ${
                  activeTab === tab.id
                    ? 'bg-studio-accent/20 text-studio-accent border border-studio-accent/40'
                    : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated border border-transparent'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>

          {/* Right Settings Content */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
            {/* APPEARANCE TAB */}
            {activeTab === 'appearance' && (
              <>
                <div>
                  <h3 className="text-xs font-semibold text-studio-text mb-2.5">
                    Theme Presets
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(APP_THEMES) as ThemePreset[]).map((key) => {
                      const preset = APP_THEMES[key];
                      const active = settings.themePreset === key;
                      return (
                        <button
                          key={key}
                          onClick={() => applyThemePreset(key)}
                          className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-left transition-colors ${
                            active
                              ? 'bg-studio-elevated border-studio-accent text-studio-text'
                              : 'bg-studio-bg border-studio-border hover:border-studio-muted text-studio-muted'
                          }`}
                        >
                          <div
                            style={{ backgroundColor: preset.bg }}
                            className="w-8 h-8 rounded-md border border-white/15 flex items-center justify-center gap-0.5 shrink-0 p-1"
                          >
                            <div
                              style={{ backgroundColor: preset.panel }}
                              className="w-2.5 h-5 rounded-sm"
                            />
                            <div
                              style={{ backgroundColor: preset.accent }}
                              className="w-2.5 h-5 rounded-sm"
                            />
                          </div>
                          <span className="font-medium">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-studio-border">
                  <div className="flex items-center justify-between gap-2 bg-studio-bg border border-studio-border rounded-lg px-2.5 py-2">
                    <span className="text-studio-text">Canvas</span>
                    <ColorPickerPopover
                      color={settings.canvasBgColor}
                      onChange={(hex) => updateSettings({ canvasBgColor: hex })}
                      placement="bottom"
                      align="left"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 bg-studio-bg border border-studio-border rounded-lg px-2.5 py-2">
                    <span className="text-studio-text">Grid Dots</span>
                    <ColorPickerPopover
                      color={settings.gridColor}
                      onChange={(hex) => updateSettings({ gridColor: hex })}
                      placement="bottom"
                      align="left"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 bg-studio-bg border border-studio-border rounded-lg px-2.5 py-2">
                    <span className="text-studio-text">Accent</span>
                    <ColorPickerPopover
                      color={settings.accentColor}
                      onChange={(hex) => updateSettings({ accentColor: hex })}
                      placement="bottom"
                      align="right"
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-studio-border">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <div className="font-medium text-studio-text">
                        Show Background Dot Grid
                      </div>
                      <div className="text-[11px] text-studio-muted">
                        Display subtle reference dots on the infinite board
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.showGrid}
                      onChange={(e) =>
                        updateSettings({ showGrid: e.target.checked })
                      }
                      className="accent-amber-500 w-4 h-4"
                    />
                  </label>

                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <div className="font-medium text-studio-text">
                        Show FPS &amp; Trim Badges on Cards
                      </div>
                      <div className="text-[11px] text-studio-muted">
                        Display metadata badges in card hover headers
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.showCardBadges}
                      onChange={(e) =>
                        updateSettings({ showCardBadges: e.target.checked })
                      }
                      className="accent-amber-500 w-4 h-4"
                    />
                  </label>

                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-medium text-studio-text">
                        Card Selection Outline Width
                      </div>
                      <div className="text-[11px] text-studio-muted">
                        Thickness of the highlight border on selected clips
                      </div>
                    </div>
                    <div className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5">
                      {([1, 2, 3] as const).map((w) => (
                        <button
                          key={w}
                          onClick={() => updateSettings({ cardSelectionWidth: w })}
                          className={`px-2.5 py-0.5 rounded font-mono text-[11px] ${
                            settings.cardSelectionWidth === w
                              ? 'bg-studio-accent text-studio-bg font-semibold'
                              : 'text-studio-muted hover:text-studio-text'
                          }`}
                        >
                          {w}px
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* PERFORMANCE TAB */}
            {activeTab === 'performance' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-medium text-studio-text">
                        Undo History Limit
                      </div>
                      <div className="text-[11px] text-studio-muted">
                        Maximum number of undo steps kept in memory for drawings &amp; arcs
                      </div>
                    </div>
                    <span className="font-mono text-studio-accent font-semibold">
                      {settings.maxUndoHistory} steps
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={200}
                    step={10}
                    value={settings.maxUndoHistory}
                    onChange={(e) =>
                      updateSettings({ maxUndoHistory: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1.5 pt-2 border-t border-studio-border">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-medium text-studio-text">
                        Zoom Sensitivity
                      </div>
                      <div className="text-[11px] text-studio-muted">
                        Scroll-wheel zoom speed on the infinite reference board
                      </div>
                    </div>
                    <span className="font-mono text-studio-text">
                      {settings.zoomSensitivity.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.1}
                    value={settings.zoomSensitivity}
                    onChange={(e) =>
                      updateSettings({ zoomSensitivity: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-studio-border">
                  <div>
                    <div className="font-medium text-studio-text">
                      Board Video Preload
                    </div>
                    <div className="text-[11px] text-studio-muted">
                      Use Metadata for large boards with many clips; Auto for instant playback
                    </div>
                  </div>
                  <select
                    value={settings.videoPreload}
                    onChange={(e) =>
                      updateSettings({
                        videoPreload: e.target.value as 'metadata' | 'auto',
                      })
                    }
                    className="bg-studio-bg border border-studio-border rounded px-2.5 py-1 text-xs text-studio-text outline-none"
                  >
                    <option value="metadata">Metadata (Low RAM)</option>
                    <option value="auto">Auto (Instant Play)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-studio-border">
                  <div>
                    <div className="font-medium text-studio-text">
                      Drawing Canvas DPI Scaling
                    </div>
                    <div className="text-[11px] text-studio-muted">
                      Controls ink sharpness vs GPU fill-rate on high-DPI monitors
                    </div>
                  </div>
                  <select
                    value={settings.canvasDpiMode}
                    onChange={(e) =>
                      updateSettings({
                        canvasDpiMode: e.target.value as 'auto' | '1x' | '2x',
                      })
                    }
                    className="bg-studio-bg border border-studio-border rounded px-2.5 py-1 text-xs text-studio-text outline-none"
                  >
                    <option value="auto">Auto (Display Native)</option>
                    <option value="1x">1x (Max Performance)</option>
                    <option value="2x">2x (Ultra Crisp)</option>
                  </select>
                </div>

                {/* Clear Media Cache */}
                <div className="flex items-center justify-between gap-3 pt-3 border-t border-studio-border">
                  <div>
                    <div className="font-medium text-studio-text">
                      Temporary Media Cache
                    </div>
                    <div className="text-[11px] text-studio-muted">
                      Cached thumbnails, transcoded proxies, and reverse-play files. Clearing never touches your original videos or saved projects.
                    </div>
                    {cacheStats && (
                      <div className="text-[11px] font-mono text-studio-accent mt-1">
                        {(cacheStats.bytes / (1024 * 1024)).toFixed(1)} MB across{' '}
                        {cacheStats.fileCount}{' '}
                        {cacheStats.fileCount === 1 ? 'file' : 'files'}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={handleClearMediaCache}
                    disabled={clearingCache || (cacheStats !== null && cacheStats.fileCount === 0)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-studio-bg hover:bg-red-500/20 border border-studio-border hover:border-red-500/40 text-studio-text hover:text-red-300 disabled:opacity-40 transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{clearingCache ? 'Clearing...' : 'Clear Cache'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* SAVING & LOADING TAB */}
            {activeTab === 'saving' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-studio-text">
                      Auto-Save Interval
                    </div>
                    <div className="text-[11px] text-studio-muted">
                      Automatically saves already-saved `.animstudy` projects when modified
                    </div>
                  </div>
                  <select
                    value={settings.autoSaveMinutes}
                    onChange={(e) =>
                      updateSettings({
                        autoSaveMinutes: Number(e.target.value) as 0 | 2 | 5 | 10,
                      })
                    }
                    className="bg-studio-bg border border-studio-border rounded px-2.5 py-1 text-xs text-studio-text outline-none"
                  >
                    <option value={0}>Off</option>
                    <option value={2}>Every 2 minutes</option>
                    <option value={5}>Every 5 minutes</option>
                    <option value={10}>Every 10 minutes</option>
                  </select>
                </div>

                <label className="flex items-center justify-between pt-2 border-t border-studio-border cursor-pointer">
                  <div>
                    <div className="font-medium text-studio-text">
                      Confirm Unsaved Changes
                    </div>
                    <div className="text-[11px] text-studio-muted">
                      Prompt before closing or switching projects when unsaved edits exist
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.confirmUnsavedChanges}
                    onChange={(e) =>
                      updateSettings({ confirmUnsavedChanges: e.target.checked })
                    }
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between pt-2 border-t border-studio-border cursor-pointer">
                  <div>
                    <div className="font-medium text-studio-text">
                      Open Trim &amp; Edit Pop-Up on Video Import
                    </div>
                    <div className="text-[11px] text-studio-muted">
                      Disable to import dropped videos immediately as full clips
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.showTrimModalOnImport}
                    onChange={(e) =>
                      updateSettings({ showTrimModalOnImport: e.target.checked })
                    }
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>

                <div className="space-y-1.5 pt-2 border-t border-studio-border">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-medium text-studio-text">
                        Max Recent Scenes
                      </div>
                      <div className="text-[11px] text-studio-muted">
                        Number of recent `.animstudy` boards remembered in Open Recent
                      </div>
                    </div>
                    <span className="font-mono text-studio-text">
                      {settings.maxRecentScenes}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={25}
                    step={5}
                    value={settings.maxRecentScenes}
                    onChange={(e) =>
                      updateSettings({ maxRecentScenes: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            )}

            {/* WINDOW & OVERLAY TAB */}
            {activeTab === 'window' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-medium text-studio-text">
                        Default Overlay Opacity
                      </div>
                      <div className="text-[11px] text-studio-muted">
                        Opacity applied when entering Always-on-Top Overlay Mode
                      </div>
                    </div>
                    <span className="font-mono text-studio-accent font-semibold">
                      {Math.round(settings.defaultOverlayOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={settings.defaultOverlayOpacity}
                    onChange={(e) =>
                      updateSettings({
                        defaultOverlayOpacity: Number(e.target.value),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <label className="flex items-center justify-between pt-2 border-t border-studio-border cursor-pointer">
                  <div>
                    <div className="font-medium text-studio-text">
                      Right-Click Drag Moves Window in Overlay Mode
                    </div>
                    <div className="text-[11px] text-studio-muted">
                      Drag anywhere with the right mouse button to reposition the floating overlay
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.overlayRightClickDrag}
                    onChange={(e) =>
                      updateSettings({ overlayRightClickDrag: e.target.checked })
                    }
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between pt-2 border-t border-studio-border cursor-pointer">
                  <div>
                    <div className="font-medium text-studio-text">
                      Auto-Hide Library Sidebar in Study Mode
                    </div>
                    <div className="text-[11px] text-studio-muted">
                      Gives Study Mode maximum viewport space automatically
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoHideSidebarInStudy}
                    onChange={(e) =>
                      updateSettings({ autoHideSidebarInStudy: e.target.checked })
                    }
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>
              </div>
            )}

            {/* KEYBINDINGS TAB */}
            {activeTab === 'keybindings' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-studio-muted">
                    Click any key badge below, then press a single letter or number key to rebind.
                  </p>
                  <button
                    onClick={() => {
                      updateSettings({
                        keybindings: { ...DEFAULT_SCENE_SETTINGS.keybindings },
                      });
                      showToast('Keybindings reset to defaults', 'info');
                    }}
                    className="text-[11px] text-studio-accent hover:underline shrink-0"
                  >
                    Reset Keybindings
                  </button>
                </div>

                <div className="rounded-lg border border-studio-border overflow-hidden divide-y divide-studio-border">
                  {KEYBINDING_ROWS.map((row) => {
                    const isRec = recordingKey === row.action;
                    const currentKey = settings.keybindings[row.action];
                    return (
                      <div
                        key={row.action}
                        className="px-3 py-2 bg-studio-bg/70 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-studio-text font-medium">
                            {row.label}
                          </div>
                          <div className="text-[10px] text-studio-dim">
                            {row.scope}
                          </div>
                        </div>
                        <button
                          onClick={() => setRecordingKey(isRec ? null : row.action)}
                          className={`min-w-[64px] px-2.5 py-1 rounded font-mono text-[11px] uppercase border transition-colors ${
                            isRec
                              ? 'bg-studio-accent text-studio-bg border-studio-accent animate-pulse font-bold'
                              : 'bg-studio-panel border-studio-border hover:border-studio-accent text-studio-text'
                          }`}
                        >
                          {isRec
                            ? 'Press key...'
                            : `${row.prefix || ''}${currentKey}`}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-studio-dim mb-2">
                    Core &amp; Global Shortcuts
                  </div>
                  <div className="rounded-lg border border-studio-border overflow-hidden divide-y divide-studio-border">
                    {FIXED_SHORTCUTS.map((item) => (
                      <div
                        key={item.label}
                        className="px-3 py-1.5 bg-studio-bg/40 flex items-center justify-between text-[11px]"
                      >
                        <span className="text-studio-muted">{item.label}</span>
                        <span className="font-mono text-studio-text bg-studio-panel px-2 py-0.5 rounded border border-studio-border">
                          {item.keys}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* CURRENT SCENE TAB */}
            {activeTab === 'scene' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-studio-muted mb-1">
                    Scene Name
                  </label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="w-full bg-studio-bg border border-studio-border focus:border-studio-accent rounded px-2.5 py-1.5 text-xs text-studio-text outline-none"
                  />
                </div>

                <label className="flex items-center justify-between pt-2 border-t border-studio-border cursor-pointer">
                  <div>
                    <div className="font-medium text-studio-text">
                      Auto-Loop New Clips
                    </div>
                    <div className="text-[11px] text-studio-muted">
                      Enable loop playback by default on imported videos
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.defaultLoop}
                    onChange={(e) =>
                      updateSettings({ defaultLoop: e.target.checked })
                    }
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between pt-2 border-t border-studio-border cursor-pointer">
                  <div>
                    <div className="font-medium text-studio-text">
                      Mute New Clips by Default
                    </div>
                    <div className="text-[11px] text-studio-muted">
                      Start imported board cards muted
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.defaultMuted}
                    onChange={(e) =>
                      updateSettings({ defaultMuted: e.target.checked })
                    }
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>

                <div className="pt-2 border-t border-studio-border">
                  <button
                    onClick={() => {
                      resetCamera();
                      showToast('Board camera reset to 100%', 'info');
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-studio-panel hover:bg-studio-elevated border border-studio-border text-studio-text transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Board Camera (100%)</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-studio-panel border-t border-studio-border flex items-center justify-between shrink-0">
          <button
            onClick={() => {
              resetSettings();
              showToast('All settings restored to defaults', 'info');
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs bg-studio-bg hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restore Defaults</span>
          </button>

          <button
            onClick={() => setSceneSettingsOpen(false)}
            className="px-4 py-1.5 rounded text-xs font-semibold bg-studio-accent hover:bg-studio-accentHover text-studio-bg transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
