import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Clock,
  Copy,
  Eraser,
  FilePlus,
  Focus,
  FolderOpen,
  Maximize,
  Maximize2,
  MousePointer2,
  Pencil,
  Redo2,
  RotateCcw,
  Save,
  Scissors,
  Settings,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { BoardDrawLayer } from '@/components/BoardDrawLayer';
import { ColorPickerPopover } from '@/components/ColorPickerPopover';
import { LIBRARY_DRAG_MIME } from '@/components/LibrarySidebar';
import { VideoCard } from '@/components/VideoCard';
import { useLibraryStore } from '@/store/libraryStore';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import type { BoardItem, LibraryVideoItem } from '@/types/models';
import { probeAndEnqueueVideos } from '@/utils/importHelper';

type ContextMenuState =
  | { kind: 'card'; x: number; y: number; itemId: string }
  | { kind: 'canvas'; x: number; y: number }
  | null;

const BOARD_BRUSH_SWATCHES = [
  '#f59e0b', // Gold
  '#ef4444', // Red
  '#38bdf8', // Cyan
  '#22c55e', // Green
  '#ffffff', // White
  '#111827', // Black
];

export const BoardView: React.FC = () => {
  const {
    boardCamera,
    setBoardCamera,
    resetCamera,
    fitAllItems,
    items,
    selectedItemIds,
    selectItem,
    setSelectedItemIds,
    duplicateItem,
    deleteItem,
    deleteItems,
    openStudyForBoardItem,
    addBoardItemFromLibrary,
    missingItemFiles,
    requestNewScene,
    saveScene,
    saveSceneAs,
    requestOpenScene,
    requestOpenSceneFromPath,
    boardStrokes,
    redoBoardStrokes,
    undoBoardStroke,
    redoBoardStroke,
    clearBoardStrokes,
  } = useProjectStore();

  const {
    overlayMode,
    setMode,
    sceneSettings,
    setSceneSettingsOpen,
    setEditingBoardItemId,
    boardTool,
    setBoardTool,
    boardEraserMode,
    setBoardEraserMode,
    boardBrushColor,
    setBoardBrushColor,
    boardBrushSize,
    setBoardBrushSize,
  } = useUIStore();
  const recentBoards = useLibraryStore((s) => s.boards);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState>(null);
  const [recentSubmenuOpen, setRecentSubmenuOpen] = useState(false);
  const [selectionBox, setSelectionBox] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  // Track Space key for Space + Left-Click pan & Delete key for removing selected card
  useEffect(() => {
    const isInputFocused = () => {
      const el = document.activeElement;
      return (
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        (el instanceof HTMLElement && el.isContentEditable)
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isInputFocused()) return;
      if (e.key === 'Escape' && contextMenu) {
        setContextMenu(null);
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpacePressed(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redoBoardStroke();
        } else {
          undoBoardStroke();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redoBoardStroke();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const k = e.key.toLowerCase();
        const kb = sceneSettings.keybindings;
        if (k === kb.selectTool) setBoardTool('select');
        else if (k === kb.drawTool) setBoardTool('draw');
        else if (k === kb.eraserTool) setBoardTool('erase');
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedItemIds.length > 0) {
        e.preventDefault();
        deleteItems(selectedItemIds);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };

    const onBlur = () => {
      setSpacePressed(false);
      setIsPanning(false);
      setContextMenu(null);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    selectedItemIds,
    deleteItems,
    contextMenu,
    undoBoardStroke,
    redoBoardStroke,
    setBoardTool,
    sceneSettings.keybindings,
  ]);

  // Close context menu on any outside click
  useEffect(() => {
    if (!contextMenu) {
      setRecentSubmenuOpen(false);
      return;
    }
    const onPointerDown = () => setContextMenu(null);
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [contextMenu]);

  // Smooth zoom centered on cursor
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (contextMenu) setContextMenu(null);
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const step = 1 + 0.1 * (sceneSettings.zoomSensitivity || 1);
    const zoomFactor = e.deltaY < 0 ? step : 1 / step;
    const nextZoom = Math.max(0.1, Math.min(4.0, boardCamera.zoom * zoomFactor));

    const worldX = (mouseX - boardCamera.x) / boardCamera.zoom;
    const worldY = (mouseY - boardCamera.y) / boardCamera.zoom;

    const nextX = mouseX - worldX * nextZoom;
    const nextY = mouseY - worldY * nextZoom;

    setBoardCamera({ x: nextX, y: nextY, zoom: nextZoom });
  };

  // Middle-click drag OR Space + Left-click drag to pan
  const handlePointerDown = (e: React.PointerEvent) => {
    const wantsPan = e.button === 1 || (e.button === 0 && spacePressed);

    if (wantsPan) {
      e.preventDefault();
      setContextMenu(null);
      setIsPanning(true);

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const startCamX = boardCamera.x;
      const startCamY = boardCamera.y;

      const onMove = (ev: PointerEvent) => {
        setBoardCamera({
          x: startCamX + (ev.clientX - startClientX),
          y: startCamY + (ev.clientY - startClientY),
          zoom: boardCamera.zoom,
        });
      };

      const onUp = () => {
        setIsPanning(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    // Left-clicking & dragging empty canvas in Select mode = Box-Select multiple cards
    if (e.button === 0 && boardTool === 'select') {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const startX = e.clientX - rect.left;
      const startY = e.clientY - rect.top;
      let didDrag = false;

      const onMove = (ev: PointerEvent) => {
        const curX = ev.clientX - rect.left;
        const curY = ev.clientY - rect.top;
        if (!didDrag && Math.hypot(curX - startX, curY - startY) > 5) {
          didDrag = true;
        }
        if (!didDrag) return;

        const left = Math.min(startX, curX);
        const top = Math.min(startY, curY);
        const width = Math.abs(curX - startX);
        const height = Math.abs(curY - startY);
        setSelectionBox({ left, top, width, height });

        const boxRight = left + width;
        const boxBottom = top + height;
        const hitIds = items
          .filter((item) => {
            const sx = boardCamera.x + item.x * boardCamera.zoom;
            const sy = boardCamera.y + item.y * boardCamera.zoom;
            const sw = item.displayWidth * boardCamera.zoom;
            const sh = item.displayHeight * boardCamera.zoom;
            return (
              sx < boxRight &&
              sx + sw > left &&
              sy < boxBottom &&
              sy + sh > top
            );
          })
          .map((item) => item.id);
        setSelectedItemIds(hitIds);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setSelectionBox(null);
        if (!didDrag) {
          selectItem(null);
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    }
  };

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 240, y: 180 };
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - boardCamera.x) / boardCamera.zoom,
      y: (sy - boardCamera.y) / boardCamera.zoom,
    };
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    const worldPos = screenToWorld(e.clientX, e.clientY);

    // 1. Drag from Library Sidebar -> place straight onto board
    const libPayload = e.dataTransfer.getData(LIBRARY_DRAG_MIME);
    if (libPayload) {
      try {
        const video = JSON.parse(libPayload) as LibraryVideoItem;
        if (video?.filePath) {
          addBoardItemFromLibrary(video, worldPos.x, worldPos.y);
          return;
        }
      } catch {
        // fall through to OS files
      }
    }

    // 2. Drag from Windows Explorer -> open Import & Trim pop-up (also saves to Library)
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      const paths = files
        .map((f) => window.anilyzeAPI.getPathForFile(f))
        .filter(Boolean);
      if (paths.length > 0) {
        await probeAndEnqueueVideos(paths, {
          target: 'board',
          worldX: worldPos.x,
          worldY: worldPos.y,
        });
      }
    }
  };

  const handleOpenCardContextMenu = (e: React.MouseEvent, item: BoardItem) => {
    const menuWidth = 184;
    const menuHeight = 160;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 8);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 8);
    setContextMenu({
      kind: 'card',
      x: Math.max(8, x),
      y: Math.max(8, y),
      itemId: item.id,
    });
  };

  const handleOpenCanvasContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const menuWidth = 200;
    const menuHeight = 250;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 8);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 8);
    setContextMenu({
      kind: 'canvas',
      x: Math.max(8, x),
      y: Math.max(8, y),
    });
  };

  const handleFitAll = () => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    fitAllItems(rect.width, rect.height);
  };

  const dotSpacing = Math.max(12, 28 * boardCamera.zoom);

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setIsDragOver(false);
        }
      }}
      onDrop={handleDrop}
      onAuxClick={(e) => {
        if (e.button === 1) e.preventDefault();
      }}
      onContextMenu={handleOpenCanvasContextMenu}
      style={{
        backgroundColor: sceneSettings.canvasBgColor,
        ...(sceneSettings.showGrid
          ? {
              backgroundImage: `radial-gradient(${sceneSettings.gridColor} 1px, transparent 1px)`,
              backgroundSize: `${dotSpacing}px ${dotSpacing}px`,
              backgroundPosition: `${boardCamera.x}px ${boardCamera.y}px`,
            }
          : {}),
      }}
      className={`flex-1 h-full relative overflow-hidden ${
        isPanning
          ? 'cursor-grabbing'
          : spacePressed
          ? 'cursor-grab'
          : 'cursor-default'
      }`}
    >
      {/* Screen-space positioned VideoCards (isolated stacking context z-10) */}
      <div className="absolute inset-0 z-10 pointer-events-none">
        {items.map((item) => (
          <div key={item.id} className="pointer-events-auto">
            <VideoCard
              item={item}
              camera={boardCamera}
              isSelected={selectedItemIds.includes(item.id)}
              isMissing={!!missingItemFiles[item.id]}
              onOpenContextMenu={handleOpenCardContextMenu}
            />
          </div>
        ))}
      </div>

      {/* Board Multi-Select Marquee Box */}
      {selectionBox && (
        <div
          style={{
            left: `${selectionBox.left}px`,
            top: `${selectionBox.top}px`,
            width: `${selectionBox.width}px`,
            height: `${selectionBox.height}px`,
          }}
          className="absolute z-25 pointer-events-none bg-studio-accent/15 border border-dashed border-studio-accent rounded-sm"
        />
      )}

      {/* Crisp High-DPI Infinite Canvas Drawing Layer (above cards, below HUD) */}
      <BoardDrawLayer camera={boardCamera} spacePressed={spacePressed} />

      {/* Empty Board Hint */}
      {items.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="max-w-md text-center px-6 py-8 rounded-xl border border-dashed border-studio-border bg-studio-surface/70 backdrop-blur-sm">
            <div className="w-11 h-11 rounded-full bg-studio-accent/15 border border-studio-accent/30 flex items-center justify-center mx-auto mb-3">
              <Upload className="w-5 h-5 text-studio-accent" />
            </div>
            <h2 className="text-sm font-semibold text-studio-text">
              Infinite Reference Board
            </h2>
            <p className="text-xs text-studio-muted mt-1.5 leading-relaxed">
              Drag &amp; drop videos from <strong>Windows Explorer</strong> or the{' '}
              <strong>Library Sidebar</strong> anywhere on this canvas.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] text-studio-dim font-mono">
              <span className="px-2 py-0.5 rounded bg-studio-panel border border-studio-border">
                Middle-Drag / Space+Drag: Pan
              </span>
              <span className="px-2 py-0.5 rounded bg-studio-panel border border-studio-border">
                Scroll: Zoom
              </span>
              <span className="px-2 py-0.5 rounded bg-studio-panel border border-studio-border">
                Right-Click Canvas: Menu
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Drop Highlight */}
      {isDragOver && (
        <div className="absolute inset-3 rounded-xl border-2 border-dashed border-studio-accent bg-studio-accent/5 pointer-events-none flex items-center justify-center z-30">
          <div className="px-4 py-2 rounded-lg bg-studio-surface/95 border border-studio-accent text-xs font-medium text-studio-accent shadow-xl">
            Drop video onto Reference Board
          </div>
        </div>
      )}

      {/* Right-Click Card Context Menu */}
      {contextMenu?.kind === 'card' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className="fixed z-50 w-44 rounded-lg bg-studio-panel border border-studio-border shadow-2xl py-1 text-xs text-studio-text"
        >
          <button
            onClick={() => {
              openStudyForBoardItem(contextMenu.itemId);
              setMode('study');
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-studio-accent hover:text-studio-bg transition-colors text-left"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="font-medium">Study Mode</span>
          </button>

          <button
            onClick={() => {
              setEditingBoardItemId(contextMenu.itemId);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-studio-hover transition-colors text-left"
          >
            <Scissors className="w-3.5 h-3.5 text-studio-muted" />
            <span>Edit Video...</span>
          </button>

          <button
            onClick={() => {
              duplicateItem(contextMenu.itemId);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-studio-hover transition-colors text-left"
          >
            <Copy className="w-3.5 h-3.5 text-studio-muted" />
            <span>Duplicate</span>
          </button>

          <div className="my-1 border-t border-studio-border" />

          <button
            onClick={() => {
              deleteItem(contextMenu.itemId);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors text-left"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      )}

      {/* Right-Click Empty Canvas PureRef-Style Menu */}
      {contextMenu?.kind === 'canvas' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className="fixed z-50 w-48 rounded-lg bg-studio-panel border border-studio-border shadow-2xl py-1 text-xs text-studio-text"
        >
          <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-studio-dim">
            File
          </div>

          <button
            onClick={() => {
              setContextMenu(null);
              requestNewScene();
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-studio-hover transition-colors text-left"
          >
            <span className="flex items-center gap-2">
              <FilePlus className="w-3.5 h-3.5 text-studio-muted" />
              <span>New Scene</span>
            </span>
          </button>

          <button
            onClick={() => {
              setContextMenu(null);
              requestOpenScene();
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-studio-hover transition-colors text-left"
          >
            <span className="flex items-center gap-2">
              <FolderOpen className="w-3.5 h-3.5 text-studio-muted" />
              <span>Open...</span>
            </span>
            <span className="text-[10px] font-mono text-studio-dim">Ctrl+O</span>
          </button>

          {/* Open Recent Submenu */}
          <div
            className="relative"
            onMouseEnter={() => setRecentSubmenuOpen(true)}
            onMouseLeave={() => setRecentSubmenuOpen(false)}
          >
            <button
              onClick={() => setRecentSubmenuOpen((prev) => !prev)}
              className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-studio-hover transition-colors text-left"
            >
              <span className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-studio-muted" />
                <span>Open Recent</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-studio-dim" />
            </button>

            {recentSubmenuOpen && (
              <div
                className={`absolute top-0 w-52 rounded-lg bg-studio-panel border border-studio-border shadow-2xl py-1 text-xs ${
                  contextMenu.x > window.innerWidth - 420
                    ? 'right-full mr-1'
                    : 'left-full ml-1'
                }`}
              >
                {recentBoards.length === 0 ? (
                  <div className="px-3 py-2 text-[11px] text-studio-dim">
                    No recent scenes
                  </div>
                ) : (
                  recentBoards.map((board) => (
                    <button
                      key={board.id}
                      onClick={() => {
                        setContextMenu(null);
                        requestOpenSceneFromPath(board.filePath);
                      }}
                      title={board.filePath}
                      className="w-full px-3 py-1.5 text-left truncate hover:bg-studio-hover text-studio-text transition-colors"
                    >
                      {board.title}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <button
            onClick={() => {
              setContextMenu(null);
              saveScene();
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-studio-hover transition-colors text-left"
          >
            <span className="flex items-center gap-2">
              <Save className="w-3.5 h-3.5 text-studio-muted" />
              <span>Save</span>
            </span>
            <span className="text-[10px] font-mono text-studio-dim">Ctrl+S</span>
          </button>

          <button
            onClick={() => {
              setContextMenu(null);
              saveSceneAs();
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-studio-hover transition-colors text-left"
          >
            <span className="flex items-center gap-2">
              <Save className="w-3.5 h-3.5 text-studio-muted" />
              <span>Save As...</span>
            </span>
          </button>

          <div className="my-1 border-t border-studio-border" />

          <button
            onClick={() => {
              setContextMenu(null);
              setSceneSettingsOpen(true);
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-studio-hover transition-colors text-left"
          >
            <Settings className="w-3.5 h-3.5 text-studio-muted" />
            <span>Scene Settings...</span>
          </button>
        </div>
      )}

      {/* Bottom-Left Floating Board Draw Toolbar */}
      {!overlayMode && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.stopPropagation()}
          className="absolute bottom-3 left-3 z-30 flex items-center gap-1.5 bg-studio-surface/90 backdrop-blur-md border border-studio-border rounded-lg px-2 py-1 shadow-lg"
        >
          <button
            onClick={() => setBoardTool('select')}
            title={`Select & Move Cards (${sceneSettings.keybindings.selectTool.toUpperCase()})`}
            className={`p-1.5 rounded transition-colors ${
              boardTool === 'select'
                ? 'bg-studio-accent text-studio-bg'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
            }`}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setBoardTool('draw')}
            title={`Draw on Infinite Canvas (${sceneSettings.keybindings.drawTool.toUpperCase()})`}
            className={`p-1.5 rounded transition-colors ${
              boardTool === 'draw'
                ? 'bg-studio-accent text-studio-bg'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setBoardTool('erase')}
            title={`Erase Strokes (${sceneSettings.keybindings.eraserTool.toUpperCase()})`}
            className={`p-1.5 rounded transition-colors ${
              boardTool === 'erase'
                ? 'bg-studio-accent text-studio-bg'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-elevated'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>

          {(boardTool === 'draw' || boardTool === 'erase' || boardStrokes.length > 0) && (
            <>
              <div className="w-px h-4 bg-studio-border mx-0.5" />

              {boardTool === 'draw' && (
                <div className="flex items-center gap-1.5">
                  {BOARD_BRUSH_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      onClick={() => setBoardBrushColor(swatch)}
                      title={`Color ${swatch}`}
                      style={{ backgroundColor: swatch }}
                      className={`w-4 h-4 rounded-full border transition-transform ${
                        boardBrushColor.toLowerCase() === swatch.toLowerCase()
                          ? 'border-white scale-110 ring-1 ring-studio-accent'
                          : 'border-studio-border hover:scale-105'
                      }`}
                    />
                  ))}
                  <ColorPickerPopover
                    color={boardBrushColor}
                    onChange={setBoardBrushColor}
                  />
                </div>
              )}

              {boardTool === 'erase' && (
                <div className="flex items-center bg-studio-bg border border-studio-border rounded p-0.5 text-[10px] font-medium">
                  <button
                    onClick={() => setBoardEraserMode('pen')}
                    title="Pen Eraser — erases smoothly like pen on paper"
                    className={`px-2 py-0.5 rounded transition-colors ${
                      boardEraserMode === 'pen'
                        ? 'bg-studio-accent text-studio-bg font-semibold'
                        : 'text-studio-muted hover:text-studio-text'
                    }`}
                  >
                    Pen
                  </button>
                  <button
                    onClick={() => setBoardEraserMode('stroke')}
                    title="Stroke Eraser — deletes the entire line on touch"
                    className={`px-2 py-0.5 rounded transition-colors ${
                      boardEraserMode === 'stroke'
                        ? 'bg-studio-accent text-studio-bg font-semibold'
                        : 'text-studio-muted hover:text-studio-text'
                    }`}
                  >
                    Whole Line
                  </button>
                </div>
              )}

              {(boardTool === 'draw' || boardTool === 'erase') && (
                <div
                  className="flex items-center gap-1.5 pl-1"
                  title="Brush / Eraser Size"
                >
                  <input
                    type="range"
                    min={1}
                    max={24}
                    step={1}
                    value={boardBrushSize}
                    onChange={(e) => setBoardBrushSize(Number(e.target.value))}
                    className="studio-slider w-14"
                  />
                  <span className="text-[10px] font-mono text-studio-muted w-6 text-right">
                    {boardBrushSize}px
                  </span>
                </div>
              )}

              <div className="w-px h-4 bg-studio-border mx-0.5" />

              <button
                onClick={undoBoardStroke}
                disabled={boardStrokes.length === 0}
                title="Undo Stroke (Ctrl+Z)"
                className="p-1.5 rounded text-studio-muted hover:text-studio-text hover:bg-studio-elevated disabled:opacity-35 transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={redoBoardStroke}
                disabled={redoBoardStrokes.length === 0}
                title="Redo Stroke (Ctrl+Y)"
                className="p-1.5 rounded text-studio-muted hover:text-studio-text hover:bg-studio-elevated disabled:opacity-35 transition-colors"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>

              {boardStrokes.length > 0 && (
                <button
                  onClick={clearBoardStrokes}
                  title="Clear All Canvas Drawings"
                  className="p-1.5 rounded text-studio-muted hover:text-red-400 hover:bg-red-500/15 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Bottom-Right Canvas Controls HUD */}
      {!overlayMode && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-3 right-3 z-30 flex items-center gap-1 bg-studio-surface/90 backdrop-blur-md border border-studio-border rounded-lg px-2 py-1 shadow-lg"
        >
          <span className="text-[11px] font-mono text-studio-muted px-1.5">
            {items.length} {items.length === 1 ? 'clip' : 'clips'}
          </span>
          <div className="w-px h-4 bg-studio-border" />
          <span className="text-[11px] font-mono text-studio-text w-11 text-center">
            {Math.round(boardCamera.zoom * 100)}%
          </span>
          <button
            onClick={handleFitAll}
            title="Fit All Clips"
            className="p-1.5 rounded hover:bg-studio-elevated text-studio-muted hover:text-studio-text transition-colors"
          >
            <Focus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={resetCamera}
            title="Reset View (100%)"
            className="p-1.5 rounded hover:bg-studio-elevated text-studio-muted hover:text-studio-text transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => window.anilyzeAPI.toggleFullscreen()}
            title="Toggle Fullscreen (F11)"
            className="p-1.5 rounded hover:bg-studio-elevated text-studio-muted hover:text-studio-text transition-colors"
          >
            <Maximize className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
