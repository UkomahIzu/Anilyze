import { create } from 'zustand';

export type AppMode = 'board' | 'study';
export type BoardTool = 'select' | 'draw' | 'erase';
export type BoardEraserMode = 'pen' | 'stroke';
export type StudyTool = 'view' | 'brush' | 'eraser' | 'arc' | 'track';
export type StudyGridMode = 'off' | 'thirds' | 'grid';
export type StudyFilterMode = 'none' | 'grayscale' | 'silhouette';

export type ThemePreset = 'studio' | 'obsidian' | 'slate' | 'midnight';

export interface SceneSettings {
  // Scene defaults
  showGrid: boolean;
  defaultLoop: boolean;
  defaultMuted: boolean;

  // Appearance (PureRef-style)
  themePreset: ThemePreset;
  canvasBgColor: string;
  gridColor: string;
  accentColor: string;
  cardSelectionWidth: 1 | 2 | 3;
  showCardBadges: boolean;

  // Performance
  maxUndoHistory: number;
  videoPreload: 'metadata' | 'auto';
  zoomSensitivity: number;
  canvasDpiMode: 'auto' | '1x' | '2x';

  // Saving & Loading
  autoSaveMinutes: 0 | 2 | 5 | 10;
  confirmUnsavedChanges: boolean;
  showTrimModalOnImport: boolean;
  maxRecentScenes: number;

  // Window & Overlay
  defaultOverlayOpacity: number;
  overlayRightClickDrag: boolean;
  autoHideSidebarInStudy: boolean;

  // Customizable Keybindings
  keybindings: {
    selectTool: string;
    drawTool: string;
    eraserTool: string;
    arcTool: string;
    groupBox: string;
    stickyNote: string;
    frameSelection: string;
    copy: string;
    paste: string;
    duplicate: string;
    loopIn: string;
    loopOut: string;
    markerKey: string;
    markerExtreme: string;
    markerBreakdown: string;
    markerHold: string;
  };
}

export const DEFAULT_SCENE_SETTINGS: SceneSettings = {
  showGrid: true,
  defaultLoop: true,
  defaultMuted: true,
  themePreset: 'studio',
  canvasBgColor: '#16171a',
  gridColor: '#2d323b',
  accentColor: '#f59e0b',
  cardSelectionWidth: 2,
  showCardBadges: true,
  maxUndoHistory: 50,
  videoPreload: 'metadata',
  zoomSensitivity: 1.0,
  canvasDpiMode: 'auto',
  autoSaveMinutes: 0,
  confirmUnsavedChanges: true,
  showTrimModalOnImport: true,
  maxRecentScenes: 15,
  defaultOverlayOpacity: 1.0,
  overlayRightClickDrag: true,
  autoHideSidebarInStudy: false,
  keybindings: {
    selectTool: 'v',
    drawTool: 'b',
    eraserTool: 'e',
    arcTool: 'a',
    groupBox: 'c',
    stickyNote: 'n',
    frameSelection: 'f',
    copy: 'c',
    paste: 'v',
    duplicate: 'd',
    loopIn: 'i',
    loopOut: 'o',
    markerKey: '1',
    markerExtreme: '2',
    markerBreakdown: '3',
    markerHold: '4',
  },
};

const SETTINGS_STORAGE_KEY = 'anilyze:settings:v1';

function loadPersistedSettings(): SceneSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SCENE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<SceneSettings>;
    return {
      ...DEFAULT_SCENE_SETTINGS,
      ...parsed,
      keybindings: {
        ...DEFAULT_SCENE_SETTINGS.keybindings,
        ...(parsed.keybindings || {}),
      },
    };
  } catch {
    return { ...DEFAULT_SCENE_SETTINGS };
  }
}

function persistSettings(settings: SceneSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export interface PendingImportItem {
  filePath: string;
  title: string;
  detectedFps: number;
  durationSec: number;
  width: number;
  height: number;
  format: string;
  target: 'library' | 'board';
  folderId?: string | null;
  worldX?: number;
  worldY?: number;
}

export type PendingUnsavedAction =
  | { kind: 'new' }
  | { kind: 'open' }
  | { kind: 'openPath'; filePath: string }
  | { kind: 'close' }
  | null;

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'success' | 'info' | 'error';
}

interface UIState {
  mode: AppMode;
  sidebarOpen: boolean;
  sidebarOpenBeforeOverlay: boolean;
  overlayMode: boolean;
  opacity: number; // 0.2 .. 1.0
  clickThrough: boolean;
  isMaximized: boolean;
  shortcutWarning: string | null;
  sceneSettings: SceneSettings;
  sceneSettingsOpen: boolean;
  importQueue: PendingImportItem[];
  editingBoardItemId: string | null;
  pendingUnsavedAction: PendingUnsavedAction;
  toasts: ToastMessage[];
  boardTool: BoardTool;
  boardEraserMode: BoardEraserMode;
  boardBrushColor: string;
  boardBrushSize: number;

