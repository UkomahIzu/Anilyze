import { create } from 'zustand';
import {
  createDefaultStudyClipData,
  type AnimStudyProject,
  type ArcCurve,
  type BoardItem,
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
}

interface ProjectState {
  projectName: string;
  projectFilePath: string | null;
  isDirty: boolean;
  boardCamera: ViewportTransform;
  items: BoardItem[];
  boardStrokes: BoardStroke[];
  redoBoardStrokes: BoardStroke[];
  selectedItemId: string | null;
  selectedItemIds: string[];
  activeStudyTarget: StudyTarget | null;
  libraryStudyData: Record<string, StudyClipData>;
  studyUndoStack: Array<{ strokes: GreaseStroke[]; arcs: ArcCurve[] }>;
  studyRedoStack: Array<{ strokes: GreaseStroke[]; arcs: ArcCurve[] }>;
  missingItemFiles: Record<string, boolean>;

  setBoardCamera: (camera: ViewportTransform) => void;
  resetCamera: () => void;
  fitAllItems: (viewportWidth: number, viewportHeight: number) => void;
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

export const useProjectStore = create<ProjectState>((set, get) => ({
  projectName: 'Untitled Board',
  projectFilePath: null,
  isDirty: false,
  boardCamera: { x: 0, y: 0, zoom: 1 },
  items: [],
  boardStrokes: [],
  redoBoardStrokes: [],
  selectedItemId: null,
  selectedItemIds: [],
  activeStudyTarget: null,
  libraryStudyData: {},
  studyUndoStack: [],
  studyRedoStack: [],
  missingItemFiles: {},

  setBoardCamera: (camera) => set({ boardCamera: camera }),

  resetCamera: () => set({ boardCamera: { x: 0, y: 0, zoom: 1 } }),

  setProjectName: (name) => set({ projectName: name.trim() || 'Untitled Board', isDirty: true }),

  newScene: () =>
    set({
      projectName: 'Untitled Board',
      projectFilePath: null,
      isDirty: false,
      boardCamera: { x: 0, y: 0, zoom: 1 },
      items: [],
      boardStrokes: [],
      redoBoardStrokes: [],
      selectedItemId: null,
      activeStudyTarget: null,
      missingItemFiles: {},
    }),

  saveScene: async () => {
    const state = get();
    if (!state.projectFilePath) {
      return state.saveSceneAs();
    }
    const payload: AnimStudyProject = {
      version: 1,
      name: state.projectName,
      updatedAt: Date.now(),
      boardCamera: state.boardCamera,
      items: state.items,
      boardStrokes: state.boardStrokes,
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
    const payload: AnimStudyProject = {
      version: 1,
      name: state.projectName,
      updatedAt: Date.now(),
      boardCamera: state.boardCamera,
      items: state.items,
      boardStrokes: state.boardStrokes,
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
    set({
      projectName: loadedName,
      projectFilePath: filePath,
      isDirty: false,
      boardCamera: project.boardCamera || { x: 0, y: 0, zoom: 1 },
      items: Array.isArray(project.items) ? project.items : [],
      boardStrokes: Array.isArray(project.boardStrokes) ? project.boardStrokes : [],
      redoBoardStrokes: [],
      selectedItemId: null,
      activeStudyTarget: null,
      missingItemFiles: {},
    });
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
    set({
      projectName: loadedName,
      projectFilePath: filePath,
      isDirty: false,
      boardCamera: project.boardCamera || { x: 0, y: 0, zoom: 1 },
      items: Array.isArray(project.items) ? project.items : [],
      boardStrokes: Array.isArray(project.boardStrokes) ? project.boardStrokes : [],
      redoBoardStrokes: [],
      selectedItemId: null,
      activeStudyTarget: null,
      missingItemFiles: {},
    });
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
    const { items } = get();
    if (items.length === 0 || viewportWidth <= 0 || viewportHeight <= 0) {
      set({ boardCamera: { x: 0, y: 0, zoom: 1 } });
      return;
    }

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

    const contentW = Math.max(1, maxX - minX);
    const contentH = Math.max(1, maxY - minY);
    const padding = 64;
    const zoom = Math.max(
      0.15,
      Math.min(
        1.5,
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

  selectItem: (id) =>
    set({ selectedItemId: id, selectedItemIds: id ? [id] : [] }),

  setSelectedItemIds: (ids) =>
    set({
      selectedItemIds: ids,
      selectedItemId: ids.length > 0 ? ids[ids.length - 1] : null,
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
      };
    }),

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
    const idSet = new Set(ids);
    set((s) => ({
      items: s.items.filter((item) => !idSet.has(item.id)),
      selectedItemId:
        s.selectedItemId && idSet.has(s.selectedItemId) ? null : s.selectedItemId,
      selectedItemIds: s.selectedItemIds.filter((id) => !idSet.has(id)),
      isDirty: true,
    }));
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

  updateBoardItem: (id, patch) =>
    set((s) => ({
      items: s.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      isDirty: true,
    })),

  duplicateItem: (id) =>
    set((s) => {
      const source = s.items.find((i) => i.id === id);
      if (!source) return s;
      const maxZ = s.items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
      const copy: BoardItem = {
        ...structuredClone(source),
        id: generateId('card'),
        x: source.x + 32,
        y: source.y + 32,
        zIndex: maxZ + 1,
      };
      return {
        items: [...s.items, copy],
        selectedItemId: copy.id,
        isDirty: true,
      };
    }),

  deleteItem: (id) =>
    set((s) => ({
      items: s.items.filter((item) => item.id !== id),
      selectedItemId: s.selectedItemId === id ? null : s.selectedItemId,
      isDirty: true,
    })),

  relocateBoardItem: async (id) => {
    const newPath = await window.anilyzeAPI.relocateFileDialog();
    if (!newPath) return;
    const probe = await window.anilyzeAPI.probeVideo(newPath);
    set((s) => {
      const nextMissing = { ...s.missingItemFiles };
      delete nextMissing[id];
      return {
        missingItemFiles: nextMissing,
        isDirty: true,
        items: s.items.map((item) =>
          item.id === id
            ? {
                ...item,
                filePath: newPath,
                proxyPath: null,
                title: getFileNameWithoutExt(newPath),
                detectedFps: probe.detectedFps || item.detectedFps,
                durationSec: probe.durationSec || item.durationSec,
                width: probe.width || item.width,
                height: probe.height || item.height,
              }
            : item
        ),
      };
    });
  },

  markItemMissing: (id, missing) =>
    set((s) => {
      const next = { ...s.missingItemFiles };
      if (missing) next[id] = true;
      else delete next[id];
      return { missingItemFiles: next };
    }),

  addBoardStroke: (stroke) =>
    set((s) => ({
      boardStrokes: [...s.boardStrokes, stroke],
      redoBoardStrokes: [],
      isDirty: true,
    })),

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

  undoBoardStroke: () =>
    set((s) => {
      if (s.boardStrokes.length === 0) return s;
      const last = s.boardStrokes[s.boardStrokes.length - 1];
      return {
        boardStrokes: s.boardStrokes.slice(0, -1),
        redoBoardStrokes: [...s.redoBoardStrokes, last],
        isDirty: true,
      };
    }),

  redoBoardStroke: () =>
    set((s) => {
      if (s.redoBoardStrokes.length === 0) return s;
      const next = s.redoBoardStrokes[s.redoBoardStrokes.length - 1];
      return {
        boardStrokes: [...s.boardStrokes, next],
        redoBoardStrokes: s.redoBoardStrokes.slice(0, -1),
        isDirty: true,
      };
    }),

  clearBoardStrokes: () =>
    set((s) => {
      if (s.boardStrokes.length === 0) return s;
      return {
        boardStrokes: [],
        redoBoardStrokes: [],
        isDirty: true,
      };
    }),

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
        libraryStudyData: {
          ...s.libraryStudyData,
          [key]: updater(current),
        },
      };
    }),

  upsertMarkerAtFrame: (frame, type) => {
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
    get().updateActiveStudyData((prev) => ({
      ...prev,
      markers: prev.markers.filter((m) => m.id !== markerId),
    }));
  },

  deleteMarkers: (markerIds) => {
    if (markerIds.length === 0) return;
    const idSet = new Set(markerIds);
    get().updateActiveStudyData((prev) => ({
      ...prev,
      markers: prev.markers.filter((m) => !idSet.has(m.id)),
    }));
  },

  pushStudyUndoSnapshot: () => {
    const cur = get().getActiveStudyData();
    const limit = Math.max(5, useUIStore.getState().sceneSettings.maxUndoHistory || 50);
    const snapshot = {
      strokes: structuredClone(cur.strokes),
      arcs: structuredClone(cur.arcs),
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
    const curSnapshot = {
      strokes: structuredClone(cur.strokes),
      arcs: structuredClone(cur.arcs),
    };
    set((s) => ({
      studyUndoStack: s.studyUndoStack.slice(0, -1),
      studyRedoStack: [...s.studyRedoStack.slice(-(limit - 1)), curSnapshot],
    }));
    get().updateActiveStudyData((prev) => ({
      ...prev,
      strokes: prevSnapshot.strokes,
      arcs: prevSnapshot.arcs,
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
    const curSnapshot = {
      strokes: structuredClone(cur.strokes),
      arcs: structuredClone(cur.arcs),
    };
    set((s) => ({
      studyRedoStack: s.studyRedoStack.slice(0, -1),
      studyUndoStack: [...s.studyUndoStack.slice(-(limit - 1)), curSnapshot],
    }));
    get().updateActiveStudyData((prev) => ({
      ...prev,
      strokes: nextSnapshot.strokes,
      arcs: nextSnapshot.arcs,
    }));
  },

  createMotionTrack: (name, color) => {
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
    get().updateActiveStudyData((prev) => ({
      ...prev,
      tracks: (prev.tracks || []).filter((t) => t.id !== trackId),
    }));
  },

  clearMotionTrackPoints: (trackId) => {
    get().updateActiveStudyData((prev) => ({
      ...prev,
      tracks: (prev.tracks || []).map((t) =>
        t.id === trackId ? { ...t, points: [] } : t
      ),
    }));
  },
}));
