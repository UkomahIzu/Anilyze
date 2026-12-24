import React from 'react';
import {
  AlertTriangle,
  Copy,
  Minus,
  MousePointerClick,
  PanelLeft,
  Pin,
  PinOff,
  Settings,
  Square,
  X,
} from 'lucide-react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';

export const TopBar: React.FC = () => {
  const {
    mode,
    sidebarOpen,
    toggleSidebar,
    overlayMode,
    toggleOverlayMode,
    opacity,
    setOpacity,
    clickThrough,
    toggleClickThrough,
    isMaximized,
    shortcutWarning,
    setSceneSettingsOpen,
  } = useUIStore();

  const { projectName, isDirty } = useProjectStore();

  if (overlayMode) {
    return <OverlayFloatingBar />;
  }

  return (
    <header className="h-10 shrink-0 bg-studio-surface border-b border-studio-border flex items-center justify-between px-2 select-none app-drag-region z-40">
      {/* Left: Sidebar Toggle + Brand + Mode */}
      <div className="flex items-center gap-2 app-no-drag">
        <button
          onClick={toggleSidebar}
          title={sidebarOpen ? 'Hide Library Sidebar' : 'Show Library Sidebar'}
          className={`p-1.5 rounded transition-colors ${
            sidebarOpen
              ? 'bg-studio-elevated text-studio-text'
              : 'text-studio-muted hover:text-studio-text hover:bg-studio-panel'
          }`}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 pl-1 pr-2">
          <img
            src="./anilyze-logo.png"
            alt="Anilyze"
            className="w-5 h-5 object-contain"
          />
          <span className="font-semibold text-sm tracking-tight text-studio-text">
            Anilyze
          </span>
        </div>

        <span
          className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
            mode === 'study'
              ? 'bg-studio-blue/15 text-blue-300 border-blue-500/30'
              : 'bg-studio-panel text-studio-muted border-studio-border'
          }`}
        >
          {mode === 'study' ? 'Study Mode' : 'Reference Board'}
        </span>

        <span className="text-xs text-studio-muted truncate max-w-[200px] ml-1">
          {projectName}
          {isDirty ? ' *' : ''}
        </span>
      </div>

      {/* Right: Overlay / Opacity / Click-Through + Window Controls */}
      <div className="flex items-center gap-2 app-no-drag">
        {shortcutWarning && (
          <div
            title={shortcutWarning}
            className="flex items-center gap-1 text-[11px] text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-0.5"
          >
            <AlertTriangle className="w-3 h-3" />
            <span>Hotkey conflict</span>
          </div>
        )}

        {/* Opacity Slider */}
        <div
          className="flex items-center gap-1.5 bg-studio-panel border border-studio-border rounded px-2 py-1"
          title="Window Opacity (20%–100%)"
        >
          <span className="text-[10px] uppercase tracking-wider text-studio-muted">
            Opacity
          </span>
          <input
            type="range"
            min={0.2}
            max={1}
            step={0.05}
            value={opacity}
            onChange={(e) => setOpacity(parseFloat(e.target.value))}
            className="studio-slider w-16"
          />
          <span className="text-[11px] font-mono text-studio-text w-8 text-right">
            {Math.round(opacity * 100)}%
          </span>
        </div>

        {/* Click-Through Toggle */}
        <button
          onClick={toggleClickThrough}
          title="Toggle Click-Through Mode (Ctrl+Shift+T)"
          className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium border transition-colors ${
            clickThrough
              ? 'bg-red-500/20 text-red-300 border-red-500/50'
              : 'bg-studio-panel text-studio-muted border-studio-border hover:text-studio-text hover:bg-studio-elevated'
          }`}
        >
          <MousePointerClick className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Click-Through</span>
        </button>

        {/* Overlay Mode Toggle */}
        <button
          onClick={toggleOverlayMode}
          title="Toggle Always-on-Top Overlay Mode (Ctrl+Shift+O)"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-studio-accent/15 text-studio-accent border border-studio-accent/40 hover:bg-studio-accent/25 transition-colors"
        >
          <Pin className="w-3.5 h-3.5" />
          <span>Overlay</span>
        </button>

        {/* Settings Button */}
        <button
          onClick={() => setSceneSettingsOpen(true)}
          title="Settings (Appearance, Performance, Saving, Window, Shortcuts)"
          className="p-1.5 rounded bg-studio-panel hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text transition-colors"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-5 bg-studio-border mx-1" />

        {/* Native Window Controls */}
        <div className="flex items-center">
          <button
            onClick={() => window.anilyzeAPI.minimizeWindow()}
            title="Minimize"
            className="w-8 h-8 flex items-center justify-center rounded hover:bg-studio-elevated text-studio-muted hover:text-studio-text transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => window.anilyzeAPI.maximizeWindow()}
            title={isMaximized ? 'Restore' : 'Maximize'}
            className="w-8 h-8 flex items-center justify-center rounded hover:bg-studio-elevated text-studio-muted hover:text-studio-text transition-colors"
          >
            {isMaximized ? (
              <Copy className="w-3 h-3" />
            ) : (
              <Square className="w-3 h-3" />
            )}
          </button>
          <button
            onClick={() => window.anilyzeAPI.closeWindow()}
            title="Close"
            className="w-8 h-8 flex items-center justify-center rounded hover:bg-red-600 text-studio-muted hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};

