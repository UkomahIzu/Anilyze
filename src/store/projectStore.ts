import { create } from 'zustand';
import {
  createDefaultStudyClipData,
  type AnimStudyProject,
  type ArcCurve,
  type BoardGroup,
  type BoardItem,
  type BoardNote,
  type BoardStroke,
  type GreaseStroke,
  type KeyframeMarker,
  type KeyframeMarkerType,
  type LibraryVideoItem,
  type MotionTrack,
  type StudyClipData,
  type ViewportTransform,
} from '@/types/models';
import { useLibraryStore } from '@/store/libraryStore';
import { useUIStore } from '@/store/uiStore';
import {
  generateId,
  getFileNameWithoutExt,
  isSupportedVideoPath,
} from '@/utils/format';

export interface StudyTarget {
  boardItemId?: string;
  videoId?: string;
  title: string;
  filePath: string;
  proxyPath?: string | null;
  detectedFps: number;
  durationSec: number;
  width: number;
  height: number;
  trimStartSec?: number;
  trimEndSec?: number | null;
}

export interface BoardSnapshot {
  items: BoardItem[];
  boardStrokes: BoardStroke[];
  boardGroups: BoardGroup[];
  boardNotes: BoardNote[];
  libraryVideos: LibraryVideoItem[];
}

export interface StudyUndoSnapshot {
  strokes: GreaseStroke[];
  arcs: ArcCurve[];
  markers: KeyframeMarker[];
  tracks: MotionTrack[];
}

interface ProjectState {
  projectName: string;
  projectFilePath: string | null;
  isDirty: boolean;
  boardCamera: ViewportTransform;
  items: BoardItem[];
  boardStrokes: BoardStroke[];
  redoBoardStrokes: BoardStroke[];
  boardGroups: BoardGroup[];
  boardNotes: BoardNote[];
  boardUndoStack: BoardSnapshot[];
  boardRedoStack: BoardSnapshot[];
  selectedItemId: string | null;
  selectedItemIds: string[];
  selectedNoteId: string | null;
  selectedGroupId: string | null;
  clipboard: { items: BoardItem[]; note: BoardNote | null } | null;
  activeStudyTarget: StudyTarget | null;
  libraryStudyData: Record<string, StudyClipData>;
  studyUndoStack: StudyUndoSnapshot[];
  studyRedoStack: StudyUndoSnapshot[];
  missingItemFiles: Record<string, boolean>;

  markDirty: () => void;
  syncRelocatedFile: (
    oldFilePath: string,
    newFilePath: string,
    probe: {
      detectedFps: number;
      durationSec: number;
      width: number;
      height: number;
    },
    videoId?: string
  ) => void;
  setBoardCamera: (camera: ViewportTransform) => void;
  resetCamera: () => void;
  fitAllItems: (viewportWidth: number, viewportHeight: number) => void;
  frameSelectionOrAll: (viewportWidth: number, viewportHeight: number) => void;
  focusItemInViewport: (
    id: string,
    viewportWidth: number,
    viewportHeight: number
  ) => void;
  pushBoardUndoSnapshot: () => void;
  undoBoard: () => void;
  redoBoard: () => void;
  selectAllItems: () => void;
  cutSelectionToClipboard: () => boolean;
  setProjectName: (name: string) => void;
  newScene: () => void;
  saveScene: () => Promise<boolean>;
  saveSceneAs: () => Promise<boolean>;
  openScene: () => Promise<boolean>;
  openSceneFromPath: (filePath: string) => Promise<boolean>;
  requestNewScene: () => void;
  requestOpenScene: () => void;
  requestOpenSceneFromPath: (filePath: string) => void;
  requestAppClose: () => void;
  verifyBoardItemFiles: () => Promise<number>;

  selectItem: (id: string | null) => void;
  setSelectedItemIds: (ids: string[]) => void;
  toggleSelectItem: (id: string) => void;
  selectNote: (id: string | null) => void;
  selectGroup: (id: string | null) => void;
  clearAllSelection: () => void;
  copySelectionToClipboard: () => boolean;
  pasteFromClipboard: () => boolean;
  duplicateSelection: () => boolean;
  deleteCurrentSelection: () => void;
  bringToFront: (id: string) => void;
  moveItemsTo: (positions: Array<{ id: string; x: number; y: number }>) => void;
  deleteItems: (ids: string[]) => void;
  addBoardItemFromLibrary: (
    video: LibraryVideoItem,
    worldX: number,
    worldY: number
  ) => BoardItem;
  addBoardItemsFromPaths: (
    filePaths: string[],
    worldX: number,
    worldY: number
  ) => Promise<BoardItem[]>;
  addImageItemsFromPaths: (
    filePaths: string[],
    worldX: number,
    worldY: number
  ) => BoardItem[];
  updateBoardItem: (id: string, patch: Partial<BoardItem>) => void;
  duplicateItem: (id: string) => void;
  deleteItem: (id: string) => void;
  relocateBoardItem: (id: string) => Promise<void>;
  markItemMissing: (id: string, missing: boolean) => void;

  addBoardStroke: (stroke: BoardStroke) => void;
  eraseBoardStrokesAt: (worldX: number, worldY: number, radiusWorld: number) => void;
  undoBoardStroke: () => void;
  redoBoardStroke: () => void;
  clearBoardStrokes: () => void;

  // Unreal-style Comment Box Grouper (C)
  createGroupFromSelection: (fallbackCenter?: { x: number; y: number }) => BoardGroup;
  updateBoardGroup: (id: string, patch: Partial<BoardGroup>) => void;
  moveBoardGroupWithContents: (
    groupId: string,
    nextX: number,
    nextY: number,
    childPositions: Array<{ id: string; x: number; y: number }>
  ) => void;
  deleteBoardGroup: (id: string) => void;

  // Canvas Sticky Notes (N)
  createBoardNote: (worldX: number, worldY: number) => BoardNote;
  updateBoardNote: (id: string, patch: Partial<BoardNote>) => void;
  deleteBoardNote: (id: string) => void;

  openStudyForBoardItem: (id: string) => void;
  openStudyForLibraryVideo: (video: LibraryVideoItem) => void;
  closeStudy: () => void;
  getActiveStudyData: () => StudyClipData;
  updateActiveStudyData: (updater: (prev: StudyClipData) => StudyClipData) => void;
  upsertMarkerAtFrame: (frame: number, type: KeyframeMarkerType) => KeyframeMarker;
  updateMarker: (
    markerId: string,
    patch: Partial<Pick<KeyframeMarker, 'type' | 'note' | 'frame'>>
  ) => void;
  moveMarkers: (updates: Array<{ id: string; frame: number }>) => void;
  deleteMarker: (markerId: string) => void;
  deleteMarkers: (markerIds: string[]) => void;

  // Phase 3 Study Drawing & Arc actions with Undo/Redo
  pushStudyUndoSnapshot: () => void;
  addStudyStroke: (stroke: GreaseStroke) => void;
  clearStudyFrame: (frame: number) => void;
  addStudyArc: (arc: ArcCurve) => void;
  updateStudyArc: (
    arcId: string,
    updater: (arc: ArcCurve) => ArcCurve,
    recordUndo?: boolean
  ) => void;
  deleteStudyArc: (arcId: string) => void;
  undoStudyDrawing: () => void;
  redoStudyDrawing: () => void;

