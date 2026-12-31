import { ipcMain, type BrowserWindow } from 'electron';
import type {
  AnimStudyProject,
  LibraryDatabase,
  ShortcutStatus,
} from '../src/types/models';
import {
  buildReverseProxy,
  ensurePlayableProxy,
  generateThumbnail,
  probeVideo,
} from './mediaService';
import {
  cancelUpdateDownload,
  checkForUpdates,
  downloadAndInstallUpdate,
  getAppVersion,
  openExternalUrl,
} from './updateService';
import {
  checkFileExists,
  clearMediaCache,
  deleteVoiceNote,
  getMediaCacheStats,
  loadLibrary,
  openProjectDialog,
  openVideoDialog,
  readProjectFile,
  relocateFileDialog,
  saveLibrary,
  saveProject,
  saveProjectAsDialog,
  saveVoiceNote,
} from './fileService';

export interface WindowController {
  getWindow: () => BrowserWindow | null;
  setOverlayMode: (enabled: boolean, targetOpacity?: number) => boolean;
  setOpacity: (opacity: number) => number;
  setClickThrough: (enabled: boolean) => boolean;
  toggleFullscreen: () => boolean;
  getShortcutStatus: () => ShortcutStatus;
  consumePendingProjectFile: () => string | null;
  forceCloseWindow: () => void;
}

export function registerIpcHandlers(controller: WindowController): void {
  // Window & Overlay
  ipcMain.handle(
    'window:setOverlayMode',
    (_e, enabled: boolean, targetOpacity?: number) =>
      controller.setOverlayMode(enabled, targetOpacity)
  );
  ipcMain.handle('window:setOpacity', (_e, opacity: number) =>
    controller.setOpacity(opacity)
  );
  ipcMain.handle('window:setClickThrough', (_e, enabled: boolean) =>
    controller.setClickThrough(enabled)
  );
  ipcMain.handle('window:toggleFullscreen', () => controller.toggleFullscreen());
  ipcMain.handle('window:minimize', () => {
    controller.getWindow()?.minimize();
  });
  ipcMain.handle('window:maximize', () => {
    const win = controller.getWindow();
    if (!win) return false;
    if (win.isMaximized()) {
      win.unmaximize();
      return false;
    } else {
      win.maximize();
      return true;
    }
  });
  ipcMain.handle('window:close', () => {
    controller.getWindow()?.close();
  });
  ipcMain.handle('window:confirmClose', () => {
    controller.forceCloseWindow();
  });
  ipcMain.handle('window:isMaximized', () => {
    return controller.getWindow()?.isMaximized() ?? false;
  });
  ipcMain.handle('window:getBounds', () => {
    const win = controller.getWindow();
    if (!win || win.isDestroyed()) return { x: 0, y: 0, width: 0, height: 0 };
    return win.getBounds();
  });
  ipcMain.on('window:setPosition', (_e, x: number, y: number) => {
    const win = controller.getWindow();
    if (!win || win.isDestroyed()) return;
    const { width, height } = win.getBounds();
    win.setBounds({ x: Math.round(x), y: Math.round(y), width, height }, false);
  });
  ipcMain.handle('window:getShortcutStatus', () => controller.getShortcutStatus());

  // Media / FFmpeg
  ipcMain.handle('media:probeVideo', (_e, filePath: string) => probeVideo(filePath));
  ipcMain.handle(
    'media:generateThumbnail',
    (_e, videoId: string, filePath: string) => generateThumbnail(videoId, filePath)
  );
  ipcMain.handle(
    'media:ensurePlayableProxy',
    (_e, videoId: string, filePath: string) => ensurePlayableProxy(videoId, filePath)
  );
  ipcMain.handle(
    'media:buildReverseProxy',
    (_e, videoId: string, filePath: string) => buildReverseProxy(videoId, filePath)
  );
  ipcMain.handle('media:checkFileExists', (_e, filePath: string) =>
    checkFileExists(filePath)
  );
  ipcMain.handle(
    'media:saveVoiceNote',
    (_e, noteId: string, buffer: Uint8Array) => saveVoiceNote(noteId, buffer)
  );
  ipcMain.handle('media:deleteVoiceNote', (_e, filePath: string) =>
    deleteVoiceNote(filePath)
  );

  // Library & Projects
  ipcMain.handle('library:load', () => loadLibrary());
  ipcMain.handle('library:save', (_e, data: LibraryDatabase) => saveLibrary(data));
  ipcMain.handle('dialog:openVideo', () => openVideoDialog(controller.getWindow()));
  ipcMain.handle('dialog:relocateFile', () =>
    relocateFileDialog(controller.getWindow())
  );
  ipcMain.handle('project:openDialog', () => openProjectDialog(controller.getWindow()));
  ipcMain.handle('project:readFile', (_e, filePath: string) =>
    readProjectFile(filePath)
  );
  ipcMain.handle(
    'project:save',
    (_e, filePath: string, project: AnimStudyProject) => saveProject(filePath, project)
  );
  ipcMain.handle(
    'project:saveAsDialog',
    (_e, defaultName: string, project: AnimStudyProject) =>
      saveProjectAsDialog(controller.getWindow(), defaultName, project)
  );
  ipcMain.handle('project:consumePendingFile', () =>
    controller.consumePendingProjectFile()
  );

  // Media Cache Management
  ipcMain.handle('cache:getStats', () => getMediaCacheStats());
  ipcMain.handle('cache:clear', () => clearMediaCache());

  // App Info & Update Scanner
  ipcMain.handle('app:getVersion', () => getAppVersion());
  ipcMain.handle('app:checkForUpdates', () => checkForUpdates());
  ipcMain.handle(
    'app:downloadAndInstallUpdate',
    (e, downloadUrl: string, assetName: string) =>
      downloadAndInstallUpdate(downloadUrl, assetName, (progress) => {
        if (!e.sender.isDestroyed()) {
          e.sender.send('anilyze:update-progress', progress);
        }
      })
  );
  ipcMain.handle('app:cancelUpdateDownload', () => cancelUpdateDownload());
  ipcMain.handle('app:openExternal', (_e, url: string) => openExternalUrl(url));
}
