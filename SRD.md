# Anilyze — Software Requirements & Architecture Document (SRD)

**App Name:** Anilyze  
**Target Platform:** Windows 10/11 (x64)  
**Development IDE:** Visual Studio Code / Antigravity IDE (`npm run dev` with Vite HMR — no compiling/packaging during development)

---

## 1. Tech Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Desktop Shell** | **Electron** | Standalone Windows `.exe`, native `setAlwaysOnTop`, `setOpacity`, `setIgnoreMouseEvents` (click-through), `globalShortcut`, local filesystem access. |
| **UI & Build** | **React 18+ / TypeScript / Vite** | Instant Hot Module Replacement (HMR) during dev; rich ecosystem for timelines, custom panels, and `<canvas>`/`<svg>` overlays. |
| **State Management** | **Zustand** | Lightweight, selector-based stores for high-frequency playback/canvas updates without re-rendering the entire tree. |
| **Styling** | **Tailwind CSS** (or CSS Modules) | Rapid dark-studio UI styling matching Blender / PureRef aesthetics. |
| **Media Engine** | **Hybrid HTML5 `<video>` + `ffmpeg-static` / `ffprobe-static`** | Native hardware-accelerated playback for MP4/WebM; FFprobe for exact FPS/duration/dimensions; FFmpeg for thumbnails, incompatible format transcoding (MOV/MKV/GIF), and optional reverse proxy caching. |
| **Drawing** | **HTML5 2D `<canvas>` + SVG overlay (Pointer Events)** | Low-latency freehand Grease Pencil with `PointerEvent.pressure` (tablet + mouse); crisp vector SVG handles for editable Arc Pen Bézier curves. |
| **Packaging** | **`electron-builder`** | Produces standalone Windows NSIS installer / portable `.exe` when ready for distribution. |

---

## 2. System Architecture

```mermaid
flowchart TB
    subgraph Main["Electron Main Process (Node.js)"]
        WinMgr["Window Manager\n(Overlay, Always-on-Top, Opacity, Click-Through)"]
        Shortcuts["Global Shortcut Manager\n(Ctrl+Shift+O, Ctrl+Shift+T)"]
        MediaProto["Custom Protocol: anilyze-media://\n(HTTP 206 Byte-Range Streaming)"]
        FFmpeg["FFmpeg / FFprobe Service\n(Probe, Thumbnails, Transcode, Reverse Proxy)"]
        FS["File I/O Service\n(.animstudy, library.json, Dialogs)"]
    end

    subgraph Preload["Preload Bridge (contextIsolation: true)"]
        API["window.anilyzeAPI\n(Typed IPC Invoke & Event Listeners)"]
    end

    subgraph Renderer["React + TypeScript Renderer (Vite HMR)"]
        Store["Zustand Stores\n(libraryStore, projectStore, uiStore)"]
        Sidebar["Library Sidebar\n(Virtual Folders, Search, Thumbnails)"]
        Board["BoardView (Infinite Pan/Zoom Canvas)\n+ VideoCard Components"]
        Study["StudyView (Full-Viewport)\nSynced Viewport + Video + Grid + DrawCanvas + Timeline"]
    end

    Main <-->|"Typed IPC"| Preload
    Preload <--> Renderer
    MediaProto -.->|"Byte-range video stream"| Board
    MediaProto -.->|"Byte-range video stream"| Study
```

### Security & Media Loading Rules
* Keep `contextIsolation: true` and `nodeIntegration: false` and `webSecurity: true`.
* Register a custom privileged Electron scheme **`anilyze-media://`** before `app.whenReady()` and handle it with `protocol.handle('anilyze-media', ...)` returning `206 Partial Content` responses for `Range` headers.
  * This allows `<video>` elements to load arbitrary local Windows video paths and scrub smoothly **without** disabling `webSecurity` or using unsafe `file://` URLs.
  * Properly URL-encode/decode Windows paths (including spaces, drive letters, and Unicode characters).

---

## 3. Data Models (TypeScript Schemas)

### 3.1 Library Database (`library.json`)
Stored persistently in `app.getPath('userData')/library.json`. Auto-generated thumbnails are cached in `app.getPath('userData')/thumbnails/<videoId>.jpg`.

