import React, { useState } from 'react';
import { AlertTriangle, Save, X } from 'lucide-react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';

export const UnsavedChangesModal: React.FC = () => {
  const pendingAction = useUIStore((s) => s.pendingUnsavedAction);
  const setPendingUnsavedAction = useUIStore((s) => s.setPendingUnsavedAction);
  const setMode = useUIStore((s) => s.setMode);

  const projectName = useProjectStore((s) => s.projectName);
  const saveScene = useProjectStore((s) => s.saveScene);
  const newScene = useProjectStore((s) => s.newScene);
  const openScene = useProjectStore((s) => s.openScene);
  const openSceneFromPath = useProjectStore((s) => s.openSceneFromPath);

  const [busy, setBusy] = useState(false);

  if (!pendingAction) return null;

  const executePending = async () => {
    const action = pendingAction;
    setPendingUnsavedAction(null);
    if (action.kind === 'new') {
      newScene();
      setMode('board');
    } else if (action.kind === 'open') {
      await openScene();
    } else if (action.kind === 'openPath') {
      await openSceneFromPath(action.filePath);
    } else if (action.kind === 'close') {
      await window.anilyzeAPI.confirmCloseWindow();
    }
  };

  const handleSaveAndContinue = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const saved = await saveScene();
      if (saved) {
        await executePending();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDiscardAndContinue = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await executePending();
    } finally {
      setBusy(false);
    }
  };

  const actionLabel =
    pendingAction.kind === 'close'
      ? 'closing Anilyze'
      : pendingAction.kind === 'new'
      ? 'starting a new scene'
      : 'opening another project';

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-xl bg-studio-surface border border-studio-border shadow-2xl overflow-hidden">
        <div className="px-4 py-3 bg-studio-panel border-b border-studio-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-studio-accent" />
            <h2 className="text-sm font-semibold text-studio-text">
              Unsaved Changes
            </h2>
          </div>
          <button
            onClick={() => setPendingUnsavedAction(null)}
            className="p-1 rounded hover:bg-studio-elevated text-studio-muted hover:text-studio-text transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 text-xs text-studio-muted leading-relaxed">
          Save changes to{' '}
          <strong className="text-studio-text">{projectName}</strong> before{' '}
          {actionLabel}? Any unsaved drawings, keyframe markers, or board
          changes will be lost.
        </div>

        <div className="px-4 py-3 bg-studio-panel border-t border-studio-border flex items-center justify-end gap-2">
          <button
            onClick={() => setPendingUnsavedAction(null)}
            disabled={busy}
            className="px-3 py-1.5 rounded text-xs font-medium bg-studio-bg hover:bg-studio-elevated border border-studio-border text-studio-muted hover:text-studio-text transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleDiscardAndContinue}
            disabled={busy}
            className="px-3 py-1.5 rounded text-xs font-medium bg-red-500/15 hover:bg-red-500/30 border border-red-500/40 text-red-300 transition-colors"
          >
            Don&apos;t Save
          </button>
          <button
            onClick={handleSaveAndContinue}
            disabled={busy}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded text-xs font-semibold bg-studio-accent hover:bg-studio-accentHover text-studio-bg disabled:opacity-50 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{busy ? 'Saving...' : 'Save'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