const OverlayFloatingBar: React.FC = () => {
  const {
    opacity,
    setOpacity,
    clickThrough,
    toggleClickThrough,
    toggleOverlayMode,
    isMaximized,
  } = useUIStore();

  return (
    <div className="fixed top-0 left-0 right-0 z-50 pointer-events-none">
      {/* Compact solid bar visible on hover in Always-on-Top Overlay Mode */}
      <div className="group pointer-events-auto">
        <div className="h-8 px-2.5 bg-studio-surface border-b border-studio-accent/50 flex items-center justify-between gap-2 app-drag-region opacity-0 hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-studio-accent">
            <Pin className="w-3 h-3" />
            <span>Always on Top</span>
            {clickThrough && (
              <span className="ml-1 px-1.5 py-0.5 rounded bg-red-500/25 text-red-200 border border-red-500/40 text-[10px]">
                Click-Through ON (Ctrl+Shift+T)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 app-no-drag">
            <div className="flex items-center gap-1">
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={opacity}
                onChange={(e) => setOpacity(parseFloat(e.target.value))}
                className="studio-slider w-14"
                title="Overlay Opacity"
              />
              <span className="text-[10px] font-mono text-studio-muted w-7">
                {Math.round(opacity * 100)}%
              </span>
            </div>

            <button
              onClick={toggleClickThrough}
              title="Toggle Click-Through (Ctrl+Shift+T)"
              className={`p-1 rounded transition-colors ${
                clickThrough
                  ? 'bg-red-500/30 text-red-200'
                  : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
              }`}
            >
              <MousePointerClick className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={toggleOverlayMode}
              title="Exit Overlay Mode (Ctrl+Shift+O)"
              className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] bg-studio-elevated hover:bg-studio-hover text-studio-text transition-colors"
            >
              <PinOff className="w-3 h-3" />
              <span>Exit</span>
            </button>

            <div className="w-px h-4 bg-studio-border mx-0.5" />

            {/* Window Controls (Minimize / Maximize-Restore / Close) */}
            <div className="flex items-center">
              <button
                onClick={() => window.anilyzeAPI.minimizeWindow()}
                title="Minimize"
                className="w-7 h-7 flex items-center justify-center rounded hover:bg-studio-elevated text-studio-muted hover:text-studio-text transition-colors"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => window.anilyzeAPI.maximizeWindow()}
                title={isMaximized ? 'Restore' : 'Maximize'}
                className="w-7 h-7 flex items-center justify-center rounded hover:bg-studio-elevated text-studio-muted hover:text-studio-text transition-colors"
              >
                {isMaximized ? (
                  <Copy className="w-3 h-3" />
                ) : (
                  <Square className="w-3 h-3" />
                )}
              </button>
              <button
                onClick={() => window.anilyzeAPI.closeWindow()}
                title="Close"
                className="w-7 h-7 flex items-center justify-center rounded hover:bg-red-600 text-studio-muted hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