  // Joint / Motion Tracker actions
  createMotionTrack: (name: string, color: string) => MotionTrack;
  upsertMotionTrackPoint: (
    trackId: string,
    frame: number,
    x: number,
    y: number
  ) => void;
  deleteMotionTrack: (trackId: string) => void;
  clearMotionTrackPoints: (trackId: string) => void;
}

function computeInitialCardSize(width: number, height: number): {
  displayWidth: number;
  displayHeight: number;
} {
  const safeW = width > 0 ? width : 1280;
  const safeH = height > 0 ? height : 720;
  const aspect = safeW / safeH;
  const targetWidth = 420;
  const displayHeight = Math.max(160, Math.min(520, Math.round(targetWidth / aspect)));
  const displayWidth = Math.round(displayHeight * aspect);
  return { displayWidth, displayHeight };
}

function buildLibraryVideosForProject(
  savedVideos: LibraryVideoItem[] | undefined,
  boardItems: BoardItem[]
): LibraryVideoItem[] {
  const result: LibraryVideoItem[] = Array.isArray(savedVideos)
    ? [...savedVideos]
    : [];
  const byId = new Set(result.map((v) => v.id));
  const rootByPath = new Map<string, LibraryVideoItem>();
  for (const v of result) {
    if (!v.parentVideoId) {
      rootByPath.set(v.filePath.toLowerCase(), v);
    }
  }

  for (const item of boardItems) {
    if (item.mediaType === 'image') continue;
    if (item.videoId && byId.has(item.videoId)) continue;
    const pathKey = item.filePath.toLowerCase();
    const existingRoot = rootByPath.get(pathKey);
    const id = item.videoId || generateId('vid');
    const reconstructed: LibraryVideoItem = {
      id,
      parentVideoId: existingRoot ? existingRoot.id : null,
      title: item.title,
      filePath: item.filePath,
      folderId: existingRoot?.folderId ?? null,
      thumbnailPath: existingRoot?.thumbnailPath ?? null,
      durationSec: item.durationSec || 0,
      detectedFps: item.detectedFps || 24,
      width: item.width || 1280,
      height: item.height || 720,
      format: item.filePath.split('.').pop()?.toLowerCase() || 'mp4',
      addedAt: Date.now(),
      proxyPath: item.proxyPath ?? null,
      trimStartSec: item.trimStartSec ?? 0,
      trimEndSec: item.trimEndSec ?? null,
    };
    result.push(reconstructed);
    byId.add(id);
    if (!existingRoot) {
      rootByPath.set(pathKey, reconstructed);
      // Generate thumbnail in background if missing
      window.anilyzeAPI.generateThumbnail(id, item.filePath).then((thumb) => {
        if (!thumb) return;
        useLibraryStore.setState((s) => ({
          videos: s.videos.map((v) =>
            v.id === id || v.parentVideoId === id
              ? { ...v, thumbnailPath: v.thumbnailPath ?? thumb }
              : v
          ),
        }));
      });
    }
  }

  return result;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projectName: 'Untitled Board',
  projectFilePath: null,
  isDirty: false,
  boardCamera: { x: 0, y: 0, zoom: 1 },
  items: [],
  boardStrokes: [],
  redoBoardStrokes: [],
  boardGroups: [],
  boardNotes: [],
  boardUndoStack: [],
  boardRedoStack: [],
  selectedItemId: null,
  selectedItemIds: [],
  selectedNoteId: null,
  selectedGroupId: null,
  clipboard: null,
  activeStudyTarget: null,
  libraryStudyData: {},
  studyUndoStack: [],
  studyRedoStack: [],
  missingItemFiles: {},

  markDirty: () => set({ isDirty: true }),

  syncRelocatedFile: (oldFilePath, newFilePath, probe, videoId) => {
    const oldLower = oldFilePath.toLowerCase();
    set((s) => {
      const nextMissing = { ...s.missingItemFiles };
      const nextItems = s.items.map((item) => {
        const match =
          (videoId && item.videoId === videoId) ||
          item.filePath.toLowerCase() === oldLower;
        if (!match) return item;
        delete nextMissing[item.id];
        return {
          ...item,
          filePath: newFilePath,
          proxyPath: null,
          title: getFileNameWithoutExt(newFilePath),
          detectedFps: probe.detectedFps || item.detectedFps,
          durationSec: probe.durationSec || item.durationSec,
          width: probe.width || item.width,
          height: probe.height || item.height,
        };
      });
      return { items: nextItems, missingItemFiles: nextMissing, isDirty: true };
    });
  },

  setBoardCamera: (camera) => set({ boardCamera: camera }),

  resetCamera: () => set({ boardCamera: { x: 0, y: 0, zoom: 1 } }),

  setProjectName: (name) => set({ projectName: name.trim() || 'Untitled Board', isDirty: true }),

  newScene: () => {
    useLibraryStore.getState().resetProjectLibrary();
    set({
      projectName: 'Untitled Board',
      projectFilePath: null,
      isDirty: false,
      boardCamera: { x: 0, y: 0, zoom: 1 },
      items: [],
      boardStrokes: [],
      redoBoardStrokes: [],
      boardGroups: [],
      boardNotes: [],
      boardUndoStack: [],
      boardRedoStack: [],
      selectedItemId: null,
      selectedItemIds: [],
      selectedNoteId: null,
      selectedGroupId: null,
      activeStudyTarget: null,
      libraryStudyData: {},
      missingItemFiles: {},
    });
  },

  saveScene: async () => {
    const state = get();
    if (!state.projectFilePath) {
      return state.saveSceneAs();
    }
    const lib = useLibraryStore.getState();
    const payload: AnimStudyProject = {
      version: 1,
      name: state.projectName,
      updatedAt: Date.now(),
      boardCamera: state.boardCamera,
      items: state.items,
      boardStrokes: state.boardStrokes,
      boardGroups: state.boardGroups,
      boardNotes: state.boardNotes,
      libraryStudyData: state.libraryStudyData,
      library: {
        folders: lib.folders,
        videos: lib.videos,
      },
    };
    const ok = await window.anilyzeAPI.saveProject(state.projectFilePath, payload);
    if (ok) {
      set({ isDirty: false });
      useLibraryStore
        .getState()
        .registerRecentBoard(state.projectName, state.projectFilePath);
      useUIStore.getState().showToast(`Project saved (${state.projectName})`, 'success');
    } else {
      useUIStore.getState().showToast('Failed to save project', 'error');
    }
    return ok;
  },

  saveSceneAs: async () => {
    const state = get();
    const lib = useLibraryStore.getState();
    const payload: AnimStudyProject = {
      version: 1,
      name: state.projectName,
      updatedAt: Date.now(),
      boardCamera: state.boardCamera,
      items: state.items,
      boardStrokes: state.boardStrokes,
      boardGroups: state.boardGroups,
      boardNotes: state.boardNotes,
      libraryStudyData: state.libraryStudyData,
      library: {
        folders: lib.folders,
        videos: lib.videos,
      },
    };
    const savedPath = await window.anilyzeAPI.saveProjectAsDialog(
      state.projectName,
      payload
    );
    if (!savedPath) return false;
    const derivedName = getFileNameWithoutExt(savedPath);
    set({
      projectFilePath: savedPath,
      projectName: derivedName,
      isDirty: false,
    });
    useLibraryStore.getState().registerRecentBoard(derivedName, savedPath);
    useUIStore.getState().showToast(`Project saved (${derivedName})`, 'success');
    return true;
  },

  verifyBoardItemFiles: async () => {
    const items = get().items;
    const checks = await Promise.all(
      items.map(async (item) => {
        const exists = await window.anilyzeAPI.checkFileExists(item.filePath);
        return [item.id, !exists] as const;
      })
    );
    const missingItemFiles: Record<string, boolean> = {};
    let missingCount = 0;
    for (const [id, isMissing] of checks) {
      if (isMissing) {
        missingItemFiles[id] = true;
        missingCount++;
      }
    }
    set({ missingItemFiles });
    return missingCount;
  },

  openScene: async () => {
    const opened = await window.anilyzeAPI.openProjectDialog();
    if (!opened) return false;
    const { filePath, project } = opened;
    const loadedName = project.name || getFileNameWithoutExt(filePath);
    const loadedItems = Array.isArray(project.items) ? project.items : [];
    const hydratedVideos = buildLibraryVideosForProject(
      project.library?.videos,
      loadedItems
    );
    set({
      projectName: loadedName,
      projectFilePath: filePath,
      isDirty: false,
      boardCamera: project.boardCamera || { x: 0, y: 0, zoom: 1 },
      items: loadedItems,
      boardStrokes: Array.isArray(project.boardStrokes) ? project.boardStrokes : [],
      redoBoardStrokes: [],
      boardGroups: Array.isArray(project.boardGroups) ? project.boardGroups : [],
      boardNotes: Array.isArray(project.boardNotes) ? project.boardNotes : [],
      boardUndoStack: [],
      boardRedoStack: [],
      selectedItemId: null,
      selectedItemIds: [],
      selectedNoteId: null,
      selectedGroupId: null,
      activeStudyTarget: null,
      libraryStudyData: project.libraryStudyData || {},
      missingItemFiles: {},
    });
    await useLibraryStore
      .getState()
      .loadProjectLibrary(project.library?.folders || [], hydratedVideos);
    useUIStore.getState().setMode('board');
    useLibraryStore.getState().registerRecentBoard(loadedName, filePath);
    const missingCount = await get().verifyBoardItemFiles();
    if (missingCount > 0) {
      useUIStore
        .getState()
        .showToast(
          `Opened "${loadedName}" (${missingCount} missing ${
            missingCount === 1 ? 'video' : 'videos'
          } — click Relocate Video)`,
          'info'
        );
    } else {
      useUIStore.getState().showToast(`Opened "${loadedName}"`, 'success');
    }
    return true;
  },

  openSceneFromPath: async (filePath) => {
    const project = await window.anilyzeAPI.readProjectFile(filePath);
    if (!project) {
      useUIStore
        .getState()
        .showToast('Could not open board file (file may have moved)', 'error');
      useLibraryStore.getState().refreshMissingFiles();
      return false;
    }
    const loadedName = project.name || getFileNameWithoutExt(filePath);
    const loadedItems = Array.isArray(project.items) ? project.items : [];
    const hydratedVideos = buildLibraryVideosForProject(
      project.library?.videos,
      loadedItems
    );
    set({
      projectName: loadedName,
      projectFilePath: filePath,
      isDirty: false,
      boardCamera: project.boardCamera || { x: 0, y: 0, zoom: 1 },
      items: loadedItems,
      boardStrokes: Array.isArray(project.boardStrokes) ? project.boardStrokes : [],
      redoBoardStrokes: [],
      boardGroups: Array.isArray(project.boardGroups) ? project.boardGroups : [],
      boardNotes: Array.isArray(project.boardNotes) ? project.boardNotes : [],
      boardUndoStack: [],
      boardRedoStack: [],
      selectedItemId: null,
      selectedItemIds: [],
      selectedNoteId: null,
      selectedGroupId: null,
      activeStudyTarget: null,
      libraryStudyData: project.libraryStudyData || {},
      missingItemFiles: {},
    });
    await useLibraryStore
      .getState()
      .loadProjectLibrary(project.library?.folders || [], hydratedVideos);
    useUIStore.getState().setMode('board');
    useLibraryStore.getState().registerRecentBoard(loadedName, filePath);
    const missingCount = await get().verifyBoardItemFiles();
    if (missingCount > 0) {
      useUIStore
        .getState()
        .showToast(
          `Opened "${loadedName}" (${missingCount} missing ${
            missingCount === 1 ? 'video' : 'videos'
          } — click Relocate Video)`,
          'info'
        );
    } else {
      useUIStore.getState().showToast(`Opened "${loadedName}"`, 'success');
    }
    return true;
  },

  requestNewScene: () => {
    const confirm = useUIStore.getState().sceneSettings.confirmUnsavedChanges;
    if (get().isDirty && confirm) {
      useUIStore.getState().setPendingUnsavedAction({ kind: 'new' });
    } else {
      get().newScene();
      useUIStore.getState().setMode('board');
    }
  },

  requestOpenScene: () => {
    const confirm = useUIStore.getState().sceneSettings.confirmUnsavedChanges;
    if (get().isDirty && confirm) {
      useUIStore.getState().setPendingUnsavedAction({ kind: 'open' });
    } else {
      get().openScene();
    }
  },

  requestOpenSceneFromPath: (filePath) => {
    const confirm = useUIStore.getState().sceneSettings.confirmUnsavedChanges;
    if (get().isDirty && confirm) {
      useUIStore
        .getState()
        .setPendingUnsavedAction({ kind: 'openPath', filePath });
    } else {
      get().openSceneFromPath(filePath);
    }
  },

  requestAppClose: () => {
    const confirm = useUIStore.getState().sceneSettings.confirmUnsavedChanges;
    if (get().isDirty && confirm) {
      useUIStore.getState().setPendingUnsavedAction({ kind: 'close' });
    } else {
      window.anilyzeAPI.confirmCloseWindow();
    }
  },

  fitAllItems: (viewportWidth, viewportHeight) => {
    const { items, boardNotes, boardGroups } = get();
    if (viewportWidth <= 0 || viewportHeight <= 0) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const item of items) {
      minX = Math.min(minX, item.x);
      minY = Math.min(minY, item.y);
      maxX = Math.max(maxX, item.x + item.displayWidth);
      maxY = Math.max(maxY, item.y + item.displayHeight);
    }
    for (const note of boardNotes) {
      minX = Math.min(minX, note.x);
      minY = Math.min(minY, note.y);
      maxX = Math.max(maxX, note.x + note.width);
      maxY = Math.max(maxY, note.y + note.height);
    }
    for (const group of boardGroups) {
      minX = Math.min(minX, group.x);
      minY = Math.min(minY, group.y);
      maxX = Math.max(maxX, group.x + group.width);
      maxY = Math.max(maxY, group.y + group.height);
    }

    if (!Number.isFinite(minX)) {
      set({ boardCamera: { x: 0, y: 0, zoom: 1 } });
      return;
    }

    const contentW = Math.max(1, maxX - minX);
    const contentH = Math.max(1, maxY - minY);
    const padding = 64;
    const zoom = Math.max(
      0.15,
      Math.min(
        2.5,
        Math.min(
          (viewportWidth - padding * 2) / contentW,
          (viewportHeight - padding * 2) / contentH
        )
      )
    );

    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const x = viewportWidth / 2 - centerX * zoom;
    const y = viewportHeight / 2 - centerY * zoom;

    set({ boardCamera: { x, y, zoom } });
  },

  frameSelectionOrAll: (viewportWidth, viewportHeight) => {
    if (viewportWidth <= 0 || viewportHeight <= 0) return;
    const {
      items,
      boardNotes,
      boardGroups,
      selectedItemIds,
      selectedNoteId,
      selectedGroupId,
    } = get();

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    if (selectedItemIds.length > 0) {
      for (const item of items) {
        if (!selectedItemIds.includes(item.id)) continue;
        minX = Math.min(minX, item.x);
        minY = Math.min(minY, item.y);
        maxX = Math.max(maxX, item.x + item.displayWidth);
        maxY = Math.max(maxY, item.y + item.displayHeight);
      }
    } else if (selectedNoteId) {
      const note = boardNotes.find((n) => n.id === selectedNoteId);
      if (note) {
        minX = note.x;
        minY = note.y;
        maxX = note.x + note.width;
        maxY = note.y + note.height;
      }
    } else if (selectedGroupId) {
      const group = boardGroups.find((g) => g.id === selectedGroupId);
      if (group) {
        minX = group.x;
        minY = group.y;
        maxX = group.x + group.width;
        maxY = group.y + group.height;
      }
    }

    if (!Number.isFinite(minX)) {
      get().fitAllItems(viewportWidth, viewportHeight);
      return;
    }

    const contentW = Math.max(1, maxX - minX);
    const contentH = Math.max(1, maxY - minY);
    const padding = 56;
    const availW = Math.max(80, viewportWidth - padding * 2);
    const availH = Math.max(80, viewportHeight - padding * 2);
    const zoom = Math.max(
      0.15,
      Math.min(3.0, Math.min(availW / contentW, availH / contentH))
    );
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    set({
      boardCamera: {
        x: viewportWidth / 2 - centerX * zoom,
        y: viewportHeight / 2 - centerY * zoom,
        zoom,
      },
    });
  },

  pushBoardUndoSnapshot: () => {
    const s = get();
    const limit = Math.max(
      5,
      useUIStore.getState().sceneSettings.maxUndoHistory || 50
    );
    const snapshot: BoardSnapshot = {
      items: structuredClone(s.items),
      boardStrokes: structuredClone(s.boardStrokes),
      boardGroups: structuredClone(s.boardGroups),
      boardNotes: structuredClone(s.boardNotes),
      libraryVideos: structuredClone(useLibraryStore.getState().videos),
    };
    set((prev) => ({
      boardUndoStack: [...prev.boardUndoStack.slice(-(limit - 1)), snapshot],
      boardRedoStack: [],
    }));
  },

  undoBoard: () => {
    const s = get();
    if (s.boardUndoStack.length === 0) return;
    const limit = Math.max(
      5,
      useUIStore.getState().sceneSettings.maxUndoHistory || 50
    );
    const prevSnapshot = s.boardUndoStack[s.boardUndoStack.length - 1];
    const currentSnapshot: BoardSnapshot = {
      items: structuredClone(s.items),
      boardStrokes: structuredClone(s.boardStrokes),
      boardGroups: structuredClone(s.boardGroups),
      boardNotes: structuredClone(s.boardNotes),
      libraryVideos: structuredClone(useLibraryStore.getState().videos),
    };
    set({
      items: prevSnapshot.items,
      boardStrokes: prevSnapshot.boardStrokes,
      boardGroups: prevSnapshot.boardGroups,
      boardNotes: prevSnapshot.boardNotes,
      boardUndoStack: s.boardUndoStack.slice(0, -1),
      boardRedoStack: [...s.boardRedoStack.slice(-(limit - 1)), currentSnapshot],
      selectedItemId: null,
      selectedItemIds: [],
      selectedNoteId: null,
      selectedGroupId: null,
      isDirty: true,
    });
    if (Array.isArray(prevSnapshot.libraryVideos)) {
      useLibraryStore.setState({ videos: prevSnapshot.libraryVideos });
    }
  },

  redoBoard: () => {
    const s = get();
    if (s.boardRedoStack.length === 0) return;
    const limit = Math.max(
      5,
      useUIStore.getState().sceneSettings.maxUndoHistory || 50
    );
    const nextSnapshot = s.boardRedoStack[s.boardRedoStack.length - 1];
    const currentSnapshot: BoardSnapshot = {
      items: structuredClone(s.items),
      boardStrokes: structuredClone(s.boardStrokes),
      boardGroups: structuredClone(s.boardGroups),
      boardNotes: structuredClone(s.boardNotes),
      libraryVideos: structuredClone(useLibraryStore.getState().videos),
    };
    set({
      items: nextSnapshot.items,
      boardStrokes: nextSnapshot.boardStrokes,
      boardGroups: nextSnapshot.boardGroups,
      boardNotes: nextSnapshot.boardNotes,
      boardRedoStack: s.boardRedoStack.slice(0, -1),
      boardUndoStack: [...s.boardUndoStack.slice(-(limit - 1)), currentSnapshot],
      selectedItemId: null,
      selectedItemIds: [],
      selectedNoteId: null,
      selectedGroupId: null,
      isDirty: true,
    });
    if (Array.isArray(nextSnapshot.libraryVideos)) {
      useLibraryStore.setState({ videos: nextSnapshot.libraryVideos });
    }
  },

  selectAllItems: () =>
    set((s) => ({
      selectedItemIds: s.items.map((i) => i.id),
      selectedItemId: s.items.length > 0 ? s.items[s.items.length - 1].id : null,
      selectedNoteId: null,
      selectedGroupId: null,
    })),

  cutSelectionToClipboard: () => {
    const copied = get().copySelectionToClipboard();
    if (!copied) return false;
    get().deleteCurrentSelection();
    return true;
  },

  focusItemInViewport: (id, viewportWidth, viewportHeight) => {
    const item = get().items.find((i) => i.id === id);
    if (!item || viewportWidth <= 0 || viewportHeight <= 0) return;

    const padding = 36;
    const availW = Math.max(80, viewportWidth - padding * 2);
    const availH = Math.max(80, viewportHeight - padding * 2);
    const targetZoom = Math.max(
      0.15,
      Math.min(
        4.0,
        Math.min(
          availW / Math.max(1, item.displayWidth),
          availH / Math.max(1, item.displayHeight)
        )
      )
    );

    const centerX = item.x + item.displayWidth / 2;
    const centerY = item.y + item.displayHeight / 2;
    const x = viewportWidth / 2 - centerX * targetZoom;
    const y = viewportHeight / 2 - centerY * targetZoom;

    set({
      boardCamera: { x, y, zoom: targetZoom },
      selectedItemId: id,
      selectedItemIds: [id],
    });
  },

  selectItem: (id) =>
    set({
      selectedItemId: id,
      selectedItemIds: id ? [id] : [],
      selectedNoteId: null,
      selectedGroupId: null,
    }),

  setSelectedItemIds: (ids) =>
    set({
      selectedItemIds: ids,
      selectedItemId: ids.length > 0 ? ids[ids.length - 1] : null,
      selectedNoteId: null,
      selectedGroupId: null,
    }),

  toggleSelectItem: (id) =>
    set((s) => {
      const exists = s.selectedItemIds.includes(id);
      const next = exists
        ? s.selectedItemIds.filter((i) => i !== id)
        : [...s.selectedItemIds, id];
      return {
        selectedItemIds: next,
        selectedItemId: next.length > 0 ? next[next.length - 1] : null,
        selectedNoteId: null,
        selectedGroupId: null,
      };
    }),

  selectNote: (id) =>
    set({
      selectedNoteId: id,
      selectedGroupId: null,
      selectedItemId: null,
      selectedItemIds: [],
    }),

  selectGroup: (id) =>
    set({
      selectedGroupId: id,
      selectedNoteId: null,
      selectedItemId: null,
      selectedItemIds: [],
    }),

  clearAllSelection: () =>
    set({
      selectedItemId: null,
      selectedItemIds: [],
      selectedNoteId: null,
      selectedGroupId: null,
    }),

  copySelectionToClipboard: () => {
    const { items, selectedItemIds, boardNotes, selectedNoteId } = get();
    if (selectedItemIds.length > 0) {
      const copied = items
        .filter((i) => selectedItemIds.includes(i.id))
        .map((i) => structuredClone(i));
      if (copied.length > 0) {
        set({ clipboard: { items: copied, note: null } });
        return true;
      }
    }
    if (selectedNoteId) {
      const note = boardNotes.find((n) => n.id === selectedNoteId);
      if (note) {
        set({ clipboard: { items: [], note: structuredClone(note) } });
        return true;
      }
    }
    return false;
  },

  pasteFromClipboard: () => {
    const { clipboard, items } = get();
    if (!clipboard) return false;
    if (clipboard.items.length > 0) {
      get().pushBoardUndoSnapshot();
      let maxZ = items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
      const pastedItems: BoardItem[] = clipboard.items.map((src) => {
        maxZ += 1;
        return {
          ...structuredClone(src),
          id: generateId(src.mediaType === 'image' ? 'img' : 'card'),
          x: src.x + 36,
          y: src.y + 36,
          zIndex: maxZ,
        };
      });
      set((s) => ({
        items: [...s.items, ...pastedItems],
        selectedItemIds: pastedItems.map((i) => i.id),
        selectedItemId: pastedItems[pastedItems.length - 1]?.id ?? null,
        selectedNoteId: null,
        selectedGroupId: null,
        clipboard: {
          items: pastedItems.map((i) => structuredClone(i)),
          note: null,
        },
        isDirty: true,
      }));
      // Register pasted video copies as sub-videos under original in Library
      for (const p of pastedItems) {
        if (p.mediaType === 'image') continue;
        useLibraryStore
          .getState()
          .createDuplicateSubVideo({
            sourceVideoId: p.videoId,
            filePath: p.filePath,
            title: p.title,
            detectedFps: p.detectedFps,
            durationSec: p.durationSec,
            width: p.width,
            height: p.height,
            proxyPath: p.proxyPath,
            trimStartSec: p.trimStartSec,
            trimEndSec: p.trimEndSec,
          })
          .then((sub) => {
            set((s) => ({
              items: s.items.map((item) =>
                item.id === p.id
                  ? { ...item, videoId: sub.id, title: sub.title }
                  : item
              ),
            }));
          });
      }
      return true;
    }
    if (clipboard.note) {
      get().pushBoardUndoSnapshot();
      const pastedNote: BoardNote = {
        ...structuredClone(clipboard.note),
        id: generateId('note'),
        x: clipboard.note.x + 32,
        y: clipboard.note.y + 32,
      };
      set((s) => ({
        boardNotes: [...s.boardNotes, pastedNote],
        selectedNoteId: pastedNote.id,
        selectedGroupId: null,
        selectedItemId: null,
        selectedItemIds: [],
        clipboard: { items: [], note: structuredClone(pastedNote) },
        isDirty: true,
      }));
      return true;
    }
    return false;
  },

  duplicateSelection: () => {
    const { selectedItemIds, selectedNoteId, boardNotes } = get();
    if (selectedItemIds.length > 0) {
      for (const id of selectedItemIds) {
        get().duplicateItem(id);
      }
      return true;
    }
    if (selectedNoteId) {
      const src = boardNotes.find((n) => n.id === selectedNoteId);
      if (!src) return false;
      get().pushBoardUndoSnapshot();
      const copy: BoardNote = {
        ...structuredClone(src),
        id: generateId('note'),
        x: src.x + 28,
        y: src.y + 28,
      };
      set((s) => ({
        boardNotes: [...s.boardNotes, copy],
        selectedNoteId: copy.id,
        isDirty: true,
      }));
      return true;
    }
    return false;
  },

  deleteCurrentSelection: () => {
    const { selectedItemIds, selectedNoteId, selectedGroupId } = get();
    if (selectedItemIds.length > 0) {
      get().deleteItems(selectedItemIds);
    } else if (selectedNoteId) {
      get().deleteBoardNote(selectedNoteId);
      set({ selectedNoteId: null });
    } else if (selectedGroupId) {
      get().deleteBoardGroup(selectedGroupId);
      set({ selectedGroupId: null });
    }
  },

  moveItemsTo: (positions) => {
    if (positions.length === 0) return;
    const map = new Map(positions.map((p) => [p.id, p]));
    set((s) => ({
      isDirty: true,
      items: s.items.map((item) => {
        const pos = map.get(item.id);
        return pos ? { ...item, x: pos.x, y: pos.y } : item;
      }),
    }));
  },

  deleteItems: (ids) => {
    if (ids.length === 0) return;
    get().pushBoardUndoSnapshot();
    const idSet = new Set(ids);
    const removedItems = get().items.filter((item) => idSet.has(item.id));
    const remainingItems = get().items.filter((item) => !idSet.has(item.id));
    set((s) => ({
      items: remainingItems,
      selectedItemId:
        s.selectedItemId && idSet.has(s.selectedItemId) ? null : s.selectedItemId,
      selectedItemIds: s.selectedItemIds.filter((id) => !idSet.has(id)),
      isDirty: true,
    }));
    // Clean up orphaned duplicated sub-videos in Library Sidebar
    const remainingVideoIds = new Set(remainingItems.map((i) => i.videoId).filter(Boolean));
    const orphanSubIds = new Set(
      removedItems
        .map((i) => i.videoId)
        .filter((vid): vid is string => Boolean(vid && !remainingVideoIds.has(vid)))
    );
    if (orphanSubIds.size > 0) {
      useLibraryStore.setState((lib) => ({
        videos: lib.videos.filter(
          (v) => !(v.parentVideoId && orphanSubIds.has(v.id))
        ),
      }));
    }
  },

  bringToFront: (id) =>
    set((s) => {
      const maxZ = s.items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
      const target = s.items.find((i) => i.id === id);
      const keepMulti = s.selectedItemIds.includes(id);
      const nextSelectedIds = keepMulti ? s.selectedItemIds : [id];
      if (!target || target.zIndex === maxZ) {
        return { selectedItemId: id, selectedItemIds: nextSelectedIds };
      }
      return {
        selectedItemId: id,
        selectedItemIds: nextSelectedIds,
        items: s.items.map((item) =>
          item.id === id ? { ...item, zIndex: maxZ + 1 } : item
        ),
      };
    }),

  addBoardItemFromLibrary: (video, worldX, worldY) => {
    get().pushBoardUndoSnapshot();
    const { items } = get();
    const { sceneSettings } = useUIStore.getState();
    const maxZ = items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const { displayWidth, displayHeight } = computeInitialCardSize(
      video.width,
      video.height
    );

    const newItem: BoardItem = {
      id: generateId('card'),
      videoId: video.id,
      title: video.title,
      filePath: video.filePath,
      proxyPath: video.proxyPath ?? null,
      detectedFps: video.detectedFps || 24,
      durationSec: video.durationSec || 0,
      width: video.width || 1280,
      height: video.height || 720,
      x: Math.round(worldX - displayWidth / 2),
      y: Math.round(worldY - displayHeight / 2),
      displayWidth,
      displayHeight,
      zIndex: maxZ + 1,
      loop: sceneSettings.defaultLoop,
      muted: sceneSettings.defaultMuted,
      speed: 1,
      isReversed: false,
      trimStartSec: video.trimStartSec ?? 0,
      trimEndSec: video.trimEndSec ?? null,
      study: createDefaultStudyClipData(),
    };

    set((s) => ({
      items: [...s.items, newItem],
      selectedItemId: newItem.id,
      isDirty: true,
    }));

    return newItem;
  },

  addBoardItemsFromPaths: async (filePaths, worldX, worldY) => {
    const validPaths = filePaths.filter((p) => p && isSupportedVideoPath(p));
    if (validPaths.length === 0) return [];
    get().pushBoardUndoSnapshot();

    const created: BoardItem[] = [];
    for (let i = 0; i < validPaths.length; i++) {
      const filePath = validPaths[i];
      const probe = await window.anilyzeAPI.probeVideo(filePath);
      const { displayWidth, displayHeight } = computeInitialCardSize(
        probe.width,
        probe.height
      );

      const offset = i * 36;
      const currentItems = get().items;
      const maxZ = currentItems.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
      const id = generateId('card');

      const newItem: BoardItem = {
        id,
        title: getFileNameWithoutExt(filePath),
        filePath,
        proxyPath: null,
        detectedFps: probe.detectedFps || 24,
        durationSec: probe.durationSec || 0,
        width: probe.width || 1280,
        height: probe.height || 720,
        x: Math.round(worldX - displayWidth / 2 + offset),
        y: Math.round(worldY - displayHeight / 2 + offset),
        displayWidth,
        displayHeight,
        zIndex: maxZ + 1,
        loop: true,
        muted: true,
        speed: 1,
        isReversed: false,
        study: createDefaultStudyClipData(),
      };

      created.push(newItem);
      set((s) => ({
        items: [...s.items, newItem],
        selectedItemId: newItem.id,
        isDirty: true,
      }));

      // Background proxy generation for MKV/MOV/GIF
      if (!['mp4', 'webm'].includes(probe.format)) {
        window.anilyzeAPI.ensurePlayableProxy(id, filePath).then((proxyPath) => {
          if (!proxyPath) return;
          set((s) => ({
            items: s.items.map((item) =>
              item.id === id ? { ...item, proxyPath } : item
            ),
          }));
        });
      }
    }

    return created;
  },

  addImageItemsFromPaths: (filePaths, worldX, worldY) => {
    if (filePaths.length === 0) return [];
    get().pushBoardUndoSnapshot();
    const created: BoardItem[] = [];
    for (let i = 0; i < filePaths.length; i++) {
      const filePath = filePaths[i];
      const currentItems = get().items;
      const maxZ = currentItems.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
      const displayWidth = 360;
      const displayHeight = 270;
      const offset = i * 32;
      const newItem: BoardItem = {
        id: generateId('img'),
        mediaType: 'image',
        title: getFileNameWithoutExt(filePath),
        filePath,
        detectedFps: 24,
        durationSec: 0,
        width: displayWidth,
        height: displayHeight,
        x: Math.round(worldX - displayWidth / 2 + offset),
        y: Math.round(worldY - displayHeight / 2 + offset),
        displayWidth,
        displayHeight,
        zIndex: maxZ + 1,
        loop: false,
        muted: true,
        speed: 1,
        isReversed: false,
        flipH: false,
        grayscale: false,
        study: createDefaultStudyClipData(),
      };
      created.push(newItem);
      set((s) => ({
        items: [...s.items, newItem],
        selectedItemId: newItem.id,
        selectedItemIds: [newItem.id],
        isDirty: true,
      }));
    }
    return created;
  },

  updateBoardItem: (id, patch) =>
    set((s) => ({
      items: s.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      isDirty: true,
    })),

  duplicateItem: (id) => {
    const state = get();
    const source = state.items.find((i) => i.id === id);
    if (!source) return;
    get().pushBoardUndoSnapshot();
    const maxZ = state.items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const copyId = generateId('card');
    const copy: BoardItem = {
      ...structuredClone(source),
      id: copyId,
      x: source.x + 32,
      y: source.y + 32,
      zIndex: maxZ + 1,
    };
    set((s) => ({
      items: [...s.items, copy],
      selectedItemId: copy.id,
      selectedItemIds: [copy.id],
      isDirty: true,
    }));

    // Register duplicated video clip as a sub-video under the original video in the Library Sidebar
    if (source.mediaType === 'image') return;
    useLibraryStore
      .getState()
      .createDuplicateSubVideo({
        sourceVideoId: source.videoId,
        filePath: source.filePath,
        title: source.title,
        detectedFps: source.detectedFps,
        durationSec: source.durationSec,
        width: source.width,
        height: source.height,
        proxyPath: source.proxyPath,
        trimStartSec: source.trimStartSec,
        trimEndSec: source.trimEndSec,
      })
      .then((subVideo) => {
        set((s) => ({
          items: s.items.map((item) =>
            item.id === copyId
              ? { ...item, videoId: subVideo.id, title: subVideo.title }
              : item
          ),
        }));
      });
  },

  deleteItem: (id) => {
    get().deleteItems([id]);
  },

  relocateBoardItem: async (id) => {
    const targetItem = get().items.find((i) => i.id === id);
    if (!targetItem) return;
    const newPath = await window.anilyzeAPI.relocateFileDialog();
    if (!newPath) return;
    const probe = await window.anilyzeAPI.probeVideo(newPath);
    get().syncRelocatedFile(targetItem.filePath, newPath, probe, targetItem.videoId);
    // Keep Library Sidebar in sync when relocating from a Board card
    await useLibraryStore
      .getState()
      .syncRelocatedVideo(targetItem.filePath, newPath, probe, targetItem.videoId);
  },

  markItemMissing: (id, missing) =>
    set((s) => {
      const next = { ...s.missingItemFiles };
      if (missing) next[id] = true;
      else delete next[id];
      return { missingItemFiles: next };
    }),

  addBoardStroke: (stroke) => {
    get().pushBoardUndoSnapshot();
    set((s) => ({
      boardStrokes: [...s.boardStrokes, stroke],
      redoBoardStrokes: [],
      isDirty: true,
    }));
  },

  eraseBoardStrokesAt: (worldX, worldY, radiusWorld) =>
    set((s) => {
      const rSq = radiusWorld * radiusWorld;
      let removedAny = false;
      const remaining = s.boardStrokes.filter((stroke) => {
        if (stroke.isEraser) return true;
        const hit = stroke.points.some((pt) => {
          const dx = pt.x - worldX;
          const dy = pt.y - worldY;
          return dx * dx + dy * dy <= rSq;
        });
        if (hit) removedAny = true;
        return !hit;
      });
      if (!removedAny) return s;
      return {
        boardStrokes: remaining,
        redoBoardStrokes: [],
        isDirty: true,
      };
    }),

  undoBoardStroke: () => get().undoBoard(),

  redoBoardStroke: () => get().redoBoard(),

  clearBoardStrokes: () => {
    if (get().boardStrokes.length === 0) return;
    get().pushBoardUndoSnapshot();
    set({
      boardStrokes: [],
      redoBoardStrokes: [],
      isDirty: true,
    });
  },

  createGroupFromSelection: (fallbackCenter) => {
    get().pushBoardUndoSnapshot();
    const { items, selectedItemIds, boardGroups } = get();
    const selected = items.filter((i) => selectedItemIds.includes(i.id));
    const palette = ['#f59e0b', '#38bdf8', '#22c55e', '#a855f7', '#ef4444'];
    const color = palette[boardGroups.length % palette.length];

    let x = (fallbackCenter?.x ?? 240) - 240;
    let y = (fallbackCenter?.y ?? 180) - 160;
    let width = 480;
    let height = 320;

    if (selected.length > 0) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const item of selected) {
        minX = Math.min(minX, item.x);
        minY = Math.min(minY, item.y);
        maxX = Math.max(maxX, item.x + item.displayWidth);
        maxY = Math.max(maxY, item.y + item.displayHeight);
      }
      const padX = 32;
      const padTop = 52;
      const padBottom = 32;
      x = Math.round(minX - padX);
      y = Math.round(minY - padTop);
      width = Math.max(260, Math.round(maxX - minX + padX * 2));
      height = Math.max(180, Math.round(maxY - minY + padTop + padBottom));
    }

    const group: BoardGroup = {
      id: generateId('grp'),
      title: `Group ${boardGroups.length + 1}`,
      color,
      x,
      y,
      width,
      height,
    };

    set((s) => ({
      boardGroups: [...s.boardGroups, group],
      isDirty: true,
    }));
    return group;
  },

  updateBoardGroup: (id, patch) =>
    set((s) => ({
      boardGroups: s.boardGroups.map((g) =>
        g.id === id ? { ...g, ...patch } : g
      ),
      isDirty: true,
    })),

  moveBoardGroupWithContents: (groupId, nextX, nextY, childPositions) => {
    const posMap = new Map(childPositions.map((p) => [p.id, p]));
    set((s) => ({
      isDirty: true,
      boardGroups: s.boardGroups.map((g) =>
        g.id === groupId ? { ...g, x: nextX, y: nextY } : g
      ),
      items:
        posMap.size > 0
          ? s.items.map((item) => {
              const pos = posMap.get(item.id);
              return pos ? { ...item, x: pos.x, y: pos.y } : item;
            })
          : s.items,
    }));
  },

  deleteBoardGroup: (id) => {
    get().pushBoardUndoSnapshot();
    set((s) => ({
      boardGroups: s.boardGroups.filter((g) => g.id !== id),
      isDirty: true,
    }));
  },

  createBoardNote: (worldX, worldY) => {
    get().pushBoardUndoSnapshot();
    const note: BoardNote = {
      id: generateId('note'),
      text: '',
      color: '#f59e0b',
      fontSize: 13,
      x: Math.round(worldX - 110),
      y: Math.round(worldY - 60),
      width: 220,
      height: 120,
    };
    set((s) => ({
      boardNotes: [...s.boardNotes, note],
      isDirty: true,
    }));
    return note;
  },

  updateBoardNote: (id, patch) =>
    set((s) => ({
      boardNotes: s.boardNotes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      isDirty: true,
    })),

  deleteBoardNote: (id) => {
    get().pushBoardUndoSnapshot();
    set((s) => ({
      boardNotes: s.boardNotes.filter((n) => n.id !== id),
      isDirty: true,
    }));
  },

  openStudyForBoardItem: (id) => {
    const item = get().items.find((i) => i.id === id);
    if (!item) return;
    set({
      studyUndoStack: [],
      studyRedoStack: [],
      activeStudyTarget: {
        boardItemId: item.id,
        videoId: item.videoId,
        title: item.title,
        filePath: item.filePath,
        proxyPath: item.proxyPath,
        detectedFps: item.detectedFps,
        durationSec: item.durationSec,
        width: item.width,
        height: item.height,
        trimStartSec: item.trimStartSec ?? 0,
        trimEndSec: item.trimEndSec ?? null,
      },
    });
  },

  openStudyForLibraryVideo: (video) => {
    set({
      studyUndoStack: [],
      studyRedoStack: [],
      activeStudyTarget: {
        videoId: video.id,
        title: video.title,
        filePath: video.filePath,
        proxyPath: video.proxyPath,
        detectedFps: video.detectedFps,
        durationSec: video.durationSec,
        width: video.width,
        height: video.height,
        trimStartSec: video.trimStartSec ?? 0,
        trimEndSec: video.trimEndSec ?? null,
      },
    });
  },

  closeStudy: () =>
    set({ activeStudyTarget: null, studyUndoStack: [], studyRedoStack: [] }),

  getActiveStudyData: () => {
    const { activeStudyTarget, items, libraryStudyData } = get();
    if (!activeStudyTarget) return createDefaultStudyClipData();
    if (activeStudyTarget.boardItemId) {
      const item = items.find((i) => i.id === activeStudyTarget.boardItemId);
      if (item) return item.study;
    }
    const key = activeStudyTarget.videoId || activeStudyTarget.filePath;
    return libraryStudyData[key] ?? createDefaultStudyClipData();
  },

  updateActiveStudyData: (updater) =>
    set((s) => {
      const target = s.activeStudyTarget;
      if (!target) return s;

      if (target.boardItemId) {
        return {
          isDirty: true,
          items: s.items.map((item) =>
            item.id === target.boardItemId
              ? { ...item, study: updater(item.study) }
              : item
          ),
        };
      }

      const key = target.videoId || target.filePath;
      const current = s.libraryStudyData[key] ?? createDefaultStudyClipData();
      return {
        isDirty: true,
        libraryStudyData: {
          ...s.libraryStudyData,
          [key]: updater(current),
        },
      };
    }),

  upsertMarkerAtFrame: (frame, type) => {
    get().pushStudyUndoSnapshot();
    const current = get().getActiveStudyData();
    const existing = current.markers.find((m) => m.frame === frame);
    if (existing) {
      const updated: KeyframeMarker = { ...existing, type };
      get().updateActiveStudyData((prev) => ({
        ...prev,
        markers: prev.markers.map((m) => (m.id === existing.id ? updated : m)),
      }));
      return updated;
    }
    const created: KeyframeMarker = {
      id: generateId('mrk'),
      frame,
      type,
      note: '',
    };
    get().updateActiveStudyData((prev) => ({
      ...prev,
      markers: [...prev.markers, created].sort((a, b) => a.frame - b.frame),
    }));
    return created;
  },

  updateMarker: (markerId, patch) => {
    get().pushStudyUndoSnapshot();
    get().updateActiveStudyData((prev) => ({
      ...prev,
      markers: prev.markers
        .map((m) => (m.id === markerId ? { ...m, ...patch } : m))
        .sort((a, b) => a.frame - b.frame),
    }));
  },

  moveMarkers: (updates) => {
    if (updates.length === 0) return;
    const frameById = new Map(updates.map((u) => [u.id, u.frame]));
    get().updateActiveStudyData((prev) => ({
      ...prev,
      markers: prev.markers
        .map((m) =>
          frameById.has(m.id) ? { ...m, frame: frameById.get(m.id)! } : m
        )
        .sort((a, b) => a.frame - b.frame),
    }));
  },

  deleteMarker: (markerId) => {
    get().pushStudyUndoSnapshot();
    get().updateActiveStudyData((prev) => ({
      ...prev,
      markers: prev.markers.filter((m) => m.id !== markerId),
    }));
  },

  deleteMarkers: (markerIds) => {
    if (markerIds.length === 0) return;
    get().pushStudyUndoSnapshot();
    const idSet = new Set(markerIds);
    get().updateActiveStudyData((prev) => ({
      ...prev,
      markers: prev.markers.filter((m) => !idSet.has(m.id)),
    }));
  },

  pushStudyUndoSnapshot: () => {
    const cur = get().getActiveStudyData();
    const limit = Math.max(5, useUIStore.getState().sceneSettings.maxUndoHistory || 50);
    const snapshot: StudyUndoSnapshot = {
      strokes: structuredClone(cur.strokes),
      arcs: structuredClone(cur.arcs),
      markers: structuredClone(cur.markers),
      tracks: structuredClone(cur.tracks || []),
    };
    set((s) => ({
      studyUndoStack: [...s.studyUndoStack.slice(-(limit - 1)), snapshot],
      studyRedoStack: [],
    }));
  },

  addStudyStroke: (stroke) => {
    get().pushStudyUndoSnapshot();
    get().updateActiveStudyData((prev) => ({
      ...prev,
      strokes: [...prev.strokes, stroke],
    }));
  },

  clearStudyFrame: (frame) => {
    const cur = get().getActiveStudyData();
    const hasAnything =
      cur.strokes.some((s) => s.frame === frame) ||
      cur.arcs.some((a) => a.frame === frame);
    if (!hasAnything) return;
    get().pushStudyUndoSnapshot();
    get().updateActiveStudyData((prev) => ({
      ...prev,
      strokes: prev.strokes.filter((s) => s.frame !== frame),
      arcs: prev.arcs.filter((a) => a.frame !== frame),
    }));
  },

  addStudyArc: (arc) => {
    get().pushStudyUndoSnapshot();
    get().updateActiveStudyData((prev) => ({
      ...prev,
      arcs: [...prev.arcs, arc],
    }));
  },

  updateStudyArc: (arcId, updater, recordUndo = false) => {
    if (recordUndo) {
      get().pushStudyUndoSnapshot();
    }
    get().updateActiveStudyData((prev) => ({
      ...prev,
      arcs: prev.arcs.map((a) => (a.id === arcId ? updater(a) : a)),
    }));
  },

  deleteStudyArc: (arcId) => {
    get().pushStudyUndoSnapshot();
    get().updateActiveStudyData((prev) => ({
      ...prev,
      arcs: prev.arcs.filter((a) => a.id !== arcId),
    }));
  },

  undoStudyDrawing: () => {
    const { studyUndoStack } = get();
    if (studyUndoStack.length === 0) return;
    const limit = Math.max(
      5,
      useUIStore.getState().sceneSettings.maxUndoHistory || 50
    );
    const prevSnapshot = studyUndoStack[studyUndoStack.length - 1];
    const cur = get().getActiveStudyData();
    const curSnapshot: StudyUndoSnapshot = {
      strokes: structuredClone(cur.strokes),
      arcs: structuredClone(cur.arcs),
      markers: structuredClone(cur.markers),
      tracks: structuredClone(cur.tracks || []),
    };
    set((s) => ({
      studyUndoStack: s.studyUndoStack.slice(0, -1),
      studyRedoStack: [...s.studyRedoStack.slice(-(limit - 1)), curSnapshot],
    }));
    get().updateActiveStudyData((prev) => ({
      ...prev,
      strokes: prevSnapshot.strokes,
      arcs: prevSnapshot.arcs,
      markers: prevSnapshot.markers,
      tracks: prevSnapshot.tracks,
    }));
  },

  redoStudyDrawing: () => {
    const { studyRedoStack } = get();
    if (studyRedoStack.length === 0) return;
    const limit = Math.max(
      5,
      useUIStore.getState().sceneSettings.maxUndoHistory || 50
    );
    const nextSnapshot = studyRedoStack[studyRedoStack.length - 1];
    const cur = get().getActiveStudyData();
    const curSnapshot: StudyUndoSnapshot = {
      strokes: structuredClone(cur.strokes),
      arcs: structuredClone(cur.arcs),
      markers: structuredClone(cur.markers),
      tracks: structuredClone(cur.tracks || []),
    };
    set((s) => ({
      studyRedoStack: s.studyRedoStack.slice(0, -1),
      studyUndoStack: [...s.studyUndoStack.slice(-(limit - 1)), curSnapshot],
    }));
    get().updateActiveStudyData((prev) => ({
      ...prev,
      strokes: nextSnapshot.strokes,
      arcs: nextSnapshot.arcs,
      markers: nextSnapshot.markers,
      tracks: nextSnapshot.tracks,
    }));
  },

  createMotionTrack: (name, color) => {
    get().pushStudyUndoSnapshot();
    const track: MotionTrack = {
      id: generateId('trk'),
      name,
      color,
      points: [],
    };
    get().updateActiveStudyData((prev) => ({
      ...prev,
      tracks: [...(prev.tracks || []), track],
    }));
    return track;
  },

  upsertMotionTrackPoint: (trackId, frame, x, y) => {
    get().pushStudyUndoSnapshot();
    get().updateActiveStudyData((prev) => ({
      ...prev,
      tracks: (prev.tracks || []).map((t) => {
        if (t.id !== trackId) return t;
        const filtered = t.points.filter((p) => p.frame !== frame);
        return {
          ...t,
          points: [...filtered, { frame, x, y }].sort((a, b) => a.frame - b.frame),
        };
      }),
    }));
  },

  deleteMotionTrack: (trackId) => {
    get().pushStudyUndoSnapshot();
    get().updateActiveStudyData((prev) => ({
      ...prev,
      tracks: (prev.tracks || []).filter((t) => t.id !== trackId),
    }));
  },

  clearMotionTrackPoints: (trackId) => {
    get().pushStudyUndoSnapshot();
    get().updateActiveStudyData((prev) => ({
      ...prev,
      tracks: (prev.tracks || []).map((t) =>
        t.id === trackId ? { ...t, points: [] } : t
      ),
    }));
  },
}));
