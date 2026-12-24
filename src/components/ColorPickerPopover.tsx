import React, { useEffect, useRef, useState } from 'react';
import { Palette } from 'lucide-react';

interface ColorPickerPopoverProps {
  color: string;
  onChange: (hex: string) => void;
  placement?: 'top' | 'bottom';
  align?: 'left' | 'right';
}

const STUDIO_SWATCHES = [
  '#f59e0b', // Gold
  '#ef4444', // Red
  '#fb7185', // Coral
  '#f97316', // Orange
  '#84cc16', // Lime
  '#22c55e', // Emerald
  '#06b6d4', // Cyan
  '#3b82f6', // Blue
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#ffffff', // White
  '#18181b', // Ink Black
];

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h, s, v };
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;

  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (n: number) =>
    Math.round(clamp(n + m, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export const ColorPickerPopover: React.FC<ColorPickerPopoverProps> = ({
  color,
  onChange,
  placement = 'top',
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState(() => hexToHsv(color));
  const [hexInput, setHexInput] = useState(color.toUpperCase());

  const rootRef = useRef<HTMLDivElement | null>(null);
  const svBoxRef = useRef<HTMLDivElement | null>(null);
  const hueBarRef = useRef<HTMLDivElement | null>(null);

  // Sync external color changes
  useEffect(() => {
    setHsv(hexToHsv(color));
    setHexInput(color.toUpperCase());
  }, [color]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const applyHsv = (next: { h: number; s: number; v: number }) => {
    setHsv(next);
    const hex = hsvToHex(next.h, next.s, next.v);
    setHexInput(hex.toUpperCase());
    onChange(hex);
  };

  const handleSvPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const box = svBoxRef.current;
    if (!box) return;

    const update = (clientX: number, clientY: number) => {
      const rect = box.getBoundingClientRect();
      const s = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const v = clamp(1 - (clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      applyHsv({ h: hsv.h, s, v });
    };

    update(e.clientX, e.clientY);

    const onMove = (ev: PointerEvent) => update(ev.clientX, ev.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleHuePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const bar = hueBarRef.current;
    if (!bar) return;

    const update = (clientX: number) => {
      const rect = bar.getBoundingClientRect();
      const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const h = Math.round(ratio * 359);
      applyHsv({ h, s: hsv.s, v: hsv.v });
    };

    update(e.clientX);

    const onMove = (ev: PointerEvent) => update(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleHexChange = (val: string) => {
    setHexInput(val);
    if (/^#[0-9a-fA-F]{6}$/.test(val)) {
      const parsed = hexToHsv(val);
      setHsv(parsed);
      onChange(val.toLowerCase());
    }
  };

  const pureHueHex = hsvToHex(hsv.h, 1, 1);

  return (
    <div ref={rootRef} className="relative flex items-center">
      {/* Trigger Button */}
      <button
        onClick={() => setOpen((prev) => !prev)}
        title="Custom Color Picker"
        className={`flex items-center gap-1 px-1.5 py-1 rounded border transition-colors ${
          open
            ? 'bg-studio-elevated border-studio-accent text-studio-text'
            : 'bg-studio-panel border-studio-border hover:border-studio-muted text-studio-muted hover:text-studio-text'
        }`}
      >
        <span
          style={{ backgroundColor: color }}
          className="w-3.5 h-3.5 rounded-full border border-white/30 shadow-inner"
        />
        <Palette className="w-3 h-3" />
      </button>

      {/* Custom Dark-Studio Popover */}
      {open && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute w-60 rounded-xl bg-studio-surface/95 backdrop-blur-md border border-studio-border shadow-2xl p-3 space-y-3 z-50 ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${
            placement === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2.5'
          }`}
        >
          {/* 2D Saturation / Brightness Field */}
          <div
            ref={svBoxRef}
            onPointerDown={handleSvPointerDown}
            style={{ backgroundColor: pureHueHex }}
            className="relative w-full h-32 rounded-lg overflow-hidden cursor-crosshair border border-white/10 select-none"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-white to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent" />
            {/* Crosshair Thumb */}
            <div
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                backgroundColor: color,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.7)] pointer-events-none"
            />
          </div>

          {/* Hue Rainbow Slider */}
          <div
            ref={hueBarRef}
            onPointerDown={handleHuePointerDown}
            style={{
              background:
                'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
            }}
            className="relative w-full h-3 rounded-full cursor-pointer border border-white/10 select-none"
          >
            <div
              style={{
                left: `${(hsv.h / 359) * 100}%`,
                backgroundColor: pureHueHex,
              }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.75)] pointer-events-none"
            />
          </div>

          {/* Preview Chip + Hex Input */}
          <div className="flex items-center gap-2">
            <div
              style={{ backgroundColor: color }}
              className="w-7 h-7 rounded-md border border-white/20 shrink-0 shadow-inner"
            />
            <div className="flex-1 flex items-center bg-studio-bg border border-studio-border focus-within:border-studio-accent rounded-md px-2 py-1">
              <span className="text-[10px] font-mono text-studio-dim mr-1.5">
                HEX
              </span>
              <input
                type="text"
                value={hexInput}
                onChange={(e) => handleHexChange(e.target.value)}
                maxLength={7}
                className="w-full bg-transparent text-xs font-mono text-studio-text outline-none uppercase"
              />
            </div>
          </div>

          {/* Curated Studio Swatches */}
          <div className="pt-1 border-t border-studio-border">
            <div className="grid grid-cols-6 gap-1.5">
              {STUDIO_SWATCHES.map((swatch) => {
                const active = color.toLowerCase() === swatch.toLowerCase();
                return (
                  <button
                    key={swatch}
                    onClick={() => onChange(swatch)}
                    title={swatch}
                    style={{ backgroundColor: swatch }}
                    className={`w-full aspect-square rounded-md border transition-transform ${
                      active
                        ? 'border-white scale-110 ring-1 ring-studio-accent'
                        : 'border-white/15 hover:scale-105'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