  // Phase 3 Study Mode tool & visual aid state
  studyTool: StudyTool;
  studyColor: string;
  studyBrushSize: number;
  studyUsePressure: boolean;
  studyPersistent: boolean; // false = frame-locked, true = persistent (frame: null)
  studyFlipH: boolean;
  studyFlipV: boolean;
  studyGridMode: StudyGridMode;
  studyFilterMode: StudyFilterMode;
  studyOnionVideo: boolean;
  studyOnionDrawings: boolean;
  studyOnionTint: boolean;
  studyStepCadence: 1 | 2 | 3; // On 1s, On 2s, On 3s
  studyTrackAutoStep: boolean;

  setMode: (mode: AppMode) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setIsMaximized: (maximized: boolean) => void;
  setShortcutWarning: (msg: string | null) => void;
  updateSceneSettings: (patch: Partial<SceneSettings>) => void;
  updateKeybinding: (
    action: keyof SceneSettings['keybindings'],
    key: string
  ) => void;
  resetSceneSettings: () => void;
  setSceneSettingsOpen: (open: boolean) => void;
  enqueueImports: (items: PendingImportItem[]) => void;
  shiftImportQueue: () => void;
  clearImportQueue: () => void;
  setEditingBoardItemId: (id: string | null) => void;
  setPendingUnsavedAction: (action: PendingUnsavedAction) => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  setBoardTool: (tool: BoardTool) => void;
  setBoardEraserMode: (mode: BoardEraserMode) => void;
  setBoardBrushColor: (color: string) => void;
  setBoardBrushSize: (size: number) => void;

  setStudyTool: (tool: StudyTool) => void;
  setStudyColor: (color: string) => void;
  setStudyBrushSize: (size: number) => void;
  setStudyUsePressure: (enabled: boolean) => void;
  setStudyPersistent: (persistent: boolean) => void;
  toggleStudyFlipH: () => void;
  toggleStudyFlipV: () => void;
  cycleStudyGridMode: () => void;
  cycleStudyFilterMode: () => void;
  setStudyOnionVideo: (enabled: boolean) => void;
  setStudyOnionDrawings: (enabled: boolean) => void;
  setStudyOnionTint: (enabled: boolean) => void;
  setStudyStepCadence: (cadence: 1 | 2 | 3) => void;
  setStudyTrackAutoStep: (enabled: boolean) => void;
  resetStudyVisualAids: () => void;

  // Synced with Electron main process
  syncOverlayState: (enabled: boolean) => void;
  syncClickThroughState: (enabled: boolean) => void;
  toggleOverlayMode: () => Promise<void>;
  setOverlayMode: (enabled: boolean) => Promise<void>;
  setOpacity: (opacity: number) => Promise<void>;
  toggleClickThrough: () => Promise<void>;
  setClickThrough: (enabled: boolean) => Promise<void>;
}