```ts
export interface LibraryFolder {
  id: string;
  name: string;
  parentId: string | null; // null = root folder
  createdAt: number;
}

export interface LibraryVideoItem {
  id: string;
  title: string;
  filePath: string;            // Original Windows absolute path (non-destructive link)
  folderId: string | null;
  thumbnailPath: string | null;
  durationSec: number;
  detectedFps: number;
  width: number;
  height: number;
  format: string;              // e.g. 'mp4', 'mov', 'mkv', 'webm', 'gif'
  addedAt: number;
  proxyPath?: string | null;   // Optional transcoded H.264 MP4 for non-native formats
}

export interface BoardReference {
  id: string;
  title: string;
  filePath: string;            // Path to .animstudy file on disk
  folderId: string | null;
  lastOpenedAt: number;
}

export interface LibraryStore {
  version: 1;
  folders: LibraryFolder[];
  videos: LibraryVideoItem[];
  boards: BoardReference[];
}
```

### 3.2 Saveable Study Project (`.animstudy`)
Standalone JSON file saved anywhere on the user's PC via Save/Open dialogs.

```ts
export type KeyframeMarkerType = 'key' | 'extreme' | 'breakdown' | 'hold';

export interface KeyframeMarker {
  id: string;
  frame: number;
  type: KeyframeMarkerType;
  note?: string;
}

export interface StrokePoint {
  x: number;        // Normalized to video natural space (0..1)
  y: number;        // Normalized to video natural space (0..1)
  pressure: number; // 0..1 (defaults to 0.5 for mouse input)
}

export interface GreaseStroke {
  id: string;
  frame: number | null; // null = persistent across all frames
  color: string;
  size: number;         // Base width in normalized video pixels
  isEraser?: boolean;
  points: StrokePoint[];
}

export interface ArcPoint {
  x: number;       // Normalized (0..1)
  y: number;       // Normalized (0..1)
  handleIn?: { x: number; y: number };
  handleOut?: { x: number; y: number };
}

export interface ArcCurve {
  id: string;
  frame: number | null; // null = persistent across all frames
  color: string;
  strokeWidth: number;
  closed?: boolean;
  points: ArcPoint[];
}

export interface StudyClipData {
  fpsOverride: number | null; // null = use detectedFps
  loopInFrame: number | null;
  loopOutFrame: number | null;
  playbackSpeed: number;      // e.g. 0.25, 0.5, 1, 1.5, 2
  markers: KeyframeMarker[];
  markersVisible: boolean;
  strokes: GreaseStroke[];
  arcs: ArcCurve[];
  onionSkin: {
    enabled: boolean;
    prevFrames: number;
    nextFrames: number;
    opacity: number;          // 0..1
  };
}

export interface BoardItem {
  id: string;
  videoId?: string;           // Optional reference back to LibraryVideoItem.id
  title: string;
  filePath: string;
  detectedFps: number;
  durationSec: number;
  width: number;
  height: number;
  // Board transform (world coordinates on infinite canvas)
  x: number;
  y: number;
  displayWidth: number;
  displayHeight: number;
  zIndex: number;
  // Quick on-card playback defaults
  loop: boolean;
  muted: boolean;
  speed: number;
  isReversed: boolean;
  // Full Study Mode data attached to this clip
  study: StudyClipData;
}

export interface ViewportTransform {
  x: number;
  y: number;
  zoom: number;
}

export interface AnimStudyProject {
  version: 1;
  name: string;
  updatedAt: number;
  boardCamera: ViewportTransform;
  items: BoardItem[];
}
```

---

## 4. IPC Contract (`window.anilyzeAPI`)

All communication between Renderer and Main goes through typed `ipcRenderer.invoke` / `ipcRenderer.on` methods exposed via `contextBridge.exposeInMainWorld('anilyzeAPI', ...)`.

