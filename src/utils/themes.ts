import type { ThemePreset } from '@/store/uiStore';

export interface FullThemeDefinition {
  label: string;
  bg: string;
  surface: string;
  panel: string;
  elevated: string;
  border: string;
  hover: string;
  accent: string;
  accentHover: string;
  blue: string;
  text: string;
  muted: string;
  dim: string;
  gridColor: string;
}

export const APP_THEMES: Record<ThemePreset, FullThemeDefinition> = {
  studio: {
    label: 'Dark Studio',
    bg: '#16171a',
    surface: '#1e2024',
    panel: '#24272c',
    elevated: '#2c3037',
    border: '#353a43',
    hover: '#3a404a',
    accent: '#f59e0b',
    accentHover: '#fbbf24',
    blue: '#3b82f6',
    text: '#e6e8ec',
    muted: '#9ca3af',
    dim: '#6b7280',
    gridColor: '#2d323b',
  },
  obsidian: {
    label: 'Obsidian',
    bg: '#0c0c0e',
    surface: '#131317',
    panel: '#19191f',
    elevated: '#22222a',
    border: '#2c2c36',
    hover: '#343442',
    accent: '#f59e0b',
    accentHover: '#fbbf24',
    blue: '#60a5fa',
    text: '#f1f2f6',
    muted: '#9497a6',
    dim: '#626575',
    gridColor: '#22222a',
  },
  slate: {
    label: 'Cool Slate',
    bg: '#1c212b',
    surface: '#232936',
    panel: '#2a3140',
    elevated: '#333c4e',
    border: '#3f4a5f',
    hover: '#48546b',
    accent: '#3b82f6',
    accentHover: '#60a5fa',
    blue: '#38bdf8',
    text: '#edf1f7',
    muted: '#a3b1c6',
    dim: '#738299',
    gridColor: '#364054',
  },
  midnight: {
    label: 'Midnight Ink',
    bg: '#0d1321',
    surface: '#131c31',
    panel: '#19243d',
    elevated: '#213050',
    border: '#2c3f66',
    hover: '#354b78',
    accent: '#38bdf8',
    accentHover: '#7dd3fc',
    blue: '#818cf8',
    text: '#eaf2ff',
    muted: '#93a8c9',
    dim: '#647aa0',
    gridColor: '#213152',
  },
};

function hexToRgbTriplet(hex: string): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `${r} ${g} ${b}`;
}

export function applyThemeToDocument(
  preset: ThemePreset,
  customCanvasBg?: string,
  customAccent?: string
): void {
  const theme = APP_THEMES[preset] ?? APP_THEMES.studio;
  const root = document.documentElement.style;

  root.setProperty('--studio-bg', hexToRgbTriplet(customCanvasBg || theme.bg));
  root.setProperty('--studio-surface', hexToRgbTriplet(theme.surface));
  root.setProperty('--studio-panel', hexToRgbTriplet(theme.panel));
  root.setProperty('--studio-elevated', hexToRgbTriplet(theme.elevated));
  root.setProperty('--studio-border', hexToRgbTriplet(theme.border));
  root.setProperty('--studio-hover', hexToRgbTriplet(theme.hover));
  root.setProperty('--studio-accent', hexToRgbTriplet(customAccent || theme.accent));
  root.setProperty('--studio-accent-hover', hexToRgbTriplet(customAccent || theme.accentHover));
  root.setProperty('--studio-blue', hexToRgbTriplet(theme.blue));
  root.setProperty('--studio-text', hexToRgbTriplet(theme.text));
  root.setProperty('--studio-muted', hexToRgbTriplet(theme.muted));
  root.setProperty('--studio-dim', hexToRgbTriplet(theme.dim));
}
