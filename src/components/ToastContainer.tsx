import React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { useUIStore } from '@/store/uiStore';

export const ToastContainer: React.FC = () => {
  const toasts = useUIStore((s) => s.toasts);
  const dismissToast = useUIStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2 pointer-events-none">
      {toasts.map((toast) => {
        const tone = toast.tone ?? 'success';
        const toneClasses =
          tone === 'error'
            ? 'bg-red-950/95 border-red-500/50 text-red-200'
            : tone === 'info'
            ? 'bg-studio-panel/95 border-studio-border text-studio-text'
            : 'bg-studio-panel/95 border-emerald-500/50 text-emerald-200';

        return (
          <div
            key={toast.id}
            onClick={() => dismissToast(toast.id)}
            className={`pointer-events-auto cursor-pointer flex items-center gap-2 px-3.5 py-2 rounded-lg border shadow-2xl backdrop-blur-md text-xs font-medium ${toneClasses}`}
          >
            {tone === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            ) : tone === 'info' ? (
              <Info className="w-4 h-4 text-studio-accent shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        );
      })}
    </div>
  );
};
