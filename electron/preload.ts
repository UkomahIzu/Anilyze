import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { AnimStudyProject, LibraryDatabase } from '../src/types/models';

contextBridge.exposeInMainWorld('anilyzeAPI', {
  // Window & Overlay
  setOverlayMode: (enabled: boolean, targetOpacity?: number) =>
    ipcRenderer.invoke('window:setOverlayMode', enabled, targetOpacity),
  setOpacity: (opacity: number) => ipcRenderer.invoke('window:setOpacity', opacity),
  setClickThrough: (enabled: boolean) =>
    ipcRenderer.invoke('window:setClickThrough', enabled),
  toggleFullscreen: () => ipcRenderer.invoke('window:toggleFullscreen'),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  confirmCloseWindow: () => ipcRenderer.invoke('window:confirmClose'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  getWindowBounds: () => ipcRenderer.invoke('window:getBounds'),
  setWindowPosition: (x: number, y: number) =>
    ipcRenderer.send('window:setPosition', x, y),
  getShortcutStatus: () => ipcRenderer.invoke('window:getShortcutStatus'),

  onOverlayToggle: (cb: (enabled: boolean) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, enabled: boolean) => cb(enabled);
    ipcRenderer.on('anilyze:overlay-changed', listener);
    return () => ipcRenderer.removeListener('anilyze:overlay-changed', listener);
  },
  onClickThroughToggle: (cb: (enabled: boolean) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, enabled: boolean) => cb(enabled);
    ipcRenderer.on('anilyze:click-through-changed', listener);
    return () => ipcRenderer.removeListener('anilyze:click-through-changed', listener);
  },
  onMaximizedChange: (cb: (maximized: boolean) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, maximized: boolean) => cb(maximized);
    ipcRenderer.on('anilyze:maximized-changed', listener);
    return () => ipcRenderer.removeListener('anilyze:maximized-changed', listener);
  },
  onCloseRequested: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('anilyze:request-close', listener);
    return () => ipcRenderer.removeListener('anilyze:request-close', listener);
  },
  onOpenProjectFile: (cb: (filePath: string) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, filePath: string) => cb(filePath);
    ipcRenderer.on('anilyze:open-project-file', listener);
    return () => ipcRenderer.removeListener('anilyze:open-project-file', listener);
  },

  // Media / FFmpeg
  probeVideo: (filePath: string) => ipcRenderer.invoke('media:probeVideo', filePath),
  generateThumbnail: (videoId: string, filePath: string) =>
    ipcRenderer.invoke('media:generateThumbnail', videoId, filePath),
  ensurePlayableProxy: (videoId: string, filePath: string) =>
    ipcRenderer.invoke('media:ensurePlayableProxy', videoId, filePath),
  buildReverseProxy: (videoId: string, filePath: string) =>
    ipcRenderer.invoke('media:buildReverseProxy', videoId, filePath),
  getMediaUrl: (filePath: string) =>
    `anilyze-media://local?path=${encodeURIComponent(filePath)}`,
  checkFileExists: (filePath: string) =>
    ipcRenderer.invoke('media:checkFileExists', filePath),
  saveVoiceNote: (noteId: string, buffer: Uint8Array) =>
    ipcRenderer.invoke('media:saveVoiceNote', noteId, buffer),
  deleteVoiceNote: (filePath: string) =>
    ipcRenderer.invoke('media:deleteVoiceNote', filePath),

  // Library & Projects
  loadLibrary: () => ipcRenderer.invoke('library:load'),
  saveLibrary: (data: LibraryDatabase) => ipcRenderer.invoke('library:save', data),
  openVideoDialog: () => ipcRenderer.invoke('dialog:openVideo'),
  relocateFileDialog: () => ipcRenderer.invoke('dialog:relocateFile'),
  openProjectDialog: () => ipcRenderer.invoke('project:openDialog'),
  readProjectFile: (filePath: string) =>
    ipcRenderer.invoke('project:readFile', filePath),
  saveProject: (filePath: string, project: AnimStudyProject) =>
    ipcRenderer.invoke('project:save', filePath, project),
  saveProjectAsDialog: (defaultName: string, project: AnimStudyProject) =>
    ipcRenderer.invoke('project:saveAsDialog', defaultName, project),
  consumePendingProjectFile: () =>
    ipcRenderer.invoke('project:consumePendingFile'),
  getMediaCacheStats: () => ipcRenderer.invoke('cache:getStats'),
  clearMediaCache: () => ipcRenderer.invoke('cache:clear'),
  getAppVersion: () => ipcRenderer.invoke('app:getVersion'),
  checkForUpdates: () => ipcRenderer.invoke('app:checkForUpdates'),
  downloadAndInstallUpdate: (downloadUrl: string, assetName: string) =>
    ipcRenderer.invoke('app:downloadAndInstallUpdate', downloadUrl, assetName),
  cancelUpdateDownload: () => ipcRenderer.invoke('app:cancelUpdateDownload'),
  onUpdateProgress: (
    cb: (progress: {
      phase: 'downloading' | 'launching' | 'error' | 'cancelled';
      percent: number;
      downloadedBytes: number;
      totalBytes: number;
      error?: string;
    }) => void
  ) => {
    const listener = (
      _e: Electron.IpcRendererEvent,
      progress: {
        phase: 'downloading' | 'launching' | 'error' | 'cancelled';
        percent: number;
        downloadedBytes: number;
        totalBytes: number;
        error?: string;
      }
    ) => cb(progress);
    ipcRenderer.on('anilyze:update-progress', listener);
    return () => ipcRenderer.removeListener('anilyze:update-progress', listener);
  },
  openExternalUrl: (url: string) => ipcRenderer.invoke('app:openExternal', url),

  // App Utility — reliable Windows Explorer drag-and-drop file paths
  getPathForFile: (file: File) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
});
