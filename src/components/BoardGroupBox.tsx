import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { useProjectStore } from '@/store/projectStore';
import type { BoardGroup, ViewportTransform } from '@/types/models';

const GROUP_COLORS = [
  { hex: '#f59e0b', label: 'Amber' },
  { hex: '#38bdf8', label: 'Sky' },
  { hex: '#22c55e', label: 'Emerald' },
  { hex: '#a855f7', label: 'Violet' },
  { hex: '#ef4444', label: 'Red' },
  { hex: '#94a3b8', label: 'Slate' },
];

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

interface BoardGroupBoxProps {
  group: BoardGroup;
  camera: ViewportTransform;
  isSelected: boolean;
  autoFocusTitle?: boolean;
  onTitleBlur?: () => void;
}

const BoardGroupBoxComponent: React.FC<BoardGroupBoxProps> = ({
  group,
  camera,
  isSelected,
  autoFocusTitle = false,
  onTitleBlur,
}) => {
  const updateBoardGroup = useProjectStore((s) => s.updateBoardGroup);
  const moveBoardGroupWithContents = useProjectStore(
    (s) => s.moveBoardGroupWithContents
  );
  const deleteBoardGroup = useProjectStore((s) => s.deleteBoardGroup);
  const selectGroup = useProjectStore((s) => s.selectGroup);
  const pushBoardUndoSnapshot = useProjectStore((s) => s.pushBoardUndoSnapshot);

  const [editing, setEditing] = useState(autoFocusTitle);
  const [titleDraft, setTitleDraft] = useState(group.title);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const colorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!colorMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (colorRef.current && !colorRef.current.contains(e.target as Node)) {
        setColorMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [colorMenuOpen]);

  useEffect(() => {
    if (autoFocusTitle) {
      setEditing(true);
      setTitleDraft(group.title);
    }
  }, [autoFocusTitle]);

  useEffect(() => {
    if (!editing) setTitleDraft(group.title);
  }, [group.title, editing]);

  const commitTitle = () => {
    const clean = titleDraft.trim() || group.title;
    updateBoardGroup(group.id, { title: clean });
    setEditing(false);
    onTitleBlur?.();
  };

  const zoom = camera.zoom;
  const screenX = Math.round(camera.x + group.x * zoom);
  const screenY = Math.round(camera.y + group.y * zoom);
  const screenW = Math.max(80, Math.round(group.width * zoom));
  const screenH = Math.max(60, Math.round(group.height * zoom));

  // Drag header to move group AND all VideoCards contained inside it (Unreal Comment Box style)
  const handleHeaderPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || editing) return;
    e.stopPropagation();
    selectGroup(group.id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = group.x;
    const startY = group.y;

    // Capture every VideoCard whose center lies inside this group box
    const allItems = useProjectStore.getState().items;
    const containedItems = allItems
      .filter((item) => {
        const cx = item.x + item.displayWidth / 2;
        const cy = item.y + item.displayHeight / 2;
        return (
          cx >= group.x &&
          cx <= group.x + group.width &&
          cy >= group.y &&
          cy <= group.y + group.height
        );
      })
      .map((item) => ({ id: item.id, startX: item.x, startY: item.y }));

    let pushedUndo = false;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / zoom;
      const dy = (ev.clientY - startClientY) / zoom;
      if (!pushedUndo && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
        pushedUndo = true;
        pushBoardUndoSnapshot();
      }
      moveBoardGroupWithContents(
        group.id,
        Math.round(startX + dx),
        Math.round(startY + dy),
        containedItems.map((c) => ({
          id: c.id,
          x: Math.round(c.startX + dx),
          y: Math.round(c.startY + dy),
        }))
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Free 8-direction resize of the group box
  const handleResizePointerDown = (dir: ResizeDir) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = group.x;
    const startY = group.y;
    const startW = group.width;
    const startH = group.height;
    const minW = 180;
    const minH = 120;
    let pushedUndo = false;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / zoom;
      const dy = (ev.clientY - startClientY) / zoom;
      if (!pushedUndo && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
        pushedUndo = true;
        pushBoardUndoSnapshot();
      }

      let nextX = startX;
      let nextY = startY;
      let nextW = startW;
      let nextH = startH;

      if (dir.includes('e')) {
        nextW = Math.max(minW, Math.round(startW + dx));
      }
      if (dir.includes('s')) {
        nextH = Math.max(minH, Math.round(startH + dy));
      }
      if (dir.includes('w')) {
        nextW = Math.max(minW, Math.round(startW - dx));
        nextX = Math.round(startX + (startW - nextW));
      }
      if (dir.includes('n')) {
        nextH = Math.max(minH, Math.round(startH - dy));
        nextY = Math.round(startY + (startH - nextH));
      }

      updateBoardGroup(group.id, {
        x: nextX,
        y: nextY,
        width: nextW,
        height: nextH,
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      style={{
        transform: `translate3d(${screenX}px, ${screenY}px, 0)`,
        width: `${screenW}px`,
        height: `${screenH}px`,
        backgroundColor: `${group.color}16`,
        borderColor: isSelected ? group.color : `${group.color}88`,
        boxShadow: isSelected ? `0 0 0 2px ${group.color}` : undefined,
      }}
      className="group/grp absolute top-0 left-0 rounded-lg border-2 pointer-events-none select-none"
    >
      {/* Draggable Comment Header Bar */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setEditing(true);
        }}
        style={{
          backgroundColor: `${group.color}38`,
          borderBottomColor: `${group.color}66`,
        }}
        className="pointer-events-auto h-8 px-2.5 rounded-t-[6px] border-b flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
      >
        {editing ? (
          <input
            autoFocus
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle();
              if (e.key === 'Escape') {
                setTitleDraft(group.title);
                setEditing(false);
                onTitleBlur?.();
              }
            }}
            onBlur={commitTitle}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-w-0 bg-studio-bg/90 border border-white/40 rounded px-1.5 py-0.5 text-xs font-semibold text-white outline-none"
          />
        ) : (
          <span
            title="Drag header to move group & clips • Double-click to rename"
            className="text-xs font-semibold text-white tracking-wide truncate drop-shadow"
          >
            {group.title}
          </span>
        )}

        {/* Color Dropdown & Ungroup Button */}
        {!editing && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className={`flex items-center gap-1 shrink-0 transition-opacity ${
              isSelected || colorMenuOpen
                ? 'opacity-100'
                : 'opacity-0 group-hover/grp:opacity-100'
            }`}
          >
            <div ref={colorRef} className="relative flex items-center">
              <button
                onClick={() => setColorMenuOpen((prev) => !prev)}
                title="Change Group Color"
                className="flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-black/30 transition-colors"
              >
                <span
                  style={{ backgroundColor: group.color }}
                  className="w-3 h-3 rounded-full border border-white/50"
                />
                <ChevronDown className="w-3 h-3 text-white/80" />
              </button>

              {colorMenuOpen && (
                <div className="absolute top-full right-0 mt-1 p-1.5 rounded-lg bg-studio-panel border border-studio-border shadow-2xl grid grid-cols-3 gap-1.5 z-50 w-24">
                  {GROUP_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      onClick={() => {
                        updateBoardGroup(group.id, { color: c.hex });
                        setColorMenuOpen(false);
                      }}
                      title={c.label}
                      style={{ backgroundColor: c.hex }}
                      className={`w-5 h-5 rounded-full border transition-transform ${
                        group.color.toLowerCase() === c.hex.toLowerCase()
                          ? 'border-white scale-110 ring-1 ring-studio-accent'
                          : 'border-black/40 hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={() => deleteBoardGroup(group.id)}
              title="Ungroup (Del — removes box, keeps videos)"
              className="p-0.5 rounded hover:bg-black/40 text-white/80 hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* 4-Edge & 4-Corner Resize Handles */}
      <div
        onPointerDown={handleResizePointerDown('n')}
        className="pointer-events-auto absolute top-0 left-3 right-3 h-1.5 cursor-ns-resize"
      />
      <div
        onPointerDown={handleResizePointerDown('s')}
        className="pointer-events-auto absolute bottom-0 left-3 right-3 h-1.5 cursor-ns-resize"
      />
      <div
        onPointerDown={handleResizePointerDown('w')}
        className="pointer-events-auto absolute left-0 top-3 bottom-3 w-1.5 cursor-ew-resize"
      />
      <div
        onPointerDown={handleResizePointerDown('e')}
        className="pointer-events-auto absolute right-0 top-3 bottom-3 w-1.5 cursor-ew-resize"
      />
      <div
        onPointerDown={handleResizePointerDown('nw')}
        className="pointer-events-auto absolute top-0 left-0 w-3 h-3 cursor-nwse-resize"
      />
      <div
        onPointerDown={handleResizePointerDown('ne')}
        className="pointer-events-auto absolute top-0 right-0 w-3 h-3 cursor-nesw-resize"
      />
      <div
        onPointerDown={handleResizePointerDown('sw')}
        className="pointer-events-auto absolute bottom-0 left-0 w-3 h-3 cursor-nesw-resize"
      />
      <div
        onPointerDown={handleResizePointerDown('se')}
        className="pointer-events-auto absolute bottom-0 right-0 w-3 h-3 cursor-nwse-resize"
      />
    </div>
  );
};

export const BoardGroupBox = React.memo(BoardGroupBoxComponent);
