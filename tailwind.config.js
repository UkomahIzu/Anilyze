/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        studio: {
          bg: 'rgb(var(--studio-bg) / <alpha-value>)',
          surface: 'rgb(var(--studio-surface) / <alpha-value>)',
          panel: 'rgb(var(--studio-panel) / <alpha-value>)',
          elevated: 'rgb(var(--studio-elevated) / <alpha-value>)',
          border: 'rgb(var(--studio-border) / <alpha-value>)',
          hover: 'rgb(var(--studio-hover) / <alpha-value>)',
          accent: 'rgb(var(--studio-accent) / <alpha-value>)',
          accentHover: 'rgb(var(--studio-accent-hover) / <alpha-value>)',
          blue: 'rgb(var(--studio-blue) / <alpha-value>)',
          text: 'rgb(var(--studio-text) / <alpha-value>)',
          muted: 'rgb(var(--studio-muted) / <alpha-value>)',
          dim: 'rgb(var(--studio-dim) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Outfit', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Code', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
