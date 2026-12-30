import React, { useEffect } from 'react';
import { LibrarySidebar } from '@/components/LibrarySidebar';
import { SceneSettingsModal } from '@/components/SceneSettingsModal';
import { ToastContainer } from '@/components/ToastContainer';
import { TopBar } from '@/components/TopBar';
import { UnsavedChangesModal } from '@/components/UnsavedChangesModal';
import { VideoTrimModal } from '@/components/VideoTrimModal';
import { useLibraryStore } from '@/store/libraryStore';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { applyThemeToDocument } from '@/utils/themes';
import { BoardView } from '@/views/BoardView';
import { StudyView } from '@/views/StudyView';

export const App: React.FC = () => {
  const mode = useUIStore((s) => s.mode);
  const overlayMode = useUIStore((s) => s.overlayMode);
  const sceneSettings = useUIStore((s) => s.sceneSettings);
  const setSidebarOpen = useUIStore((s) => s.setSidebarOpen);
  const syncOverlayState = useUIStore((s) => s.syncOverlayState);
  const syncClickThroughState = useUIStore((s) => s.syncClickThroughState);
  const setIsMaximized = useUIStore((s) => s.setIsMaximized);
  const setShortcutWarning = useUIStore((s) => s.setShortcutWarning);

  const loadLibrary = useLibraryStore((s) => s.loadFromDisk);

  useEffect(() => {
    loadLibrary();

    window.anilyzeAPI.isMaximized().then(setIsMaximized);
    window.anilyzeAPI.getShortcutStatus().then((status) => {
      const failed: string[] = [];
      if (!status.overlayShortcutRegistered) failed.push('Ctrl+Shift+O');
      if (!status.clickThroughShortcutRegistered) failed.push('Ctrl+Shift+T');
      if (failed.length > 0) {
        setShortcutWarning(
          `Global shortcut(s) already in use by another app: ${failed.join(', ')}`
        );
      }
    });

    const unsubOverlay = window.anilyzeAPI.onOverlayToggle(syncOverlayState);
    const unsubClickThrough =
      window.anilyzeAPI.onClickThroughToggle(syncClickThroughState);
    const unsubMax = window.anilyzeAPI.onMaximizedChange(setIsMaximized);
    const unsubClose = window.anilyzeAPI.onCloseRequested(() => {
      useProjectStore.getState().requestAppClose();
    });
    const unsubOpenProject = window.anilyzeAPI.onOpenProjectFile((filePath) => {
      useProjectStore.getState().requestOpenSceneFromPath(filePath);
    });

    // If launched by double-clicking a .animstudy file in Windows Explorer, open it immediately
    window.anilyzeAPI.consumePendingProjectFile().then((filePath) => {
      if (filePath) {
        useProjectStore.getState().openSceneFromPath(filePath);
      }
    });

    // Silent background update scan shortly after launch
    const updateTimer = setTimeout(() => {
      window.anilyzeAPI.checkForUpdates().then((res) => {
        if (res.status === 'update-available' && res.latestVersion) {
          useUIStore
            .getState()
            .showToast(
              `Anilyze v${res.latestVersion} is available! Open Settings → About to download.`,
              'info'
            );
        }
      });
    }, 3500);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        window.anilyzeAPI.toggleFullscreen();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (e.shiftKey) {
          useProjectStore.getState().saveSceneAs();
        } else {
          useProjectStore.getState().saveScene();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        useProjectStore.getState().requestOpenScene();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      unsubOverlay();
      unsubClickThrough();
      unsubMax();
      unsubClose();
      unsubOpenProject();
      clearTimeout(updateTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    loadLibrary,
    syncOverlayState,
    syncClickThroughState,
    setIsMaximized,
    setShortcutWarning,
  ]);

  // Apply full app-wide theme CSS variables whenever theme/colors change
  useEffect(() => {
    applyThemeToDocument(
      sceneSettings.themePreset,
      sceneSettings.canvasBgColor,
      sceneSettings.accentColor
    );
  }, [
    sceneSettings.themePreset,
    sceneSettings.canvasBgColor,
    sceneSettings.accentColor,
  ]);

  // Auto-hide Library Sidebar in Study Mode if enabled in Settings
  useEffect(() => {
    if (mode === 'study' && sceneSettings.autoHideSidebarInStudy) {
      setSidebarOpen(false);
    }
  }, [mode, sceneSettings.autoHideSidebarInStudy, setSidebarOpen]);

  // Periodic Auto-Save for already-saved .animstudy projects
  useEffect(() => {
    const mins = sceneSettings.autoSaveMinutes;
    if (!mins || mins <= 0) return;
    const timer = setInterval(() => {
      const state = useProjectStore.getState();
      if (state.projectFilePath && state.isDirty) {
        state.saveScene();
      }
    }, mins * 60 * 1000);
    return () => clearInterval(timer);
  }, [sceneSettings.autoSaveMinutes]);

  // PureRef-style right-mouse-button drag to move the window in Overlay Mode
  useEffect(() => {
    if (!overlayMode || !sceneSettings.overlayRightClickDrag) return;

    let dragging = false;
    let boundsReady = false;
    let didMove = false;
    let suppressNextContextMenu = false;
    let startScreenX = 0;
    let startScreenY = 0;
    let startWinX = 0;
    let startWinY = 0;

    const onMouseDown = async (e: MouseEvent) => {
      if (e.button !== 2) return;
      dragging = true;
      boundsReady = false;
      didMove = false;
      startScreenX = e.screenX;
      startScreenY = e.screenY;
      const bounds = await window.anilyzeAPI.getWindowBounds();
      if (!dragging) return;
      startWinX = bounds.x;
      startWinY = bounds.y;
      boundsReady = true;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!dragging || !boundsReady) return;
      const dx = e.screenX - startScreenX;
      const dy = e.screenY - startScreenY;
      if (!didMove && Math.hypot(dx, dy) > 3) {
        didMove = true;
      }
      if (didMove) {
        window.anilyzeAPI.setWindowPosition(startWinX + dx, startWinY + dy);
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button !== 2 || !dragging) return;
      dragging = false;
      boundsReady = false;
      if (didMove) {
        suppressNextContextMenu = true;
        setTimeout(() => {
          suppressNextContextMenu = false;
        }, 120);
      }
    };

    const onContextMenuCapture = (e: MouseEvent) => {
      if (suppressNextContextMenu) {
        e.preventDefault();
        e.stopPropagation();
        suppressNextContextMenu = false;
      }
    };

    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('mousemove', onMouseMove, true);
    window.addEventListener('mouseup', onMouseUp, true);
    window.addEventListener('contextmenu', onContextMenuCapture, true);

    return () => {
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('mousemove', onMouseMove, true);
      window.removeEventListener('mouseup', onMouseUp, true);
      window.removeEventListener('contextmenu', onContextMenuCapture, true);
    };
  }, [overlayMode, sceneSettings.overlayRightClickDrag]);

  return (
    <div
      className={`w-screen h-screen flex flex-col overflow-hidden bg-studio-bg text-studio-text ${
        overlayMode ? 'ring-1 ring-inset ring-studio-accent/50' : ''
      }`}
    >
      <TopBar />
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <LibrarySidebar />
        <main className="flex-1 min-w-0 h-full flex overflow-hidden">
          {mode === 'study' ? <StudyView /> : <BoardView />}
        </main>
      </div>
      <VideoTrimModal />
      <SceneSettingsModal />
      <UnsavedChangesModal />
      <ToastContainer />
    </div>
  );
};

export default App;
