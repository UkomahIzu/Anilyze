import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Minus, Plus, X } from 'lucide-react';
import { useProjectStore } from '@/store/projectStore';
import type { BoardNote, ViewportTransform } from '@/types/models';

const NOTE_COLORS = [
  { hex: '#f59e0b', label: 'Amber' },
  { hex: '#38bdf8', label: 'Sky' },
  { hex: '#22c55e', label: 'Emerald' },
  { hex: '#a855f7', label: 'Violet' },
  { hex: '#ef4444', label: 'Red' },
  { hex: '#94a3b8', label: 'Slate' },
];

interface BoardNoteCardProps {
  note: BoardNote;
  camera: ViewportTransform;
  isSelected: boolean;
  autoFocus?: boolean;
}

const BoardNoteCardComponent: React.FC<BoardNoteCardProps> = ({
  note,
  camera,
  isSelected,
  autoFocus = false,
}) => {
  const updateBoardNote = useProjectStore((s) => s.updateBoardNote);
  const deleteBoardNote = useProjectStore((s) => s.deleteBoardNote);
  const selectNote = useProjectStore((s) => s.selectNote);
  const pushBoardUndoSnapshot = useProjectStore((s) => s.pushBoardUndoSnapshot);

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

  const zoom = camera.zoom;
  const screenX = Math.round(camera.x + note.x * zoom);
  const screenY = Math.round(camera.y + note.y * zoom);
  const screenW = Math.max(130, Math.round(note.width * zoom));
  const screenH = Math.max(74, Math.round(note.height * zoom));

  const handleDragHeader = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    selectNote(note.id);
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = note.x;
    const startY = note.y;
    let pushedUndo = false;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / zoom;
      const dy = (ev.clientY - startClientY) / zoom;
      if (!pushedUndo && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
        pushedUndo = true;
        pushBoardUndoSnapshot();
      }
      updateBoardNote(note.id, {
        x: Math.round(startX + dx),
        y: Math.round(startY + dy),
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleResize = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    selectNote(note.id);
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startW = note.width;
    const startH = note.height;
    let pushedUndo = false;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / zoom;
      const dy = (ev.clientY - startClientY) / zoom;
      if (!pushedUndo && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
        pushedUndo = true;
        pushBoardUndoSnapshot();
      }
      updateBoardNote(note.id, {
        width: Math.max(150, Math.round(startW + dx)),
        height: Math.max(84, Math.round(startH + dy)),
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
      onPointerDown={(e) => {
        e.stopPropagation();
        selectNote(note.id);
      }}
      style={{
        transform: `translate3d(${screenX}px, ${screenY}px, 0)`,
        width: `${screenW}px`,
        height: `${screenH}px`,
        borderColor: isSelected ? note.color : `${note.color}88`,
        boxShadow: isSelected
          ? `0 0 0 2px ${note.color}, 0 12px 24px rgba(0,0,0,0.6)`
          : undefined,
      }}
      className="group/note absolute top-0 left-0 rounded-lg border bg-studio-surface/95 shadow-xl flex flex-col overflow-visible pointer-events-auto"
    >
      {/* Drag Header */}
      <div
        onPointerDown={handleDragHeader}
        style={{ backgroundColor: `${note.color}30` }}
        className="h-6 px-2 rounded-t-[7px] flex items-center justify-between gap-1 cursor-grab active:cursor-grabbing shrink-0 border-b border-white/10"
      >
        {/* Color Dropdown */}
        <div
          ref={colorRef}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative flex items-center"
        >
          <button
            onClick={() => setColorMenuOpen((prev) => !prev)}
            title="Change Note Color"
            className="flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-black/30 transition-colors"
          >
            <span
              style={{ backgroundColor: note.color }}
              className="w-2.5 h-2.5 rounded-full border border-white/40"
            />
            <ChevronDown className="w-2.5 h-2.5 text-white/75" />
          </button>

          {colorMenuOpen && (
            <div className="absolute top-full left-0 mt-1 p-1.5 rounded-lg bg-studio-panel border border-studio-border shadow-2xl grid grid-cols-3 gap-1.5 z-50 w-24">
              {NOTE_COLORS.map((c) => (
                <button
                  key={c.hex}
                  onClick={() => {
                    updateBoardNote(note.id, { color: c.hex });
                    setColorMenuOpen(false);
                  }}
                  title={c.label}
                  style={{ backgroundColor: c.hex }}
                  className={`w-5 h-5 rounded-full border transition-transform ${
                    note.color.toLowerCase() === c.hex.toLowerCase()
                      ? 'border-white scale-110 ring-1 ring-studio-accent'
                      : 'border-black/40 hover:scale-105'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`flex items-center gap-0.5 transition-opacity ${
            isSelected ? 'opacity-100' : 'opacity-0 group-hover/note:opacity-100'
          }`}
        >
          <button
            onClick={() =>
              updateBoardNote(note.id, {
                fontSize: Math.max(10, (note.fontSize || 13) - 1),
              })
            }
            title="Decrease Font Size"
            className="p-0.5 rounded hover:bg-black/30 text-studio-muted hover:text-white"
          >
            <Minus className="w-2.5 h-2.5" />
          </button>
          <button
            onClick={() =>
              updateBoardNote(note.id, {
                fontSize: Math.min(28, (note.fontSize || 13) + 1),
              })
            }
            title="Increase Font Size"
            className="p-0.5 rounded hover:bg-black/30 text-studio-muted hover:text-white"
          >
            <Plus className="w-2.5 h-2.5" />
          </button>
          <button
            onClick={() => deleteBoardNote(note.id)}
            title="Delete Note (Del)"
            className="p-0.5 rounded hover:bg-red-500/30 text-studio-muted hover:text-red-300 ml-0.5"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Crisp Editable Note Text */}
      <textarea
        autoFocus={autoFocus}
        value={note.text}
        onChange={(e) => updateBoardNote(note.id, { text: e.target.value })}
        onFocus={() => selectNote(note.id)}
        placeholder="Type note..."
        style={{ fontSize: `${note.fontSize || 13}px` }}
        className="flex-1 w-full resize-none bg-transparent px-2.5 py-2 text-studio-text placeholder:text-studio-dim outline-none leading-snug select-text rounded-b-lg"
      />

      {/* Invisible Bottom-Right Resize Handle */}
      <div
        onPointerDown={handleResize}
        className="absolute bottom-0 right-0 w-3.5 h-3.5 cursor-nwse-resize"
      />
    </div>
  );
};

export const BoardNoteCard = React.memo(BoardNoteCardComponent);