export const useUIStore = create<UIState>((set, get) => ({
  mode: 'board',
  sidebarOpen: true,
  sidebarOpenBeforeOverlay: true,
  overlayMode: false,
  opacity: 1,
  clickThrough: false,
  isMaximized: false,
  shortcutWarning: null,
  sceneSettings: loadPersistedSettings(),
  sceneSettingsOpen: false,
  importQueue: [],
  editingBoardItemId: null,
  pendingUnsavedAction: null,
  toasts: [],
  boardTool: 'select',
  boardEraserMode: 'pen',
  boardBrushColor: '#f59e0b',
  boardBrushSize: 4,

  studyTool: 'brush',
  studyColor: '#f59e0b',
  studyBrushSize: 4,
  studyUsePressure: true,
  studyPersistent: false,
  studyFlipH: false,
  studyFlipV: false,
  studyGridMode: 'off',
  studyFilterMode: 'none',
  studyOnionVideo: true,
  studyOnionDrawings: true,
  studyOnionTint: false,
  studyStepCadence: 1,
  studyTrackAutoStep: true,

  setMode: (mode) => set({ mode }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setIsMaximized: (maximized) => set({ isMaximized: maximized }),
  setShortcutWarning: (msg) => set({ shortcutWarning: msg }),
  updateSceneSettings: (patch) =>
    set((s) => {
      const next = { ...s.sceneSettings, ...patch };
      persistSettings(next);
      return { sceneSettings: next };
    }),
  updateKeybinding: (action, key) =>
    set((s) => {
      const next: SceneSettings = {
        ...s.sceneSettings,
        keybindings: { ...s.sceneSettings.keybindings, [action]: key },
      };
      persistSettings(next);
      return { sceneSettings: next };
    }),
  resetSceneSettings: () => {
    const next = {
      ...DEFAULT_SCENE_SETTINGS,
      keybindings: { ...DEFAULT_SCENE_SETTINGS.keybindings },
    };
    persistSettings(next);
    set({ sceneSettings: next });
  },
  setSceneSettingsOpen: (open) => set({ sceneSettingsOpen: open }),
  enqueueImports: (items) =>
    set((s) => ({ importQueue: [...s.importQueue, ...items] })),
  shiftImportQueue: () =>
    set((s) => ({ importQueue: s.importQueue.slice(1) })),
  clearImportQueue: () => set({ importQueue: [] }),
  setEditingBoardItemId: (id) => set({ editingBoardItemId: id }),
  setPendingUnsavedAction: (action) => set({ pendingUnsavedAction: action }),
  showToast: (text, tone = 'success') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts, { id, text, tone }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 2600);
  },
  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setBoardTool: (tool) => set({ boardTool: tool }),
  setBoardEraserMode: (mode) => set({ boardEraserMode: mode }),
  setBoardBrushColor: (color) => set({ boardBrushColor: color }),
  setBoardBrushSize: (size) =>
    set({ boardBrushSize: Math.max(1, Math.min(32, size)) }),

  setStudyTool: (tool) => set({ studyTool: tool }),
  setStudyColor: (color) => set({ studyColor: color }),
  setStudyBrushSize: (size) =>
    set({ studyBrushSize: Math.max(1, Math.min(36, size)) }),
  setStudyUsePressure: (enabled) => set({ studyUsePressure: enabled }),
  setStudyPersistent: (persistent) => set({ studyPersistent: persistent }),
  toggleStudyFlipH: () => set((s) => ({ studyFlipH: !s.studyFlipH })),
  toggleStudyFlipV: () => set((s) => ({ studyFlipV: !s.studyFlipV })),
  cycleStudyGridMode: () =>
    set((s) => ({
      studyGridMode:
        s.studyGridMode === 'off'
          ? 'thirds'
          : s.studyGridMode === 'thirds'
          ? 'grid'
          : 'off',
    })),
  cycleStudyFilterMode: () =>
    set((s) => ({
      studyFilterMode:
        s.studyFilterMode === 'none'
          ? 'grayscale'
          : s.studyFilterMode === 'grayscale'
          ? 'silhouette'
          : 'none',
    })),
  setStudyOnionVideo: (enabled) => set({ studyOnionVideo: enabled }),
  setStudyOnionDrawings: (enabled) => set({ studyOnionDrawings: enabled }),
  setStudyOnionTint: (enabled) => set({ studyOnionTint: enabled }),
  setStudyStepCadence: (cadence) => set({ studyStepCadence: cadence }),
  setStudyTrackAutoStep: (enabled) => set({ studyTrackAutoStep: enabled }),
  resetStudyVisualAids: () =>
    set({
      studyFlipH: false,
      studyFlipV: false,
      studyGridMode: 'off',
      studyFilterMode: 'none',
    }),

  syncOverlayState: (enabled) => {
    if (enabled) {
      const targetOpacity = Math.max(
        0.2,
        Math.min(1, get().sceneSettings.defaultOverlayOpacity ?? 1)
      );
      set((s) => ({
        overlayMode: true,
        opacity: targetOpacity,
        sidebarOpenBeforeOverlay: s.sidebarOpen,
        sidebarOpen: false,
      }));
      window.anilyzeAPI.setOpacity(targetOpacity);
    } else {
      set((s) => ({
        overlayMode: false,
        opacity: 1,
        clickThrough: false,
        sidebarOpen: s.sidebarOpenBeforeOverlay,
      }));
    }
  },

  syncClickThroughState: (enabled) => set({ clickThrough: enabled }),

  toggleOverlayMode: async () => {
    const next = !get().overlayMode;
    await get().setOverlayMode(next);
  },

  setOverlayMode: async (enabled) => {
    const targetOpacity = get().sceneSettings.defaultOverlayOpacity ?? 1;
    const result = await window.anilyzeAPI.setOverlayMode(
      enabled,
      enabled ? targetOpacity : 1
    );
    get().syncOverlayState(result);
  },

  setOpacity: async (opacity) => {
    const clamped = Math.max(0.2, Math.min(1, opacity));
    set({ opacity: clamped });
    await window.anilyzeAPI.setOpacity(clamped);
  },

  toggleClickThrough: async () => {
    const next = !get().clickThrough;
    await get().setClickThrough(next);
  },

  setClickThrough: async (enabled) => {
    const result = await window.anilyzeAPI.setClickThrough(enabled);
    set({ clickThrough: result });
  },
}));
