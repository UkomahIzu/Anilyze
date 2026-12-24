import { create } from 'zustand';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import type {
  BoardReference,
  LibraryDatabase,
  LibraryFolder,
  LibraryVideoItem,
  VoiceNote,
} from '@/types/models';
import {
  generateId,
  getFileExtension,
  getFileNameWithoutExt,
  isSupportedVideoPath,
} from '@/utils/format';

interface LibraryState {
  folders: LibraryFolder[];
  videos: LibraryVideoItem[];
  boards: BoardReference[];
  selectedFolderId: string | null; // null = All Videos
  searchQuery: string;
  missingMap: Record<string, boolean>;
  missingBoardMap: Record<string, boolean>;
  isLoaded: boolean;
  isImporting: boolean;

  loadFromDisk: () => Promise<void>;
  persist: () => Promise<void>;
  resetProjectLibrary: () => void;
  loadProjectLibrary: (
    folders: LibraryFolder[],
    videos: LibraryVideoItem[]
  ) => Promise<void>;
  setSelectedFolderId: (folderId: string | null) => void;
  setSearchQuery: (query: string) => void;

  createFolder: (name: string, parentId: string | null) => Promise<LibraryFolder>;
  renameFolder: (folderId: string, name: string) => Promise<void>;
  deleteFolder: (folderId: string) => Promise<void>;

  importVideoPaths: (
    filePaths: string[],
    targetFolderId?: string | null
  ) => Promise<LibraryVideoItem[]>;
  importConfiguredVideo: (params: {
    filePath: string;
    title: string;
    folderId?: string | null;
    detectedFps: number;
    durationSec: number;
    width: number;
    height: number;
    format: string;
    trimStartSec?: number;
    trimEndSec?: number | null;
  }) => Promise<LibraryVideoItem>;
  createDuplicateSubVideo: (params: {
    sourceVideoId?: string;
    filePath: string;
    title: string;
    detectedFps: number;
    durationSec: number;
    width: number;
    height: number;
    proxyPath?: string | null;
    trimStartSec?: number;
    trimEndSec?: number | null;
  }) => Promise<LibraryVideoItem>;
  updateVideo: (
    videoId: string,
    patch: Partial<
      Pick<LibraryVideoItem, 'title' | 'trimStartSec' | 'trimEndSec' | 'notes'>
    >
  ) => Promise<void>;
  addVoiceNote: (videoId: string, note: VoiceNote) => Promise<void>;
  removeVoiceNote: (videoId: string, noteId: string) => Promise<void>;
  registerRecentBoard: (title: string, filePath: string) => Promise<void>;
  moveBoardToFolder: (boardId: string, folderId: string | null) => Promise<void>;
  removeBoardReference: (boardId: string) => Promise<void>;
  importViaDialog: () => Promise<string[]>;
  moveVideoToFolder: (videoId: string, folderId: string | null) => Promise<void>;
  removeVideo: (videoId: string) => Promise<void>;
  relocateVideo: (videoId: string) => Promise<void>;
  syncRelocatedVideo: (
    oldFilePath: string,
    newFilePath: string,
    probe: {
      detectedFps: number;
      durationSec: number;
      width: number;
      height: number;
      format?: string;
    },
    videoId?: string
  ) => Promise<void>;
  refreshMissingFiles: () => Promise<void>;
}

