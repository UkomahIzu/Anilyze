import type {
  AnimStudyProject,
  LibraryDatabase,
  ShortcutStatus,
  VideoProbeResult,
} from './models';

export interface AnilyzeAPI {
  // Window & Overlay
  setOverlayMode: (enabled: boolean, targetOpacity?: number) => Promise<boolean>;
  setOpacity: (opacity: number) => Promise<number>;
  setClickThrough: (enabled: boolean) => Promise<boolean>;
  toggleFullscreen: () => Promise<boolean>;
  minimizeWindow: () => Promise<void>;
  maximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  confirmCloseWindow: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  getWindowBounds: () => Promise<{ x: number; y: number; width: number; height: number }>;
  setWindowPosition: (x: number, y: number) => void;
  getShortcutStatus: () => Promise<ShortcutStatus>;
  onOverlayToggle: (cb: (enabled: boolean) => void) => () => void;
  onClickThroughToggle: (cb: (enabled: boolean) => void) => () => void;
  onMaximizedChange: (cb: (maximized: boolean) => void) => () => void;
  onCloseRequested: (cb: () => void) => () => void;
  onOpenProjectFile: (cb: (filePath: string) => void) => () => void;

  // Media / FFmpeg
  probeVideo: (filePath: string) => Promise<VideoProbeResult>;
  generateThumbnail: (videoId: string, filePath: string) => Promise<string | null>;
  ensurePlayableProxy: (videoId: string, filePath: string) => Promise<string | null>;
  buildReverseProxy: (videoId: string, filePath: string) => Promise<string | null>;
  getMediaUrl: (filePath: string) => string;
  checkFileExists: (filePath: string) => Promise<boolean>;
  saveVoiceNote: (noteId: string, buffer: Uint8Array) => Promise<string | null>;
  deleteVoiceNote: (filePath: string) => Promise<boolean>;

  // Library & Projects
  loadLibrary: () => Promise<LibraryDatabase>;
  saveLibrary: (data: LibraryDatabase) => Promise<boolean>;
  openVideoDialog: () => Promise<string[]>;
  relocateFileDialog: () => Promise<string | null>;
  openProjectDialog: () => Promise<{ filePath: string; project: AnimStudyProject } | null>;
  readProjectFile: (filePath: string) => Promise<AnimStudyProject | null>;
  saveProject: (filePath: string, project: AnimStudyProject) => Promise<boolean>;
  saveProjectAsDialog: (
    defaultName: string,
    project: AnimStudyProject
  ) => Promise<string | null>;
  consumePendingProjectFile: () => Promise<string | null>;
  getMediaCacheStats: () => Promise<{ bytes: number; fileCount: number }>;
  clearMediaCache: () => Promise<{ freedBytes: number; deletedFiles: number }>;
  getAppVersion: () => Promise<string>;
  checkForUpdates: () => Promise<{
    status: 'update-available' | 'up-to-date' | 'unconfigured' | 'error';
    currentVersion: string;
    latestVersion?: string;
    releaseUrl?: string;
    downloadUrl?: string;
    assetName?: string;
    assetSize?: number;
    releaseNotes?: string;
    error?: string;
  }>;
  downloadAndInstallUpdate: (
    downloadUrl: string,
    assetName: string
  ) => Promise<{ ok: boolean; error?: string }>;
  cancelUpdateDownload: () => Promise<boolean>;
  onUpdateProgress: (
    cb: (progress: {
      phase: 'downloading' | 'launching' | 'error' | 'cancelled';
      percent: number;
      downloadedBytes: number;
      totalBytes: number;
      error?: string;
    }) => void
  ) => () => void;
  openExternalUrl: (url: string) => Promise<boolean>;

  // App Utility
  getPathForFile: (file: File) => string;
}

declare global {
  interface Window {
    anilyzeAPI: AnilyzeAPI;
  }
}

export {};
