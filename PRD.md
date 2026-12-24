# Anilyze — Product Requirements Document (PRD)

**App Name:** Anilyze  
**Platform:** Windows Desktop (Standalone `.exe`, offline-first)  
**Version:** v1.0 Specification  
**Target Users:** 2D/3D animators, animation students, and sakuga/reference enthusiasts studying timing, spacing, poses, arcs, and motion breakdowns.

---

## 1. Product Vision

**Anilyze** is a dedicated Windows animation study desktop app that combines the freeform visual gathering of **PureRef** with the precision breakdown workflow of **Blender's timeline / SyncSketch**, plus an **Always-on-Top Overlay Mode** so animators can keep live reference and annotations floating directly over Blender, Maya, Clip Studio Paint, Toon Boom, or Photoshop.

---

## 2. Core User Workflows

1. **Organize References:** Import animation videos into an in-app virtual Library organized with nested folders, thumbnails, and metadata (duration, FPS).
2. **Curate a Reference Board (Board Mode):** Drag multiple clips from Windows Explorer or the Library onto an infinite pan-and-zoom canvas. Arrange, resize, play, slow down, reverse, and compare clips side-by-side.
3. **Break Down a Clip (Study Mode):** Click or double-click any video on the board (or in the Library) to enter Full-Viewport Study Mode—unlocking a Blender-style timeline, color-coded keyframe training markers, frame-accurate scrubbing, Grease Pencil & Arc Pen drawing, onion skinning, and visual filters.
4. **Work Alongside Other Apps (Overlay Mode):** Toggle a compact, frameless Always-on-Top window with adjustable opacity and click-through mode using global Windows hotkeys.
5. **Save & Resume:** Save the entire reference board—including every clip's Study Mode drawings, markers, loops, and FPS settings—as a single `.animstudy` project file.

---

## 3. Functional Requirements

### 3.1 Level 1 — Infinite Reference Board (PureRef-Style Canvas)

* **Infinite Canvas Navigation:**
  * Smooth pan (Middle-click drag or `Space` + Left-click drag) and zoom (mouse scroll wheel, centered on cursor).
  * "Fit All" / "Reset View" action to recenter all clips on the board.
* **Multi-Source Video Import:**
  * Drag-and-drop video files directly from Windows Explorer onto the canvas.
  * Drag videos directly from the in-app Library Sidebar onto the canvas.
  * Supported formats: `MP4`, `WebM`, `MOV`, `MKV`, `GIF` (via Hybrid HTML5 + FFmpeg pipeline).
* **Video Card Manipulation:**
  * Select, move/drag freely anywhere on the canvas, resize (aspect-ratio locked by default), duplicate, and delete cards.
  * Z-order bring-to-front on selection.
  * Per-card missing-file indicator with a **"Relocate Video"** action if the source file moves on disk.
* **Lightweight On-Card Playback Controls (visible on hover/selection):**
  * Play / Pause
  * Reverse playback toggle
  * Playback speed presets (`0.25x`, `0.5x`, `1x`, `1.5x`, `2x`)
  * Loop toggle & Mute toggle
  * **Enter Study Mode** button (also triggered by double-clicking the video card)

### 3.2 Level 2 — Full-Viewport Study Mode (Blender / NLE Style)

* **Seamless Entry & Exit:**
  * Expands the selected clip to fill the application viewport with an optional true OS fullscreen toggle (`F11`).
  * Press `Esc` or click **Back to Board** to return to the infinite canvas. All Study Mode data (drawings, markers, A–B loop, FPS override) persists automatically on that clip.
* **Blender-Style Timeline:**
  * Horizontal frame ruler with frame ticks, playhead needle, and smooth scrubbing.
  * **Frame Counter & FPS Controls:** Current frame / total frames readout, auto-detected FPS from FFprobe, and manual FPS override (`12`, `24`, `30`, `60` fps, plus custom).
  * **Frame-Accurate Stepping:** Step ±1 frame or ±5 frames forward and backward.
  * **Variable Speed & Reverse Playback:** `0.25x`, `0.5x`, `1x`, `1.5x`, `2x` playback speed plus reverse playback (smooth frame-stepped reverse with optional cached reversed proxy for heavy clips).
  * **A–B Loop Markers:** Set In (`I`) and Out (`O`) loop points visually on the timeline to loop a single action beat repeatedly; clear loop toggle.
