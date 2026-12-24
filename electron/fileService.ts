import { app, BrowserWindow, dialog } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AnimStudyProject, LibraryDatabase } from '../src/types/models';

const DEFAULT_LIBRARY: LibraryDatabase = {
  version: 1,
  folders: [],
  videos: [],
  boards: [],
};

function getLibraryPath(): string {
  return path.join(app.getPath('userData'), 'library.json');
}

async function atomicWriteJson(filePath: string, data: unknown): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.promises.mkdir(dir, { recursive: true });
  const tempPath = `${filePath}.${Date.now()}.tmp`;
  await fs.promises.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf-8');
  await fs.promises.rename(tempPath, filePath);
}

export async function loadLibrary(): Promise<LibraryDatabase> {
  const libPath = getLibraryPath();
  try {
    if (!fs.existsSync(libPath)) {
      return { ...DEFAULT_LIBRARY };
    }
    const raw = await fs.promises.readFile(libPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<LibraryDatabase>;
    return {
      version: 1,
      folders: Array.isArray(parsed.folders) ? parsed.folders : [],
      videos: Array.isArray(parsed.videos) ? parsed.videos : [],
      boards: Array.isArray(parsed.boards) ? parsed.boards : [],
    };
  } catch (err) {
    console.warn('[Anilyze] Failed to read library.json, returning empty library:', err);
    return { ...DEFAULT_LIBRARY };
  }
}

export async function saveLibrary(data: LibraryDatabase): Promise<boolean> {
  try {
    await atomicWriteJson(getLibraryPath(), data);
    return true;
  } catch (err) {
    console.error('[Anilyze] Failed to save library.json:', err);
    return false;
  }
}

export async function saveVoiceNote(
  noteId: string,
  buffer: Uint8Array
): Promise<string | null> {
  try {
    const dir = path.join(app.getPath('userData'), 'voice-notes');
    await fs.promises.mkdir(dir, { recursive: true });
    const outPath = path.join(dir, `${noteId}.webm`);
    await fs.promises.writeFile(outPath, Buffer.from(buffer));
    return outPath;
  } catch (err) {
    console.error('[Anilyze] Failed to save voice note:', err);
    return null;
  }
}

export async function deleteVoiceNote(filePath: string): Promise<boolean> {
  try {
    if (filePath && fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
    }
    return true;
  } catch (err) {
    console.warn('[Anilyze] Failed to delete voice note file:', err);
    return false;
  }
}

export async function checkFileExists(filePath: string): Promise<boolean> {
  if (!filePath) return false;
  try {
    await fs.promises.access(filePath, fs.constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

export async function openVideoDialog(win: BrowserWindow | null): Promise<string[]> {
  const options: Electron.OpenDialogOptions = {
    title: 'Import Animation Reference Videos',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Video & Animation Files',
        extensions: ['mp4', 'webm', 'mov', 'mkv', 'gif'],
      },
      { name: 'All Files', extensions: ['*'] },
    ],
  };
  const result = win
    ? await dialog.showOpenDialog(win, options)
    : await dialog.showOpenDialog(options);
  if (result.canceled) return [];
  return result.filePaths;
}

export async function relocateFileDialog(
  win: BrowserWindow | null
): Promise<string | null> {
  const options: Electron.OpenDialogOptions = {
    title: 'Relocate Missing Video File',
    properties: ['openFile'],
    filters: [
      {
        name: 'Video & Animation Files',
        extensions: ['mp4', 'webm', 'mov', 'mkv', 'gif'],
      },
      { name: 'All Files', extensions: ['*'] },
    ],
  };
  const result = win
    ? await dialog.showOpenDialog(win, options)
    : await dialog.showOpenDialog(options);
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
}

export async function openProjectDialog(
  win: BrowserWindow | null
): Promise<{ filePath: string; project: AnimStudyProject } | null> {
  const options: Electron.OpenDialogOptions = {
    title: 'Open Anilyze Study Project',
    properties: ['openFile'],
    filters: [{ name: 'Anilyze Study Project', extensions: ['animstudy'] }],
  };
  const result = win
    ? await dialog.showOpenDialog(win, options)
    : await dialog.showOpenDialog(options);
  if (result.canceled || result.filePaths.length === 0) return null;
  const filePath = result.filePaths[0];
  try {
    const raw = await fs.promises.readFile(filePath, 'utf-8');
    const project = JSON.parse(raw) as AnimStudyProject;
    return { filePath, project };
  } catch (err) {
    console.error('[Anilyze] Failed to parse selected project file:', err);
    return null;
  }
}

export async function readProjectFile(
  filePath: string
): Promise<AnimStudyProject | null> {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = await fs.promises.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as AnimStudyProject;
  } catch (err) {
    console.error('[Anilyze] Failed to read project file:', err);
    return null;
  }
}

export async function saveProject(
  filePath: string,
  project: AnimStudyProject
): Promise<boolean> {
  try {
    await atomicWriteJson(filePath, project);
    return true;
  } catch (err) {
    console.error('[Anilyze] Failed to save project:', err);
    return false;
  }
}

export async function saveProjectAsDialog(
  win: BrowserWindow | null,
  defaultName: string,
  project: AnimStudyProject
): Promise<string | null> {
  const options: Electron.SaveDialogOptions = {
    title: 'Save Anilyze Study Project',
    defaultPath: `${defaultName || 'Untitled'}.animstudy`,
    filters: [{ name: 'Anilyze Study Project', extensions: ['animstudy'] }],
  };
  const result = win
    ? await dialog.showSaveDialog(win, options)
    : await dialog.showSaveDialog(options);
  if (result.canceled || !result.filePath) return null;
  const ok = await saveProject(result.filePath, project);
  return ok ? result.filePath : null;
}

const CACHE_SUBDIRS = ['thumbnails', 'proxies', 'reverse-cache'] as const;

async function getDirectorySizeBytes(dirPath: string): Promise<{
  bytes: number;
  fileCount: number;
}> {
  if (!fs.existsSync(dirPath)) return { bytes: 0, fileCount: 0 };
  let bytes = 0;
  let fileCount = 0;
  try {
    const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      if (entry.isFile()) {
        const stat = await fs.promises.stat(full);
        bytes += stat.size;
        fileCount += 1;
      } else if (entry.isDirectory()) {
        const sub = await getDirectorySizeBytes(full);
        bytes += sub.bytes;
        fileCount += sub.fileCount;
      }
    }
  } catch {
    // ignore unreadable entries
  }
  return { bytes, fileCount };
}

export async function getMediaCacheStats(): Promise<{
  bytes: number;
  fileCount: number;
}> {
  const base = app.getPath('userData');
  let bytes = 0;
  let fileCount = 0;
  for (const sub of CACHE_SUBDIRS) {
    const res = await getDirectorySizeBytes(path.join(base, sub));
    bytes += res.bytes;
    fileCount += res.fileCount;
  }
  return { bytes, fileCount };
}

export async function clearMediaCache(): Promise<{
  freedBytes: number;
  deletedFiles: number;
}> {
  const before = await getMediaCacheStats();
  const base = app.getPath('userData');
  for (const sub of CACHE_SUBDIRS) {
    const dir = path.join(base, sub);
    if (!fs.existsSync(dir)) continue;
    try {
      const entries = await fs.promises.readdir(dir);
      for (const name of entries) {
        try {
          await fs.promises.rm(path.join(dir, name), {
            recursive: true,
            force: true,
          });
        } catch {
          // skip locked files currently in use
        }
      }
    } catch {
      // ignore
    }
  }
  const after = await getMediaCacheStats();
  return {
    freedBytes: Math.max(0, before.bytes - after.bytes),
    deletedFiles: Math.max(0, before.fileCount - after.fileCount),
  };
}
