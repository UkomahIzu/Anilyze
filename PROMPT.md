# Anilyze — Antigravity IDE Build Prompts

Open the folder `C:\Users\user\Documents\Programming\Programming\Projects\Anilyze` as your active workspace in **Antigravity IDE**, then paste the **Phase 1 Prompt** below to scaffold and build the foundation. Once each phase works, paste the next phase prompt.

---

## Prompt 1 — Scaffold Project & Build Phase 1

```text
Read PRD.md and SRD.md in this workspace carefully before writing any code.

Your task is to scaffold and build **Phase 1** of **Anilyze** (Windows Electron + React + TypeScript + Vite desktop app) right inside this folder, keeping the existing PRD.md, SRD.md, and PROMPT.md intact.

### Tech Stack to Set Up
- Electron + React + TypeScript + Vite (with HMR dev mode via `npm run dev` using `vite-plugin-electron` or `electron-vite` so saving a React file updates the running app immediately without packaging).
- Tailwind CSS for a clean dark-studio UI (Blender / PureRef aesthetic).
- Zustand for state management.
- Lucide React (`lucide-react`) for crisp icons.
- `ffmpeg-static` and `ffprobe-static` (plus a safe fallback if binary probing fails during dev).

### Phase 1 Features to Build Completely
1. **Electron Main + Secure Preload (`electron/`):**
   - `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`.
   - Register custom privileged scheme **`anilyze-media://`** handling HTTP `Range` (`206 Partial Content`) byte-streaming so local Windows videos load and scrub smoothly.
   - Expose `webUtils.getPathForFile(file)` in `preload.ts` for reliable Windows Explorer drag-and-drop paths.
   - Implement `window.anilyzeAPI` IPC for window/overlay controls, FFprobe metadata, FFmpeg thumbnail generation, file dialogs, and `library.json` persistence in `app.getPath('userData')`.
2. **Always-on-Top Overlay Mode + Global Hotkeys:**
   - Toggle button in TopBar + global Windows shortcut `Ctrl+Shift+O` to switch between normal workspace and compact frameless Always-on-Top overlay mode.
   - Opacity slider (`20%`–`100%`).
   - Click-Through mode toggle + global Windows shortcut `Ctrl+Shift+T` (auto-disable click-through whenever exiting overlay mode so the user can never be locked out).
3. **Collapsible In-App Library Sidebar:**
   - Toggleable open/closed (auto-hidden in Overlay Mode).
   - Virtual nested folders (create, rename, delete, select folder, organize videos inside folders).
   - Import videos via button or drag-and-drop (`MP4`, `WebM`, `MOV`, `MKV`, `GIF`), storing non-destructive file path links in `library.json` with auto-generated thumbnails, duration, and detected FPS.
   - Search filter, missing-file indicator with "Relocate File..." button, drag-to-board support, and double-click to enter Study Mode placeholder (ready for Phase 2).
4. **PureRef-Style Infinite Reference Board (`BoardView` + `VideoCard`):**
   - Smooth infinite pan (Middle-click drag or `Space` + Left-click drag) and zoom (scroll wheel centered on cursor) + Reset/Fit View button.
   - Drag-and-drop videos from **Windows Explorer** OR from the **Library Sidebar** directly onto the board.
   - Select, drag to reposition, aspect-ratio resize, bring-to-front, and delete video cards.
   - On-card hover controls: Play/Pause, Reverse toggle (RAF frame-stepping fallback), Speed selector (`0.25x`, `0.5x`, `1x`, `1.5x`, `2x`), Loop toggle, Mute toggle, and a **Study** button (plus double-click card) that opens a clean placeholder view saying "Study Mode — coming in Phase 2" with an `Esc` / Back button.

### Verification
- Run TypeScript typecheck (`npx tsc --noEmit`) and verify Vite + Electron build cleanly.
- Start or test launching the app via `npm run dev` (or verify no startup errors) and summarize how to run and test Phase 1.
- Do NOT implement Phase 2–4 drawing tools, full timeline, or `.animstudy` save/load yet—keep the architecture cleanly prepared with all TypeScript types in `src/types/models.ts`.
```

---

## Prompt 2 — Build Phase 2 (Study Mode & Blender-Style Keyframe Timeline)

```text
Phase 1 is working. Now re-read PRD.md (Sections 3.2 & 4) and SRD.md (Sections 3.2, 4, 5.2, 5.3), and implement **Phase 2: Full-Viewport Study Mode & Blender-Style Timeline**.

Build:
1. Seamless transition between `BoardView` and `StudyView` when clicking a card's **Study** button, double-clicking a card, or double-clicking a video in the Library Sidebar. Press `Esc` or click **Back to Board** to return with all clip state preserved. Add `F11` fullscreen toggle.
2. Accurate hybrid video controller (`src/utils/frameMath.ts`):
   - Play/Pause (`Space`), frame stepping ±1 (`Left`/`Right` or `,`/`.`) and ±5 (`Shift+Left`/`Shift+Right`).
   - Variable speed (`0.25x`, `0.5x`, `1x`, `1.5x`, `2x`) and reverse playback (RAF frame-stepping + an optional button to generate a cached FFmpeg reversed proxy for silky-smooth playback).
   - Frame counter (`Frame X / Y`), detected FPS readout, and manual FPS override (`12`, `24`, `30`, `60`).