* **Color-Coded Keyframe Training Markers:**
  * Designed to train the animator's eye to identify pose hierarchy (markers are non-destructive study annotations—they do not alter video playback).
  * Four marker types rendered as Blender Dope Sheet–style diamond pins on the timeline:
    * **Key / Main Pose** — Gold / Yellow
    * **Extreme** — Red / Orange
    * **Breakdown** — Cyan / Blue
    * **Hold / Inbetween / Note** — Green / Gray (with optional short text label)
  * Actions: Add marker at current frame, cycle/change marker type, edit optional note, delete marker, jump to previous/next marker (`Up` / `Down`), and toggle marker visibility on/off to self-test pose recognition.

### 3.3 Visual Study Aids & Drawing Suite (Study Mode)

* **Synced Viewport Transforms & Filters:**
  * **Zoom & Pan** (scroll wheel + middle-click/`Space`-drag + Reset View).
  * **Flip Horizontal / Flip Vertical** (to check silhouettes, balance, and tangents).
  * **Rule-of-Thirds / Grid Overlay** (toggleable on/off).
  * **Grayscale / High-Contrast Silhouette Filter** (toggleable on/off to strip color and study pure pose/value).
  * *Critical requirement:* Video, grid, and drawing canvas share a single transform container so every stroke and arc stays locked to the exact video pixels across zoom, pan, resize, and flip.
* **Grease Pencil (Freehand Drawing):**
  * Uses **Pointer Events** to work with both a **mouse** and **drawing tablets** (Wacom, Huion, XP-Pen) with optional pen-pressure–sensitive stroke width.
  * Tools: Brush, Eraser, color palette/picker, brush size slider, Clear Frame, Undo / Redo.
* **Arc / Curve Pen Tool (Dedicated):**
  * Place control points directly over the video to construct smooth Bézier motion arcs and lines of action.
  * Interactive editable control points/handles to adjust curves after placement; supports color and line thickness selection.
* **Frame-Locked vs. Persistent Mode:**
  * Toggle whether a stroke or arc is locked to a single frame **or** persistent across all frames (ideal for tracking full-clip motion arcs).
* **Onion Skinning (Ghosting):**
  * Toggleable on/off.
  * Displays drawings from previous frames (e.g., red tint) and next frames (e.g., cyan/blue tint) at adjustable opacity and frame range so spacing and arcs can be analyzed clearly.

### 3.4 Always-on-Top Overlay Mode

* Accessible from both **Board Mode** and **Study Mode**.
* Toggles the window into a compact, frameless floating window pinned **Always-on-Top** over other Windows applications.
* Minimal floating control bar on hover (play/pause, opacity slider, click-through toggle, exit overlay).
* **Window Opacity:** Adjustable slider (e.g., `20%`–`100%`).
* **Click-Through Mode:** Allows mouse clicks to pass straight through Anilyze to underlying software (Blender, Maya, Clip Studio, etc.).
* **Global Windows Hotkeys (work even when unfocused or click-through is enabled):**
  * `Ctrl+Shift+O` — Toggle Always-on-Top Overlay Mode
  * `Ctrl+Shift+T` — Toggle Click-Through Mode (safety escape guarantee)

### 3.5 In-App File System / Video Library Sidebar

* **Collapsible Sidebar:** Easily toggled open/closed and automatically hidden when entering Overlay Mode (and optionally collapsed in Study Mode).
* **Virtual Folder Hierarchy:**
  * Create, rename, nest (subfolders), move, and delete folders (e.g., *Walk Cycles*, *Combat*, *Acting*, *FX*, *Sakuga*).
  * Organizes both **imported reference videos** and **saved `.animstudy` boards** in one unified browser.
* **Rich Video Entries:**
  * Auto-generated video thumbnail (via FFmpeg), filename, duration, and detected FPS.
  * Instant search and folder filtering.
* **Quick Actions:**
  * Drag a video from the Library straight onto the infinite Board canvas.
  * Double-click a video to open it directly in Study Mode.
  * Double-click a board entry to load that `.animstudy` project.
* **Non-Destructive Local Storage:**
  * Virtual links reference original video paths on Windows—no gigabyte file duplication.
  * Missing-file warning badge + **"Relocate File..."** dialog when a referenced video is moved or renamed on disk.

### 3.6 Saveable Study Projects (`.animstudy`)

* Save (`Ctrl+S` / `Ctrl+Shift+S`) and open (`Ctrl+O`) the **entire workspace board** as a human-readable JSON file with the `.animstudy` extension.
* Saved project state includes:
  * Linked video paths and board metadata (position, size, z-order, playback preferences).
  * Every clip's Study Mode data: A–B loop points, FPS override, color-coded keyframe markers, Grease Pencil strokes (with pressure data), and Arc Pen Bézier curves.