function collectDescendantFolderIds(
  folders: LibraryFolder[],
  rootId: string
): Set<string> {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const f of folders) {
      if (f.parentId && result.has(f.parentId) && !result.has(f.id)) {
        result.add(f.id);
        added = true;
      }
    }
  }
  return result;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  folders: [],
  videos: [],
  boards: [],
  selectedFolderId: null,
  searchQuery: '',
  missingMap: {},
  missingBoardMap: {},
  isLoaded: false,
  isImporting: false,

  persist: async () => {
    // Only persist recent board references globally; folders & videos are scoped per .animstudy project!
    const { boards } = get();
    const db: LibraryDatabase = {
      version: 1,
      folders: [],
      videos: [],
      boards,
    };
    await window.anilyzeAPI.saveLibrary(db);
  },

  loadFromDisk: async () => {
    const db = await window.anilyzeAPI.loadLibrary();
    // Clean slate on app launch: only load recent boards list, keep folders & videos empty until a project is opened
    set({
      folders: [],
      videos: [],
      boards: db.boards,
      selectedFolderId: null,
      searchQuery: '',
      missingMap: {},
      isLoaded: true,
    });
    await get().refreshMissingFiles();
  },

  resetProjectLibrary: () => {
    set({
      folders: [],
      videos: [],
      selectedFolderId: null,
      searchQuery: '',
      missingMap: {},
    });
  },

  loadProjectLibrary: async (folders, videos) => {
    set({
      folders: Array.isArray(folders) ? folders : [],
      videos: Array.isArray(videos) ? videos : [],
      selectedFolderId: null,
      searchQuery: '',
      missingMap: {},
    });
    await get().refreshMissingFiles();
  },

  refreshMissingFiles: async () => {
    const { videos, boards } = get();
    const [videoEntries, boardEntries] = await Promise.all([
      Promise.all(
        videos.map(async (v) => {
          const exists = await window.anilyzeAPI.checkFileExists(v.filePath);
          return [v.id, !exists] as const;
        })
      ),
      Promise.all(
        boards.map(async (b) => {
          const exists = await window.anilyzeAPI.checkFileExists(b.filePath);
          return [b.id, !exists] as const;
        })
      ),
    ]);
    const missingMap: Record<string, boolean> = {};
    for (const [id, isMissing] of videoEntries) {
      if (isMissing) missingMap[id] = true;
    }
    const missingBoardMap: Record<string, boolean> = {};
    for (const [id, isMissing] of boardEntries) {
      if (isMissing) missingBoardMap[id] = true;
    }
    set({ missingMap, missingBoardMap });
  },

  setSelectedFolderId: (folderId) => set({ selectedFolderId: folderId }),
  setSearchQuery: (query) => set({ searchQuery: query }),

  createFolder: async (name, parentId) => {
    const trimmed = name.trim() || 'New Folder';
    const folder: LibraryFolder = {
      id: generateId('fld'),
      name: trimmed,
      parentId,
      createdAt: Date.now(),
    };
    set((s) => ({ folders: [...s.folders, folder] }));
    useProjectStore.getState().markDirty();
    await get().persist();
    return folder;
  },

  renameFolder: async (folderId, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    set((s) => ({
      folders: s.folders.map((f) =>
        f.id === folderId ? { ...f, name: trimmed } : f
      ),
    }));
    useProjectStore.getState().markDirty();
    await get().persist();
  },

  deleteFolder: async (folderId) => {
    const { folders, videos, selectedFolderId } = get();
    const toDelete = collectDescendantFolderIds(folders, folderId);
    const nextFolders = folders.filter((f) => !toDelete.has(f.id));
    // Non-destructive: move any videos inside deleted folders back to root
    const nextVideos = videos.map((v) =>
      v.folderId && toDelete.has(v.folderId) ? { ...v, folderId: null } : v
    );
    const nextBoards = get().boards.map((b) =>
      b.folderId && toDelete.has(b.folderId) ? { ...b, folderId: null } : b
    );
    set({
      folders: nextFolders,
      videos: nextVideos,
      boards: nextBoards,
      selectedFolderId:
        selectedFolderId && toDelete.has(selectedFolderId) ? null : selectedFolderId,
    });
    useProjectStore.getState().markDirty();
    await get().persist();
  },

  importVideoPaths: async (filePaths, targetFolderId) => {
    const validPaths = filePaths.filter((p) => p && isSupportedVideoPath(p));
    if (validPaths.length === 0) return [];

    const folderId =
      targetFolderId !== undefined ? targetFolderId : get().selectedFolderId;
    set({ isImporting: true });

    const created: LibraryVideoItem[] = [];
    try {
      for (const filePath of validPaths) {
        const existing = get().videos.find(
          (v) => v.filePath.toLowerCase() === filePath.toLowerCase()
        );
        if (existing) {
          if (folderId !== null && existing.folderId !== folderId) {
            await get().moveVideoToFolder(existing.id, folderId);
          }
          created.push(existing);
          continue;
        }

        const id = generateId('vid');
        const [probe, thumbnailPath] = await Promise.all([
          window.anilyzeAPI.probeVideo(filePath),
          window.anilyzeAPI.generateThumbnail(id, filePath),
        ]);

        const item: LibraryVideoItem = {
          id,
          title: getFileNameWithoutExt(filePath),
          filePath,
          folderId,
          thumbnailPath,
          durationSec: probe.durationSec,
          detectedFps: probe.detectedFps,
          width: probe.width,
          height: probe.height,
          format: probe.format || getFileExtension(filePath),
          addedAt: Date.now(),
          proxyPath: null,
        };

        created.push(item);
        set((s) => ({ videos: [item, ...s.videos] }));

        // Transcode non-native containers in the background if needed
        if (!['mp4', 'webm'].includes(item.format)) {
          window.anilyzeAPI.ensurePlayableProxy(id, filePath).then((proxyPath) => {
            if (!proxyPath) return;
            set((s) => ({
              videos: s.videos.map((v) => (v.id === id ? { ...v, proxyPath } : v)),
            }));
            get().persist();
          });
        }
      }

      await get().persist();
      return created;
    } finally {
      set({ isImporting: false });
    }
  },

  importConfiguredVideo: async (params) => {
    const folderId =
      params.folderId !== undefined ? params.folderId : get().selectedFolderId;
    const id = generateId('vid');
    const thumbnailPath = await window.anilyzeAPI.generateThumbnail(
      id,
      params.filePath
    );

    const item: LibraryVideoItem = {
      id,
      title: params.title.trim() || getFileNameWithoutExt(params.filePath),
      filePath: params.filePath,
      folderId,
      thumbnailPath,
      durationSec: params.durationSec,
      detectedFps: params.detectedFps || 24,
      width: params.width || 1280,
      height: params.height || 720,
      format: params.format || getFileExtension(params.filePath),
      addedAt: Date.now(),
      proxyPath: null,
      trimStartSec: params.trimStartSec ?? 0,
      trimEndSec: params.trimEndSec ?? null,
    };

    set((s) => ({ videos: [item, ...s.videos] }));
    useProjectStore.getState().markDirty();
    await get().persist();

    if (!['mp4', 'webm'].includes(item.format)) {
      window.anilyzeAPI
        .ensurePlayableProxy(id, params.filePath)
        .then((proxyPath) => {
          if (!proxyPath) return;
          set((s) => ({
            videos: s.videos.map((v) => (v.id === id ? { ...v, proxyPath } : v)),
          }));
          get().persist();
        });
    }

    return item;
  },

  createDuplicateSubVideo: async (params) => {
    const videos = get().videos;
    // Find the original parent video (either by ID or by matching filePath)
    let parent = params.sourceVideoId
      ? videos.find((v) => v.id === params.sourceVideoId)
      : undefined;
    if (!parent) {
      parent = videos.find(
        (v) =>
          !v.parentVideoId &&
          v.filePath.toLowerCase() === params.filePath.toLowerCase()
      );
    }
    // If duplicating a sub-video, nest under its root parent so copies stay cleanly grouped
    const rootParent =
      parent && parent.parentVideoId
        ? videos.find((v) => v.id === parent!.parentVideoId) ?? parent
        : parent;

    const rootParentId = rootParent?.id ?? null;
    const siblingCount = rootParentId
      ? videos.filter((v) => v.parentVideoId === rootParentId).length
      : 0;
    const baseTitle = rootParent?.title || params.title;
    const copyTitle = `${baseTitle} (Copy ${siblingCount + 1})`;

    const subItem: LibraryVideoItem = {
      id: generateId('vid'),
      parentVideoId: rootParentId,
      title: copyTitle,
      filePath: params.filePath,
      folderId: rootParent?.folderId ?? null,
      thumbnailPath: rootParent?.thumbnailPath ?? null,
      durationSec: params.durationSec || rootParent?.durationSec || 0,
      detectedFps: params.detectedFps || rootParent?.detectedFps || 24,
      width: params.width || rootParent?.width || 1280,
      height: params.height || rootParent?.height || 720,
      format: rootParent?.format || getFileExtension(params.filePath),
      addedAt: Date.now(),
      proxyPath: params.proxyPath ?? rootParent?.proxyPath ?? null,
      trimStartSec: params.trimStartSec ?? 0,
      trimEndSec: params.trimEndSec ?? null,
    };

    set((s) => ({ videos: [...s.videos, subItem] }));
    await get().persist();
    return subItem;
  },

  updateVideo: async (videoId, patch) => {
    set((s) => ({
      videos: s.videos.map((v) => (v.id === videoId ? { ...v, ...patch } : v)),
    }));
    useProjectStore.getState().markDirty();
    await get().persist();
  },

  addVoiceNote: async (videoId, note) => {
    set((s) => ({
      videos: s.videos.map((v) =>
        v.id === videoId
          ? { ...v, voiceNotes: [note, ...(v.voiceNotes || [])] }
          : v
      ),
    }));
    useProjectStore.getState().markDirty();
    await get().persist();
  },

  removeVoiceNote: async (videoId, noteId) => {
    const video = get().videos.find((v) => v.id === videoId);
    const target = video?.voiceNotes?.find((n) => n.id === noteId);
    if (target?.filePath) {
      await window.anilyzeAPI.deleteVoiceNote(target.filePath);
    }
    set((s) => ({
      videos: s.videos.map((v) =>
        v.id === videoId
          ? {
              ...v,
              voiceNotes: (v.voiceNotes || []).filter((n) => n.id !== noteId),
            }
          : v
      ),
    }));
    useProjectStore.getState().markDirty();
    await get().persist();
  },

  registerRecentBoard: async (title, filePath) => {
    set((s) => {
      const existing = s.boards.find(
        (b) => b.filePath.toLowerCase() === filePath.toLowerCase()
      );
      const nextBoards = existing
        ? s.boards.map((b) =>
            b.id === existing.id
              ? { ...b, title, lastOpenedAt: Date.now() }
              : b
          )
        : [
            {
              id: generateId('brd'),
              title,
              filePath,
              folderId: null,
              lastOpenedAt: Date.now(),
            },
            ...s.boards,
          ];
      const maxRecent = Math.max(
        5,
        useUIStore.getState().sceneSettings.maxRecentScenes || 15
      );
      return {
        boards: nextBoards
          .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
          .slice(0, maxRecent),
      };
    });
    await get().persist();
  },

  moveBoardToFolder: async (boardId, folderId) => {
    set((s) => ({
      boards: s.boards.map((b) =>
        b.id === boardId ? { ...b, folderId } : b
      ),
    }));
    await get().persist();
  },

  removeBoardReference: async (boardId) => {
    set((s) => {
      const nextMissing = { ...s.missingBoardMap };
      delete nextMissing[boardId];
      return {
        boards: s.boards.filter((b) => b.id !== boardId),
        missingBoardMap: nextMissing,
      };
    });
    await get().persist();
  },

  importViaDialog: async () => {
    const paths = await window.anilyzeAPI.openVideoDialog();
    return paths;
  },

  moveVideoToFolder: async (videoId, folderId) => {
    set((s) => ({
      videos: s.videos.map((v) =>
        v.id === videoId ? { ...v, folderId } : v
      ),
    }));
    useProjectStore.getState().markDirty();
    await get().persist();
  },

  removeVideo: async (videoId) => {
    set((s) => {
      const nextMissing = { ...s.missingMap };
      delete nextMissing[videoId];
      // If removing a parent video, also remove its duplicated sub-videos
      const removedIds = new Set(
        s.videos
          .filter((v) => v.id === videoId || v.parentVideoId === videoId)
          .map((v) => v.id)
      );
      removedIds.forEach((id) => delete nextMissing[id]);
      return {
        videos: s.videos.filter((v) => !removedIds.has(v.id)),
        missingMap: nextMissing,
      };
    });
    useProjectStore.getState().markDirty();
    await get().persist();
  },

  syncRelocatedVideo: async (oldFilePath, newFilePath, probe, videoId) => {
    const oldLower = oldFilePath.toLowerCase();
    const matched = get().videos.filter(
      (v) =>
        (videoId && v.id === videoId) || v.filePath.toLowerCase() === oldLower
    );
    if (matched.length === 0) return;
    const thumbnailPath = await window.anilyzeAPI.generateThumbnail(
      matched[0].id,
      newFilePath
    );
    set((s) => {
      const nextMissing = { ...s.missingMap };
      const nextVideos = s.videos.map((v) => {
        const isMatch =
          (videoId && v.id === videoId) || v.filePath.toLowerCase() === oldLower;
        if (!isMatch) return v;
        delete nextMissing[v.id];
        return {
          ...v,
          filePath: newFilePath,
          title: v.parentVideoId ? v.title : getFileNameWithoutExt(newFilePath),
          thumbnailPath: thumbnailPath ?? v.thumbnailPath,
          durationSec: probe.durationSec || v.durationSec,
          detectedFps: probe.detectedFps || v.detectedFps,
          width: probe.width || v.width,
          height: probe.height || v.height,
          format: probe.format || getFileExtension(newFilePath),
          proxyPath: null,
        };
      });
      return { videos: nextVideos, missingMap: nextMissing };
    });
    useProjectStore.getState().markDirty();
    await get().persist();
  },

  relocateVideo: async (videoId) => {
    const target = get().videos.find((v) => v.id === videoId);
    if (!target) return;
    const newPath = await window.anilyzeAPI.relocateFileDialog();
    if (!newPath) return;

    const probe = await window.anilyzeAPI.probeVideo(newPath);
    await get().syncRelocatedVideo(target.filePath, newPath, probe, videoId);
    // Keep all matching Board cards in sync
    useProjectStore
      .getState()
      .syncRelocatedFile(target.filePath, newPath, probe, videoId);
  },
}));