| Namespace | Method | Direction | Purpose |
| :--- | :--- | :--- | :--- |
| **Window / Overlay** | `setOverlayMode(enabled: boolean)` | R → M | Switches frameless, compact, `setAlwaysOnTop(true, 'screen-saver')` |
| | `setOpacity(opacity: number)` | R → M | Calls `win.setOpacity(clamp(opacity, 0.2, 1))` |
| | `setClickThrough(enabled: boolean)` | R → M | Calls `win.setIgnoreMouseEvents(enabled, { forward: true })` |
| | `toggleFullscreen()` | R → M | Toggles native OS fullscreen (`F11`) |
| | `onOverlayToggle(cb)` | M → R | Fired when global shortcut `Ctrl+Shift+O` triggers |
| | `onClickThroughToggle(cb)` | M → R | Fired when global shortcut `Ctrl+Shift+T` triggers |
| **Media / FFmpeg** | `probeVideo(filePath: string)` | R → M | Runs `ffprobe` → `{ durationSec, detectedFps, width, height, format, codec }` |
| | `generateThumbnail(videoId, filePath)` | R → M | Extracts a clean JPEG frame via FFmpeg to `userData/thumbnails/` |
| | `ensurePlayableProxy(videoId, filePath)` | R → M | Transcodes non-native formats (e.g., MKV/MOV/GIF) to MP4 proxy if Chromium can't decode |
| | `buildReverseProxy(videoId, filePath)` | R → M | Generates an optional FFmpeg-reversed intra-frame MP4 proxy in cache dir for silky reverse playback |
| | `getMediaUrl(filePath: string)` | R → M (or sync helper) | Returns `anilyze-media://local?path=...` |
| | `checkFileExists(filePath: string)` | R → M | Returns boolean (used for missing-file badge) |
| **Library & Projects** | `loadLibrary()` / `saveLibrary(data)` | R → M | Reads/writes `userData/library.json` |
| | `openVideoDialog()` | R → M | Multi-select OS dialog for video files |
| | `relocateFileDialog()` | R → M | Single-file dialog to relink a moved video |
| | `openProjectDialog()` | R → M | Loads a `.animstudy` JSON file and returns `{ filePath, project }` |
| | `saveProject(filePath, project)` | R → M | Writes `.animstudy` JSON atomically (temp file → rename) |
| | `saveProjectAsDialog(defaultName, project)` | R → M | Opens Save dialog filtered to `.animstudy` |
| **App Utility** | `getPathForFile(file: File)` | Preload sync | Uses Electron's `webUtils.getPathForFile(file)` for OS drag-and-drop |

---

## 5. Key Engineering Details & Pitfalls

1. **Electron Drag-and-Drop File Paths:**
   * Modern Electron removes `file.path` on DOM `File` objects. Expose `webUtils.getPathForFile(file)` in `preload.ts` so Windows Explorer drag-and-drop reliably yields the real filesystem path.
2. **Frame-Accurate Stepping Math:**
   * Effective FPS: `fps = clip.study.fpsOverride ?? clip.detectedFps || 24`.
   * Current frame: `Math.round(video.currentTime * fps)`.
   * Target time for frame `n`: `Math.max(0, Math.min(duration, (n + 0.001) / fps))` — adding a tiny `+0.001` nudge prevents floating-point rounding from landing on frame `n - 1` during backward seeks.
   * For H.264/HEVC long-GOP files, stepping backward may stall slightly; debounce/coalesce rapid `seek` requests while `video.seeking === true` and optionally offer an FFmpeg **All-Intra proxy** (`-g 1`) for butter-smooth scrubbing.
3. **Reverse Playback Strategy:**
   * Chromium's HTML5 `<video>` rejects negative `playbackRate`.
   * **Tier 1 (Instant, default):** Pause `<video>` and drive `requestAnimationFrame` accumulator stepping backward by `deltaTime * speed`, seeking frame-by-frame.
   * **Tier 2 (Smooth cache, optional):** Trigger FFmpeg `-vf reverse -af areverse -an` (prefer `-g 1` / fast preset) to produce a cached reversed `.mp4` inside `userData/reverse-cache/`; once ready, play it forward seamlessly at any positive `playbackRate`.
4. **Synced Viewport Transform Layer (Study Mode):**
   * Render `<video>`, Grid/Rule-of-Thirds SVG, Grease Pencil `<canvas>`, and Arc Pen `<svg>` inside **one** sized inner stage matching the video's aspect ratio (`width x height`), transformed by a single CSS rule:
     ```css
     transform: translate(x, y) scale(zoom) scaleX(flipH ? -1 : 1) scaleY(flipV ? -1 : 1);
     ```
   * Store all stroke & arc points **normalized to `[0..1]`** relative to the video's natural frame dimensions. Convert pointer events via `getBoundingClientRect()` (accounting for `flipH`/`flipV` inversion so drawing while flipped paints right under the cursor!).
   * This guarantees drawings **never drift** when resizing the window, zooming, panning, or flipping.