* Dirty-state tracking with an unsaved-changes confirmation prompt on close or when opening another project.

---

## 4. Keyboard Shortcuts (Animation-Studio / Blender Style)

| Context | Shortcut | Action |
| :--- | :--- | :--- |
| **Global (OS-wide)** | `Ctrl+Shift+O` | Toggle Always-on-Top Overlay Mode |
| **Global (OS-wide)** | `Ctrl+Shift+T` | Toggle Click-Through Mode |
| **Project** | `Ctrl+S` / `Ctrl+O` | Save / Open `.animstudy` project |
| **Navigation** | `Middle-Drag` or `Space + Drag` | Pan canvas / viewport |
| **Navigation** | `Scroll Wheel` | Zoom canvas / viewport |
| **Study Mode** | `Space` | Play / Pause |
| **Study Mode** | `Left` / `Right` or `,` / `.` | Step ±1 frame |
| **Study Mode** | `Shift + Left` / `Shift + Right` | Step ±5 frames |
| **Study Mode** | `I` / `O` | Set A–B Loop In / Out point |
| **Study Mode** | `Up` / `Down` | Jump to previous / next Keyframe Marker |
| **Study Mode** | `1` / `2` / `3` / `4` | Drop Key / Extreme / Breakdown / Hold marker on current frame |
| **Study Mode** | `Ctrl+Z` / `Ctrl+Y` | Undo / Redo drawing stroke or arc edit |
| **Study Mode** | `F11` | Toggle true fullscreen |
| **Study Mode** | `Esc` | Return to Reference Board |

---

## 5. Phased Implementation Roadmap

### Phase 1 — App Shell, Library Sidebar, Infinite Board & Overlay Mode
* Electron + Vite + React + TypeScript scaffold with live Hot Reload (`npm run dev`).
* Custom local media protocol (`anilyze-media://`) with HTTP Range support for smooth local video scrubbing.
* FFprobe / FFmpeg integration for metadata detection and Library thumbnail generation.
* Collapsible in-app Library Sidebar with virtual nested folders, search, video import, and `library.json` persistence.
* PureRef-style Infinite Reference Board (pan, zoom, drag from Windows/Library, move, resize, delete, on-card play/reverse/speed/loop/mute).
* Always-on-Top Overlay Mode with opacity slider, click-through toggle, and global shortcuts (`Ctrl+Shift+O`, `Ctrl+Shift+T`).

### Phase 2 — Full-Viewport Study Mode & Blender-Style Timeline
* Seamless Board ↔ Study Mode transition (`Esc` back to Board, `F11` fullscreen).
* Frame-accurate hybrid video controller (variable speed, frame stepping, reverse playback with optional FFmpeg reverse proxy).
* Blender-style timeline with frame ticks, playhead scrubbing, A–B loop (`I`/`O`), frame counter, detected FPS readout, and manual FPS override.
* Color-coded Keyframe Training Markers (Key, Extreme, Breakdown, Hold), hotkeys, notes, jump navigation, and hide/show self-test toggle.

### Phase 3 — Visual Study Aids & Drawing Suite
* Synced viewport transform layer (Zoom, Pan, Flip H/V, Rule-of-Thirds/Grid, Grayscale/High-Contrast filter).
* Grease Pencil drawing tool with Pointer Events (mouse + tablet stylus pressure), eraser, colors, brush size, undo/redo.
* Dedicated Arc / Curve Pen tool with editable Bézier control points.
* Frame-locked vs. persistent annotation toggle.
* Toggleable Onion Skinning (previous/next tinted ghosts, adjustable range & opacity).

### Phase 4 — Saveable `.animstudy` Projects & Polish
* Full `.animstudy` save/load (`Ctrl+S`, `Ctrl+Shift+S`, `Ctrl+O`), dirty-state warnings, and recent boards integration inside the Library Sidebar.
* Missing-file detection and "Relocate Video" recovery workflow across both Library and Board.
* Packaging config (`electron-builder`) for standalone Windows `.exe` installer.

---

## 6. v1 Non-Goals (Out of Scope for Now)

* **Exporting annotated PNG images or rendered videos** (intentionally excluded for v1; project saving via `.animstudy` covers persistence).
* **Copying/duplicating imported video binaries** inside an app-managed folder (v1 uses lightweight non-destructive path links; optional managed-copy mode can be added later).
* **Cloud sync / accounts / collaboration.**
* **Audio scrubbing waveform editor** (basic mute/volume only in v1).
* **macOS / Linux builds** (Windows-first for v1).
