// ============================================================
// Anilyze — Shared Data Models (SRD Section 3)
// Prepared for Phases 1–4
// ============================================================

export interface LibraryFolder {
  id: string;
  name: string;
  parentId: string | null; // null = root folder
  createdAt: number;
}

export interface VoiceNote {
  id: string;
  title: string;
  filePath: string;
  durationSec: number;
  createdAt: number;
}

export interface LibraryVideoItem {
  id: string;
  parentVideoId?: string | null; // Set when this clip is a duplicated sub-video of an original video
  title: string;
  filePath: string; // Original Windows absolute path (non-destructive link)
  folderId: string | null;
  thumbnailPath: string | null;
  durationSec: number;
  detectedFps: number;
  width: number;
  height: number;
  format: string; // e.g. 'mp4', 'mov', 'mkv', 'webm', 'gif'
  addedAt: number;
  proxyPath?: string | null; // Optional transcoded H.264 MP4 for non-native formats
  trimStartSec?: number; // Non-destructive clip trim start (seconds)
  trimEndSec?: number | null; // Non-destructive clip trim end (seconds, null = full duration)
  notes?: string; // Freeform study notes for this video
  voiceNotes?: VoiceNote[]; // Recorded audio memos for this video
}

export interface BoardReference {
  id: string;
  title: string;
  filePath: string; // Path to .animstudy file on disk
  folderId: string | null;
  lastOpenedAt: number;
}

export interface LibraryDatabase {
  version: 1;
  folders: LibraryFolder[];
  videos: LibraryVideoItem[];
  boards: BoardReference[];
}

// ============================================================
// Study Mode & Saveable Project Models (.animstudy)
// ============================================================

export type KeyframeMarkerType = 'key' | 'extreme' | 'breakdown' | 'hold';

export interface KeyframeMarker {
  id: string;
  frame: number;
  type: KeyframeMarkerType;
  note?: string;
}

export interface StrokePoint {
  x: number; // Normalized to video natural space (0..1)
  y: number; // Normalized to video natural space (0..1)
  pressure: number; // 0..1 (defaults to 0.5 for mouse input)
}

export interface GreaseStroke {
  id: string;
  frame: number | null; // null = persistent across all frames
  color: string;
  size: number; // Base width in normalized video pixels
  isEraser?: boolean;
  points: StrokePoint[];
}

export interface ArcPoint {
  x: number; // Normalized (0..1)
  y: number; // Normalized (0..1)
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

export interface MotionTrackPoint {
  frame: number;
  x: number; // Normalized (0..1)
  y: number; // Normalized (0..1)
}

export interface MotionTrack {
  id: string;
  name: string;
  color: string;
  points: MotionTrackPoint[];
}

export interface StudyClipData {
  fpsOverride: number | null; // null = use detectedFps
  loopInFrame: number | null;
  loopOutFrame: number | null;
  playbackSpeed: number; // e.g. 0.25, 0.5, 1, 1.5, 2
  markers: KeyframeMarker[];
  markersVisible: boolean;
  strokes: GreaseStroke[];
  arcs: ArcCurve[];
  tracks?: MotionTrack[];
  onionSkin: {
    enabled: boolean;
    prevFrames: number;
    nextFrames: number;
    opacity: number; // 0..1
  };
}

export interface BoardItem {
  id: string;
  mediaType?: 'video' | 'image'; // defaults to 'video'
  videoId?: string; // Optional reference back to LibraryVideoItem.id
  title: string;
  filePath: string;
  proxyPath?: string | null;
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
  // Quick on-card playback defaults (video) & visual toggles (image)
  loop: boolean;
  muted: boolean;
  speed: number;
  isReversed: boolean;
  flipH?: boolean;
  grayscale?: boolean;
  trimStartSec?: number;
  trimEndSec?: number | null;
  // Full Study Mode data attached to this clip
  study: StudyClipData;
}

export interface ViewportTransform {
  x: number;
  y: number;
  zoom: number;
}

export interface BoardStrokePoint {
  x: number; // World coordinates on infinite canvas
  y: number;
  pressure: number; // 0..1
}

export interface BoardStroke {
  id: string;
  color: string;
  size: number; // Base stroke width in world units
  isEraser?: boolean; // true = pen-on-paper destination-out eraser stroke
  points: BoardStrokePoint[];
}

export interface BoardGroup {
  id: string;
  title: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BoardNote {
  id: string;
  text: string;
  color: string;
  fontSize: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AnimStudyProject {
  version: 1;
  name: string;
  updatedAt: number;
  boardCamera: ViewportTransform;
  items: BoardItem[];
  boardStrokes?: BoardStroke[];
  boardGroups?: BoardGroup[];
  boardNotes?: BoardNote[];
  libraryStudyData?: Record<string, StudyClipData>;
  library?: {
    folders: LibraryFolder[];
    videos: LibraryVideoItem[];
  };
}

export interface VideoProbeResult {
  durationSec: number;
  detectedFps: number;
  width: number;
  height: number;
  format: string;
  codec: string;
  probed: boolean;
}

export interface ShortcutStatus {
  overlayShortcutRegistered: boolean;
  clickThroughShortcutRegistered: boolean;
}

export const SUPPORTED_VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov', 'mkv', 'gif'] as const;
export const SUPPORTED_IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'bmp'] as const;

export const PLAYBACK_SPEEDS = [0.25, 0.5, 1, 1.5, 2] as const;

export function createDefaultStudyClipData(): StudyClipData {
  return {
    fpsOverride: null,
    loopInFrame: null,
    loopOutFrame: null,
    playbackSpeed: 1,
    markers: [],
    markersVisible: true,
    strokes: [],
    arcs: [],
    tracks: [],
    onionSkin: {
      enabled: false,
      prevFrames: 2,
      nextFrames: 2,
      opacity: 0.35,
    },
  };
}