5. **Drawing Tablet Pressure Support:**
   * Use Pointer Events (`onPointerDown`, `onPointerMove`, `onPointerUp`) with `e.currentTarget.setPointerCapture(e.pointerId)` and CSS `touch-action: none`.
   * For `e.pointerType === 'mouse'`, default `pressure` to `0.5` (or uniform brush width). For `e.pointerType === 'pen'`, use `e.pressure` (with smooth width interpolation via quadratic curves or variable-width ribbons).
6. **Overlay & Click-Through Safety:**
   * Register `Ctrl+Shift+O` and `Ctrl+Shift+T` with `globalShortcut.register()` inside Main.
   * Always unregister all shortcuts cleanly on `will-quit`.
   * When exiting Overlay Mode, automatically disable Click-Through so the user can never get locked out of clicking the app.
   * Guard against `globalShortcut` registration failure (warn in UI if another app already owns the hotkey).
7. **Board Performance with Multiple Videos:**
   * Use `preload="metadata"` for idle cards if many clips exist; optionally pause offscreen cards outside the current viewport bounds.
   * Only show active hover controls and keep the infinite canvas pan/zoom GPU-accelerated via CSS `transform: translate3d(...) scale(...)`.
8. **FFmpeg Packaging Note:**
   * In dev mode, `ffmpeg-static` and `ffprobe-static` point straight to `node_modules`.
   * In packaged builds (`electron-builder`), mark both packages in `asarUnpack` and resolve paths via `.replace('app.asar', 'app.asar.unpacked')`.

---

## 6. Recommended Folder Structure

```text
anilyze/
├── PRD.md
├── SRD.md
├── PROMPT.md
├── package.json
├── vite.config.ts
├── tsconfig.json
├── electron/
│   ├── main.ts                # App lifecycle, BrowserWindow, custom protocol, Overlay & hotkeys
│   ├── preload.ts             # contextBridge typed API + webUtils.getPathForFile
│   ├── ipc.ts                 # IPC handler registration
│   ├── mediaService.ts        # FFprobe metadata, FFmpeg thumbnails, transcode & reverse proxy
│   └── fileService.ts         # library.json & .animstudy atomic read/write + OS dialogs
├── src/
│   ├── types/
│   │   ├── models.ts          # All TypeScript interfaces from SRD Section 3
│   │   └── electron.d.ts      # Global window.anilyzeAPI declaration
│   ├── store/
│   │   ├── libraryStore.ts    # Virtual folders, video items, board refs, search filter
│   │   ├── projectStore.ts    # Board items, camera, active study clip, markers, drawings, dirty flag
│   │   └── uiStore.ts         # Mode (board/study), sidebar open, overlay, opacity, click-through, active tool
│   ├── utils/
│   │   ├── frameMath.ts       # FPS/frame conversions, A-B loop wrapping, safe seek nudges
│   │   └── coords.ts          # Screen ↔ normalized video coords (handles zoom/pan/flipH/flipV)
│   ├── components/
│   │   ├── TopBar.tsx         # App title, mode badge, Save/Open, Overlay/Opacity/Click-through controls
│   │   ├── LibrarySidebar.tsx # Collapsible virtual folder tree, search, thumbnails, drag-to-board
│   │   ├── VideoCard.tsx      # Infinite-board draggable/resizable card + quick playback controls
│   │   ├── StudyViewport.tsx  # Synced Video + Grid + GreaseCanvas + ArcOverlay (Zoom/Pan/Flip/Grayscale)
│   │   ├── GreaseCanvas.tsx   # Pointer Events freehand canvas + Onion Skin rendering
│   │   ├── ArcOverlay.tsx     # SVG interactive Bézier motion-arc pen tool
│   │   ├── Timeline.tsx       # Blender-style ruler, playhead, A-B loop, color-coded keyframe markers
│   │   └── StudyToolbar.tsx   # Tool switcher, colors, brush size, onion skin, filters, transforms
│   ├── views/
│   │   ├── BoardView.tsx      # PureRef-style infinite reference board
│   │   └── StudyView.tsx      # Full-viewport Study Mode workspace
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
└── electron-builder.json5     # Windows build config (asarUnpack ffmpeg/ffprobe)
```
