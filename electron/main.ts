import {
  app,
  BrowserWindow,
  globalShortcut,
  nativeImage,
  protocol,
  type NativeImage,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ShortcutStatus } from '../src/types/models';
import { registerIpcHandlers } from './ipc';

// Suppress noisy benign Chromium FFmpeg demuxer logs (e.g. Unsupported pixel format: -1)
app.commandLine.appendSwitch('log-level', '3');

// Register custom privileged scheme BEFORE app.whenReady()
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'anilyze-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
      bypassCSP: true,
    },
  },
]);

const MIME_MAP: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
};

let mainWindow: BrowserWindow | null = null;
let allowWindowClose = false;
let isOverlayMode = false;
let isClickThrough = false;
let currentOpacity = 1.0;
let pendingOpenProjectPath: string | null = null;
let shortcutStatus: ShortcutStatus = {
  overlayShortcutRegistered: false,
  clickThroughShortcutRegistered: false,
};

function extractAnimStudyPathFromArgv(argv: string[]): string | null {
  for (const arg of argv) {
    if (
      typeof arg === 'string' &&
      arg.toLowerCase().endsWith('.animstudy') &&
      fs.existsSync(arg)
    ) {
      return arg;
    }
  }
  return null;
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_MAP[ext] || 'application/octet-stream';
}

function registerMediaProtocol(): void {
  protocol.handle('anilyze-media', async (request) => {
    try {
      const parsedUrl = new URL(request.url);
      const rawPath = parsedUrl.searchParams.get('path');
      if (!rawPath) {
        return new Response('Missing path parameter', { status: 400 });
      }

      const filePath = decodeURIComponent(rawPath);
      if (!fs.existsSync(filePath)) {
        return new Response('File not found', { status: 404 });
      }

      const stat = await fs.promises.stat(filePath);
      const fileSize = stat.size;
      const contentType = getMimeType(filePath);
      const rangeHeader = request.headers.get('range');

      if (rangeHeader) {
        const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
        if (!match) {
          return new Response('Invalid Range header', {
            status: 416,
            headers: { 'Content-Range': `bytes */${fileSize}` },
          });
        }

        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), fileSize - 1) : fileSize - 1;

        if (isNaN(start) || isNaN(end) || start > end || start >= fileSize) {
          return new Response('Requested range not satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${fileSize}` },
          });
        }

        const chunkSize = end - start + 1;
        const nodeStream = fs.createReadStream(filePath, { start, end });
        const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

        return new Response(webStream, {
          status: 206,
          headers: {
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(chunkSize),
            'Content-Type': contentType,
            'Cache-Control': 'no-cache',
          },
        });
      }

      const nodeStream = fs.createReadStream(filePath);
      const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
      return new Response(webStream, {
        status: 200,
        headers: {
          'Accept-Ranges': 'bytes',
          'Content-Length': String(fileSize),
          'Content-Type': contentType,
          'Cache-Control': 'no-cache',
        },
      });
    } catch (err) {
      console.error('[Anilyze] anilyze-media protocol error:', err);
      return new Response('Internal media error', { status: 500 });
    }
  });
}

function applyClickThrough(enabled: boolean): boolean {
  isClickThrough = enabled;
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (enabled) {
      mainWindow.setIgnoreMouseEvents(true, { forward: true });
    } else {
      mainWindow.setIgnoreMouseEvents(false);
    }
  }
  return isClickThrough;
}

function applyOpacity(opacity: number): number {
  const clamped = Math.max(0.2, Math.min(1.0, opacity));
  currentOpacity = clamped;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setOpacity(clamped);
  }
  return currentOpacity;
}

function applyOverlayMode(enabled: boolean, targetOpacity?: number): boolean {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (enabled === isOverlayMode) return isOverlayMode;

  isOverlayMode = enabled;

  if (enabled) {
    // Always-on-Top Overlay: stay pinned over all apps using configured overlay opacity
    const nextOpacity =
      typeof targetOpacity === 'number'
        ? Math.max(0.2, Math.min(1.0, targetOpacity))
        : 1.0;
    mainWindow.setMinimumSize(300, 200);
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    mainWindow.setOpacity(nextOpacity);
    currentOpacity = nextOpacity;
  } else {
    // Safety guarantee: auto-disable click-through whenever exiting Overlay Mode
    if (isClickThrough) {
      applyClickThrough(false);
      mainWindow.webContents.send('anilyze:click-through-changed', false);
    }

    mainWindow.setAlwaysOnTop(false);
    mainWindow.setVisibleOnAllWorkspaces(false);
    mainWindow.setOpacity(1.0);
    currentOpacity = 1.0;
    mainWindow.setMinimumSize(860, 540);
  }

  return isOverlayMode;
}

function toggleFullscreen(): boolean {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
}

function registerGlobalShortcuts(): void {
  const overlayOk = globalShortcut.register('CommandOrControl+Shift+O', () => {
    const next = applyOverlayMode(!isOverlayMode);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('anilyze:overlay-changed', next);
    }
  });

  const clickThroughOk = globalShortcut.register('CommandOrControl+Shift+T', () => {
    // Allow click-through toggle (primarily useful in Overlay Mode, or anytime)
    const next = applyClickThrough(!isClickThrough);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('anilyze:click-through-changed', next);
    }
  });

  shortcutStatus = {
    overlayShortcutRegistered: overlayOk,
    clickThroughShortcutRegistered: clickThroughOk,
  };

  if (!overlayOk) {
    console.warn('[Anilyze] Could not register global shortcut Ctrl+Shift+O');
  }
  if (!clickThroughOk) {
    console.warn('[Anilyze] Could not register global shortcut Ctrl+Shift+T');
  }
}

function resolveAppIcon(): NativeImage | undefined {
  const candidates = [
    path.join(__dirname, '../public/anilyze-logo.png'),
    path.join(__dirname, '../dist/anilyze-logo.png'),
    path.join(__dirname, '../build/icon.ico'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) return img;
    }
  }
  return undefined;
}

function createWindow(): void {
  const appIcon = resolveAppIcon();
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 860,
    minHeight: 540,
    frame: false,
    icon: appIcon,
    backgroundColor: '#16171a',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  if (appIcon) {
    mainWindow.setIcon(appIcon);
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('anilyze:maximized-changed', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('anilyze:maximized-changed', false);
  });

  mainWindow.on('close', (e) => {
    if (!allowWindowClose && mainWindow && !mainWindow.isDestroyed()) {
      e.preventDefault();
      mainWindow.webContents.send('anilyze:request-close');
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.setAppUserModelId('com.anilyze.app');

pendingOpenProjectPath = extractAnimStudyPathFromArgv(process.argv.slice(1));

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    const filePath = extractAnimStudyPathFromArgv(commandLine);
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      if (filePath) {
        mainWindow.webContents.send('anilyze:open-project-file', filePath);
      }
    } else if (filePath) {
      pendingOpenProjectPath = filePath;
    }
  });

  app.whenReady().then(() => {
    registerMediaProtocol();

    registerIpcHandlers({
      getWindow: () => mainWindow,
      setOverlayMode: applyOverlayMode,
      setOpacity: applyOpacity,
      setClickThrough: applyClickThrough,
      toggleFullscreen,
      getShortcutStatus: () => shortcutStatus,
      consumePendingProjectFile: () => {
        const p = pendingOpenProjectPath;
        pendingOpenProjectPath = null;
        return p;
      },
      forceCloseWindow: () => {
        allowWindowClose = true;
        mainWindow?.close();
      },
    });

    registerGlobalShortcuts();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
