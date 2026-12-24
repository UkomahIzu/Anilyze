import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  Pencil,
  Play,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { VideoNotesPanel } from '@/components/VideoNotesPanel';
import { useLibraryStore } from '@/store/libraryStore';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import type { LibraryFolder, LibraryVideoItem } from '@/types/models';
import { formatDuration, formatFps } from '@/utils/format';
import { probeAndEnqueueVideos } from '@/utils/importHelper';

export const LIBRARY_DRAG_MIME = 'application/x-anilyze-library-video';
const BOARD_DRAG_MIME = 'application/x-anilyze-library-board';

interface FolderTreeProps {
  folders: LibraryFolder[];
  parentId: string | null;
  depth: number;
  selectedFolderId: string | null;
  expandedIds: Record<string, boolean>;
  onToggleExpand: (id: string) => void;
  onSelect: (id: string) => void;
  onCreateChild: (parentId: string) => void;
  onRename: (folder: LibraryFolder) => void;
  onDelete: (folderId: string) => void;
  onDropVideo: (videoId: string, folderId: string) => void;
  onDropBoard: (boardId: string, folderId: string) => void;
  renamingId: string | null;
  renameValue: string;
  onRenameValueChange: (val: string) => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
}

const FolderTreeBranch: React.FC<FolderTreeProps> = ({
  folders,
  parentId,
  depth,
  selectedFolderId,
  expandedIds,
  onToggleExpand,
  onSelect,
  onCreateChild,
  onRename,
  onDelete,
  onDropVideo,
  onDropBoard,
  renamingId,
  renameValue,
  onRenameValueChange,
  onCommitRename,
  onCancelRename,
}) => {
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const children = folders
    .filter((f) => f.parentId === parentId)
    .sort((a, b) => a.name.localeCompare(b.name));

  if (children.length === 0) return null;

  return (
    <div>
      {children.map((folder) => {
        const hasChildren = folders.some((f) => f.parentId === folder.id);
        const isExpanded = !!expandedIds[folder.id];
        const isSelected = selectedFolderId === folder.id;
        const isRenaming = renamingId === folder.id;

        return (
          <div key={folder.id}>
            <div
              onClick={() => onSelect(folder.id)}
              onDragOver={(e) => {
                if (
                  e.dataTransfer.types.includes(LIBRARY_DRAG_MIME) ||
                  e.dataTransfer.types.includes(BOARD_DRAG_MIME)
                ) {
                  e.preventDefault();
                  setDragOverId(folder.id);
                }
              }}
              onDragLeave={() => setDragOverId(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverId(null);
                const rawVideo = e.dataTransfer.getData(LIBRARY_DRAG_MIME);
                if (rawVideo) {
                  try {
                    const parsed = JSON.parse(rawVideo) as LibraryVideoItem;
                    if (parsed?.id) onDropVideo(parsed.id, folder.id);
                  } catch {
                    // ignore invalid drag data
                  }
                  return;
                }
                const boardId = e.dataTransfer.getData(BOARD_DRAG_MIME);
                if (boardId) {
                  onDropBoard(boardId, folder.id);
                }
              }}
              style={{ paddingLeft: `${8 + depth * 14}px` }}
              className={`group flex items-center gap-1 pr-1.5 py-1 rounded text-xs cursor-pointer transition-colors ${
                dragOverId === folder.id
                  ? 'bg-studio-accent/25 text-white ring-1 ring-studio-accent'
                  : isSelected
                  ? 'bg-studio-elevated text-studio-text font-medium'
                  : 'text-studio-muted hover:bg-studio-panel hover:text-studio-text'
              }`}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand(folder.id);
                }}
                className={`w-4 h-4 flex items-center justify-center shrink-0 ${
                  hasChildren ? 'opacity-80 hover:opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
                {isExpanded ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronRight className="w-3 h-3" />
                )}
              </button>

              {isSelected ? (
                <FolderOpen className="w-3.5 h-3.5 text-studio-accent shrink-0" />
              ) : (
                <Folder className="w-3.5 h-3.5 text-studio-muted shrink-0" />
              )}

              {isRenaming ? (
                <input
                  autoFocus
                  value={renameValue}
                  onChange={(e) => onRenameValueChange(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onCommitRename();
                    if (e.key === 'Escape') onCancelRename();
                  }}
                  onBlur={onCommitRename}
                  className="flex-1 min-w-0 bg-studio-bg border border-studio-accent rounded px-1 py-0.5 text-xs text-studio-text outline-none"
                />
              ) : (
                <span className="flex-1 truncate">{folder.name}</span>
              )}

              {!isRenaming && (
                <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCreateChild(folder.id);
                    }}
                    title="New Subfolder"
                    className="p-0.5 rounded hover:bg-studio-hover text-studio-muted hover:text-studio-text"
                  >
                    <FolderPlus className="w-3 h-3" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onRename(folder);
                    }}
                    title="Rename Folder"
                    className="p-0.5 rounded hover:bg-studio-hover text-studio-muted hover:text-studio-text"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(folder.id);
                    }}
                    title="Delete Folder (keeps videos)"
                    className="p-0.5 rounded hover:bg-red-500/20 text-studio-muted hover:text-red-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {hasChildren && isExpanded && (
              <FolderTreeBranch
                folders={folders}
                parentId={folder.id}
                depth={depth + 1}
                selectedFolderId={selectedFolderId}
                expandedIds={expandedIds}
                onToggleExpand={onToggleExpand}
                onSelect={onSelect}
                onCreateChild={onCreateChild}
                onRename={onRename}
                onDelete={onDelete}
                onDropVideo={onDropVideo}
                onDropBoard={onDropBoard}
                renamingId={renamingId}
                renameValue={renameValue}
                onRenameValueChange={onRenameValueChange}
                onCommitRename={onCommitRename}
                onCancelRename={onCancelRename}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

export const LibrarySidebar: React.FC = () => {
  const { sidebarOpen, overlayMode, setMode } = useUIStore();
  const {
    folders,
    videos,
    selectedFolderId,
    searchQuery,
    missingMap,
    isImporting,
    setSelectedFolderId,
    setSearchQuery,
    createFolder,
    renameFolder,
    deleteFolder,
    importViaDialog,
    moveVideoToFolder,
    moveBoardToFolder,
    removeVideo,
    relocateVideo,
  } = useLibraryStore();

  const {
    addBoardItemFromLibrary,
    boardCamera,
    openStudyForLibraryVideo,
  } = useProjectStore();

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [collapsedVideoIds, setCollapsedVideoIds] = useState<Record<string, boolean>>({});
  const [sidebarTab, setSidebarTab] = useState<'library' | 'notes'>('library');
  const [sidebarWidth, setSidebarWidth] = useState(288);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [isDragOverSidebar, setIsDragOverSidebar] = useState(false);

  // Map of parentVideoId -> duplicated sub-videos
  const subVideosByParent = useMemo(() => {
    const map: Record<string, LibraryVideoItem[]> = {};
    for (const v of videos) {
      if (v.parentVideoId) {
        if (!map[v.parentVideoId]) map[v.parentVideoId] = [];
        map[v.parentVideoId].push(v);
      }
    }
    return map;
  }, [videos]);

  const parentIdsWithSubs = useMemo(
    () => Object.keys(subVideosByParent),
    [subVideosByParent]
  );

  const allSubsCollapsed =
    parentIdsWithSubs.length > 0 &&
    parentIdsWithSubs.every((id) => !!collapsedVideoIds[id]);

  const handleToggleCollapseAllSubs = () => {
    if (allSubsCollapsed) {
      setCollapsedVideoIds({});
    } else {
      const next: Record<string, boolean> = {};
      parentIdsWithSubs.forEach((id) => {
        next[id] = true;
      });
      setCollapsedVideoIds(next);
    }
  };

  const topLevelVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return videos.filter((v) => {
      if (v.parentVideoId) return false;
      const folderMatch =
        selectedFolderId === null ? true : v.folderId === selectedFolderId;
      if (!folderMatch) return false;
      if (!q) return true;
      const selfMatch = v.title.toLowerCase().includes(q);
      const childMatch = (subVideosByParent[v.id] || []).some((c) =>
        c.title.toLowerCase().includes(q)
      );
      return selfMatch || childMatch;
    });
  }, [videos, selectedFolderId, searchQuery, subVideosByParent]);

  if (!sidebarOpen || overlayMode) return null;

  const handleCreateFolder = async (parentId: string | null) => {
    const folder = await createFolder('New Folder', parentId);
    if (parentId) {
      setExpandedIds((prev) => ({ ...prev, [parentId]: true }));
    }
    setSelectedFolderId(folder.id);
    setRenamingId(folder.id);
    setRenameValue(folder.name);
  };

  const handleCommitRename = async () => {
    if (renamingId && renameValue.trim()) {
      await renameFolder(renamingId, renameValue.trim());
    }
    setRenamingId(null);
  };

  const handleSidebarDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverSidebar(false);

    // Ignore internal library video/board drags on the general sidebar body
    if (
      e.dataTransfer.types.includes(LIBRARY_DRAG_MIME) ||
      e.dataTransfer.types.includes(BOARD_DRAG_MIME)
    ) {
      return;
    }

    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;

    const paths = files
      .map((f) => window.anilyzeAPI.getPathForFile(f))
      .filter(Boolean);
    if (paths.length > 0) {
      await probeAndEnqueueVideos(paths, {
        target: 'library',
        folderId: selectedFolderId,
      });
    }
  };

  const handleImportButtonClick = async () => {
    const paths = await importViaDialog();
    if (paths.length > 0) {
      await probeAndEnqueueVideos(paths, {
        target: 'library',
        folderId: selectedFolderId,
      });
    }
  };

  const handleQuickAddToBoard = (video: LibraryVideoItem) => {
    const worldX = (-boardCamera.x + 500) / boardCamera.zoom;
    const worldY = (-boardCamera.y + 340) / boardCamera.zoom;
    addBoardItemFromLibrary(video, worldX, worldY);
    setMode('board');
  };

  const handleOpenStudy = (video: LibraryVideoItem) => {
    openStudyForLibraryVideo(video);
    setMode('study');
  };

  const handleResizeSidebar = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(220, Math.min(540, startW + (ev.clientX - startX)));
      setSidebarWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <aside
      style={{ width: `${sidebarWidth}px` }}
      onDragOver={(e) => {
        if (
          !e.dataTransfer.types.includes(LIBRARY_DRAG_MIME) &&
          !e.dataTransfer.types.includes(BOARD_DRAG_MIME)
        ) {
          e.preventDefault();
          setIsDragOverSidebar(true);
        }
      }}
      onDragLeave={() => setIsDragOverSidebar(false)}
      onDrop={handleSidebarDrop}
      className={`shrink-0 bg-studio-surface border-r border-studio-border flex flex-col h-full relative transition-colors ${
        isDragOverSidebar ? 'ring-2 ring-inset ring-studio-accent bg-studio-panel' : ''
      }`}
    >
      {/* Sidebar Tab Switcher: Library | Notes */}
      <div className="px-2 pt-2 pb-1.5 border-b border-studio-border flex items-center gap-1">
        <button
          onClick={() => setSidebarTab('library')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
            sidebarTab === 'library'
              ? 'bg-studio-elevated text-studio-text border border-studio-border'
              : 'text-studio-muted hover:text-studio-text hover:bg-studio-panel'
          }`}
        >
          <Film className="w-3.5 h-3.5 text-studio-accent" />
          <span>Library</span>
          <span className="text-[10px] font-mono text-studio-dim">
            {videos.length}
          </span>
        </button>

        <button
          onClick={() => setSidebarTab('notes')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
            sidebarTab === 'notes'
              ? 'bg-studio-elevated text-studio-text border border-studio-border'
              : 'text-studio-muted hover:text-studio-text hover:bg-studio-panel'
          }`}
        >
          <StickyNote className="w-3.5 h-3.5 text-studio-accent" />
          <span>Notes</span>
        </button>
      </div>

      {sidebarTab === 'notes' ? (
        <VideoNotesPanel />
      ) : (
        <>
      {/* Library Actions Header */}
      <div className="px-2.5 py-2 border-b border-studio-border flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-studio-dim">
          Folders &amp; Clips
        </span>

        <div className="flex items-center gap-1">
          {parentIdsWithSubs.length > 0 && (
            <button
              onClick={handleToggleCollapseAllSubs}
              title={
                allSubsCollapsed
                  ? 'Expand all duplicated sub-videos'
                  : 'Collapse all duplicated sub-videos'
              }
              className="p-1.5 rounded bg-studio-panel hover:bg-studio-elevated text-studio-muted hover:text-studio-text border border-studio-border transition-colors"
            >
              {allSubsCollapsed ? (
                <ChevronsUpDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronsDownUp className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            onClick={() => handleCreateFolder(null)}
            title="New Root Folder"
            className="p-1.5 rounded bg-studio-panel hover:bg-studio-elevated text-studio-muted hover:text-studio-text border border-studio-border transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleImportButtonClick}
            disabled={isImporting}
            title="Import Videos (MP4, WebM, MOV, MKV, GIF)"
            className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-studio-accent text-studio-bg hover:bg-studio-accentHover disabled:opacity-50 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="p-2 border-b border-studio-border">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-studio-dim absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter library..."
            className="w-full bg-studio-bg border border-studio-border focus:border-studio-accent rounded pl-8 pr-7 py-1 text-xs text-studio-text placeholder:text-studio-dim outline-none"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 text-studio-dim hover:text-studio-text"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Virtual Folders Section */}
      <div className="px-2 py-2 border-b border-studio-border max-h-44 overflow-y-auto">
        <div
          onClick={() => setSelectedFolderId(null)}
          onDragOver={(e) => {
            if (
              e.dataTransfer.types.includes(LIBRARY_DRAG_MIME) ||
              e.dataTransfer.types.includes(BOARD_DRAG_MIME)
            ) {
              e.preventDefault();
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            const raw = e.dataTransfer.getData(LIBRARY_DRAG_MIME);
            if (raw) {
              try {
                const parsed = JSON.parse(raw) as LibraryVideoItem;
                if (parsed?.id) moveVideoToFolder(parsed.id, null);
              } catch {
                // ignore
              }
              return;
            }
            const boardId = e.dataTransfer.getData(BOARD_DRAG_MIME);
            if (boardId) {
              moveBoardToFolder(boardId, null);
            }
          }}
          className={`flex items-center justify-between px-2 py-1 rounded text-xs cursor-pointer transition-colors mb-0.5 ${
            selectedFolderId === null
              ? 'bg-studio-elevated text-studio-text font-medium'
              : 'text-studio-muted hover:bg-studio-panel hover:text-studio-text'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-studio-accent" />
            <span>All Videos</span>
          </div>
          <span className="text-[10px] font-mono text-studio-dim">{videos.length}</span>
        </div>

        <FolderTreeBranch
          folders={folders}
          parentId={null}
          depth={0}
          selectedFolderId={selectedFolderId}
          expandedIds={expandedIds}
          onToggleExpand={(id) =>
            setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
          }
          onSelect={(id) => setSelectedFolderId(id)}
          onCreateChild={(parentId) => handleCreateFolder(parentId)}
          onRename={(folder) => {
            setRenamingId(folder.id);
            setRenameValue(folder.name);
          }}
          onDelete={(id) => deleteFolder(id)}
          onDropVideo={(videoId, folderId) => moveVideoToFolder(videoId, folderId)}
          onDropBoard={(boardId, folderId) => moveBoardToFolder(boardId, folderId)}
          renamingId={renamingId}
          renameValue={renameValue}
          onRenameValueChange={setRenameValue}
          onCommitRename={handleCommitRename}
          onCancelRename={() => setRenamingId(null)}
        />
      </div>

      {/* Video File System List (with nested duplicated sub-videos) */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {isImporting && (
          <div className="text-[11px] text-studio-accent bg-studio-accent/10 border border-studio-accent/30 rounded px-2.5 py-1.5">
            Importing & probing video metadata...
          </div>
        )}

        <div className="space-y-1.5">
        {topLevelVideos.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 text-studio-dim">
            <Film className="w-8 h-8 mb-2 opacity-40" />
            <p className="text-xs font-medium text-studio-muted">
              {searchQuery ? 'No matching videos' : 'No videos in this folder'}
            </p>
            <p className="text-[11px] mt-1">
              Click Import or drag video files from Windows Explorer here.
            </p>
          </div>
        ) : (
          topLevelVideos.map((video) => {
            const isMissing = !!missingMap[video.id];
            const thumbUrl = video.thumbnailPath
              ? window.anilyzeAPI.getMediaUrl(video.thumbnailPath)
              : null;
            const subVideos = subVideosByParent[video.id] || [];
            const isSubExpanded = !collapsedVideoIds[video.id];

            return (
              <div key={video.id} className="space-y-1">
                <div
                  draggable={!isMissing}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(LIBRARY_DRAG_MIME, JSON.stringify(video));
                    e.dataTransfer.effectAllowed = 'copyMove';
                  }}
                  onDoubleClick={() => {
                    if (!isMissing) handleOpenStudy(video);
                  }}
                  className={`group rounded-md border p-1.5 transition-colors ${
                    isMissing
                      ? 'bg-red-950/20 border-red-500/40'
                      : 'bg-studio-panel/70 border-studio-border hover:border-studio-accent/60 hover:bg-studio-panel cursor-grab active:cursor-grabbing'
                  }`}
                >
                  <div className="flex gap-2">
                    {/* Thumbnail */}
                    <div className="w-20 h-12 rounded bg-studio-bg border border-studio-border overflow-hidden shrink-0 relative flex items-center justify-center">
                      {thumbUrl && !isMissing ? (
                        <img
                          src={thumbUrl}
                          alt={video.title}
                          className="w-full h-full object-cover pointer-events-none"
                        />
                      ) : (
                        <Film className="w-5 h-5 text-studio-dim" />
                      )}
                      <span className="absolute bottom-0.5 right-0.5 bg-black/80 text-[9px] font-mono text-white px-1 rounded">
                        {formatDuration(video.durationSec)}
                      </span>
                    </div>

                    {/* Metadata */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-1">
                        <span
                          title={video.title}
                          className="text-xs font-medium text-studio-text truncate leading-tight"
                        >
                          {video.title}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            removeVideo(video.id);
                          }}
                          title="Remove from Library (does not delete file on disk)"
                          className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-red-500/20 text-studio-dim hover:text-red-400 transition-opacity"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-1 mt-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-mono text-studio-muted">
                          <span>{formatFps(video.detectedFps)}</span>
                          <span className="uppercase px-1 rounded bg-studio-bg text-studio-dim">
                            {video.format}
                          </span>
                          {subVideos.length > 0 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setCollapsedVideoIds((prev) => ({
                                  ...prev,
                                  [video.id]: !prev[video.id],
                                }));
                              }}
                              title={
                                isSubExpanded
                                  ? 'Collapse duplicated sub-videos'
                                  : 'Expand duplicated sub-videos'
                              }
                              className="flex items-center gap-0.5 px-1 py-0.5 rounded bg-studio-accent/15 text-studio-accent hover:bg-studio-accent/25 transition-colors"
                            >
                              {isSubExpanded ? (
                                <ChevronDown className="w-2.5 h-2.5" />
                              ) : (
                                <ChevronRight className="w-2.5 h-2.5" />
                              )}
                              <span>{subVideos.length}</span>
                            </button>
                          )}
                        </div>

                        {!isMissing && (
                          <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleQuickAddToBoard(video);
                              }}
                              title="Add to Reference Board"
                              className="p-1 rounded bg-studio-elevated hover:bg-studio-accent hover:text-studio-bg text-studio-text transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenStudy(video);
                              }}
                              title="Open in Study Mode"
                              className="p-1 rounded bg-studio-elevated hover:bg-studio-blue text-studio-text transition-colors"
                            >
                              <Play className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Missing file indicator */}
                  {isMissing && (
                    <div className="mt-1.5 pt-1.5 border-t border-red-500/30 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 text-[10px] text-red-300">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>File missing on disk</span>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          relocateVideo(video.id);
                        }}
                        className="text-[10px] font-medium px-2 py-0.5 rounded bg-red-500/20 hover:bg-red-500/35 text-red-200 border border-red-500/40 transition-colors"
                      >
                        Relocate File...
                      </button>
                    </div>
                  )}
                </div>

                {/* Nested Duplicated Sub-Videos Under Parent Video */}
                {subVideos.length > 0 && isSubExpanded && (
                  <div className="ml-3 pl-2 border-l border-studio-border space-y-1">
                    {subVideos.map((sub) => (
                      <div
                        key={sub.id}
                        draggable={!isMissing}
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            LIBRARY_DRAG_MIME,
                            JSON.stringify(sub)
                          );
                          e.dataTransfer.effectAllowed = 'copyMove';
                        }}
                        onDoubleClick={() => {
                          if (!isMissing) handleOpenStudy(sub);
                        }}
                        className="group flex items-center gap-2 px-2 py-1.5 rounded border border-studio-border/80 bg-studio-bg/70 hover:bg-studio-panel hover:border-studio-accent/50 cursor-grab active:cursor-grabbing transition-colors"
                      >
                        <Film className="w-3 h-3 text-studio-accent shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div
                            title={sub.title}
                            className="text-[11px] font-medium text-studio-text truncate leading-tight"
                          >
                            {sub.title}
                          </div>
                          {(sub.trimStartSec ?? 0) > 0 || sub.trimEndSec != null ? (
                            <div className="text-[9px] font-mono text-studio-accent">
                              Trimmed cut
                            </div>
                          ) : null}
                        </div>

                        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQuickAddToBoard(sub);
                            }}
                            title="Add to Reference Board"
                            className="p-0.5 rounded hover:bg-studio-accent hover:text-studio-bg text-studio-muted transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenStudy(sub);
                            }}
                            title="Open in Study Mode"
                            className="p-0.5 rounded hover:bg-studio-blue text-studio-muted hover:text-white transition-colors"
                          >
                            <Play className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              removeVideo(sub.id);
                            }}
                            title="Remove Sub-Video"
                            className="p-0.5 rounded hover:bg-red-500/20 text-studio-dim hover:text-red-400 transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
        </div>
      </div>
        </>
      )}

      {/* Drag-over overlay */}
      {isDragOverSidebar && (
        <div className="absolute inset-0 bg-studio-accent/10 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
          <div className="bg-studio-surface border border-studio-accent rounded-lg px-4 py-2 text-xs font-medium text-studio-accent shadow-lg">
            Drop videos to import into Library
          </div>
        </div>
      )}
      {/* Right-Edge Drag Resize Handle */}
      <div
        onPointerDown={handleResizeSidebar}
        title="Drag to resize Library sidebar"
        className="absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize hover:bg-studio-accent/60 active:bg-studio-accent transition-colors z-30"
      />
    </aside>
  );
};
