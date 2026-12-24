import { useLibraryStore } from '@/store/libraryStore';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore, type PendingImportItem } from '@/store/uiStore';
import {
  getFileExtension,
  getFileNameWithoutExt,
  isSupportedVideoPath,
} from '@/utils/format';

export async function probeAndEnqueueVideos(
  filePaths: string[],
  options: {
    target: 'library' | 'board';
    folderId?: string | null;
    worldX?: number;
    worldY?: number;
  }
): Promise<void> {
  const validPaths = filePaths.filter((p) => p && isSupportedVideoPath(p));
  if (validPaths.length === 0) return;

  const { showTrimModalOnImport } = useUIStore.getState().sceneSettings;

  // If user disabled Import & Trim pop-up in Settings, import directly as full clips
  if (!showTrimModalOnImport) {
    const imported = await useLibraryStore
      .getState()
      .importVideoPaths(validPaths, options.folderId);
    if (options.target === 'board') {
      const addBoard = useProjectStore.getState().addBoardItemFromLibrary;
      imported.forEach((video, i) => {
        addBoard(
          video,
          (options.worldX ?? 320) + i * 36,
          (options.worldY ?? 240) + i * 36
        );
      });
    }
    return;
  }

  const items: PendingImportItem[] = [];
  for (let i = 0; i < validPaths.length; i++) {
    const filePath = validPaths[i];
    const probe = await window.anilyzeAPI.probeVideo(filePath);
    items.push({
      filePath,
      title: getFileNameWithoutExt(filePath),
      detectedFps: probe.detectedFps || 24,
      durationSec: probe.durationSec || 0,
      width: probe.width || 1280,
      height: probe.height || 720,
      format: probe.format || getFileExtension(filePath),
      target: options.target,
      folderId: options.folderId,
      worldX: options.worldX !== undefined ? options.worldX + i * 36 : undefined,
      worldY: options.worldY !== undefined ? options.worldY + i * 36 : undefined,
    });
  }

  if (items.length > 0) {
    useUIStore.getState().enqueueImports(items);
  }
}