3. Blender-style `Timeline.tsx`:
   - Frame ruler with ticks, draggable playhead needle, and A–B loop markers (`I` for In, `O` for Out, plus clear toggle).
   - **Color-coded Keyframe Training Markers** rendered as Dope Sheet–style diamond pins:
     - `key` (Gold/Yellow) — hotkey `1`
     - `extreme` (Red/Orange) — hotkey `2`
     - `breakdown` (Cyan/Blue) — hotkey `3`
     - `hold` (Green/Gray) — hotkey `4`
   - Clicking a marker selects it (change type, add/edit optional note, delete). `Up` / `Down` jumps between marked frames. Include a Show/Hide Markers toggle so the user can self-test spotting keyframes.

Verify with `npx tsc --noEmit` and a clean dev build.
```

---

## Prompt 3 — Build Phase 3 (Visual Aids, Grease Pencil, Arc Pen & Onion Skinning)

```text
Phase 2 is working. Now re-read PRD.md (Section 3.3) and SRD.md (Sections 5.4 & 5.5), and implement **Phase 3: Visual Study Aids & Drawing Suite** inside `StudyView`.

Build:
1. **Synced Viewport Transform Layer (`StudyViewport.tsx` + `src/utils/coords.ts`):**
   - Put `<video>`, Rule-of-Thirds/Grid overlay, `GreaseCanvas`, and `ArcOverlay` inside ONE shared aspect-locked transform container (`translate`, `scale`, `scaleX`, `scaleY`).
   - Support Zoom (scroll wheel), Pan (Middle-drag / `Space`-drag), Reset View, Flip Horizontal, Flip Vertical, toggleable Rule-of-Thirds/Grid, and toggleable Grayscale / High-Contrast Silhouette filter.
   - Store all coordinates normalized (`0..1`) to the video's natural frame size and accurately invert flipped coordinates when converting pointer events so strokes always land directly under the cursor.
2. **Grease Pencil (`GreaseCanvas.tsx`):**
   - Pointer Events (`onPointerDown/Move/Up`, `setPointerCapture`, `touch-action: none`) supporting both mouse and drawing tablets (Wacom/Huion/XP-Pen) with optional pen-pressure–sensitive width (`e.pressure`).
   - Brush, Eraser, color swatches/picker, brush size slider, Clear Frame, Undo/Redo (`Ctrl+Z` / `Ctrl+Y`).
3. **Dedicated Arc / Curve Pen Tool (`ArcOverlay.tsx`):**
   - Click to place control points forming smooth Bézier motion arcs over the video.
   - Drag control points/handles to edit existing arcs, change color/thickness, and delete selected arcs.
4. **Frame-Locked vs. Persistent Toggle:**
   - Allow strokes and arcs to be locked to the current frame (`frame: currentFrame`) OR persistent across all frames (`frame: null`).
5. **Onion Skinning (Ghosting):**
   - Toggleable on/off; displays previous frames' drawings tinted red and next frames' drawings tinted cyan/blue with configurable frame range and opacity.

Verify with `npx tsc --noEmit` and test that zooming, panning, and flipping keep drawings perfectly locked to the video.
```

---

## Prompt 4 — Build Phase 4 (Saveable `.animstudy` Projects & Windows Packaging)

```text
Phase 3 is working. Now re-read PRD.md (Section 3.6) and SRD.md (Sections 3.2, 4, 5.8), and implement **Phase 4: Saveable `.animstudy` Projects & Packaging Setup**.

Build:
1. Full Save (`Ctrl+S`), Save As (`Ctrl+Shift+S`), and Open (`Ctrl+O`) for `.animstudy` JSON project files via atomic temp-write-then-rename in `electron/fileService.ts`.
2. Persist the entire infinite board (camera, all items, positions, sizes, playback settings) AND every item's Study Mode data (A–B loop, FPS override, color-coded keyframe markers, Grease Pencil strokes with pressure, Arc Pen curves, onion skin settings).
3. Register saved/opened `.animstudy` boards inside the Library Sidebar's boards section so the user can organize and double-click boards alongside videos.
4. Dirty-state indicator (`*` in title bar) and unsaved-changes confirmation dialog before closing or opening another project.
5. Missing-file detection on board load with a "Relocate Video" button directly on affected cards.
6. Configure `electron-builder.json5` for Windows x64 (`asarUnpack` for `ffmpeg-static` and `ffprobe-static`) and add `"build:win"` script in `package.json`.

Reminder: Annotated PNG image export is intentionally out of scope for v1. Verify with `npx tsc --noEmit` and test saving/reopening a project with drawings and keyframe markers intact.
```
