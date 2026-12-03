import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Minimize2, Monitor, Maximize2 } from 'lucide-react';

export type ViewerDimensionMode = 'normal' | 'ampliado' | 'fullscreen';

export const DEFAULT_VIEWER_DIMENSION_MODE: ViewerDimensionMode = 'normal';

const STORAGE_KEY_PREFIX = 'tutti_sheet_viewer_mode';

export function getViewerModeStorageKey(userId?: string | null): string {
  const safeId = typeof userId === 'string' && userId.trim().length > 0 ? userId.trim() : 'guest';
  return `${STORAGE_KEY_PREFIX}:${safeId}`;
}

export function isValidViewerDimensionMode(value: unknown): value is ViewerDimensionMode {
  return value === 'normal' || value === 'ampliado' || value === 'fullscreen';
}

export function loadUserViewerMode(userId?: string | null): ViewerDimensionMode {
  if (typeof window === 'undefined') return DEFAULT_VIEWER_DIMENSION_MODE;
  try {
    const raw = window.localStorage.getItem(getViewerModeStorageKey(userId));
    return isValidViewerDimensionMode(raw) ? raw : DEFAULT_VIEWER_DIMENSION_MODE;
  } catch {
    return DEFAULT_VIEWER_DIMENSION_MODE;
  }
}

export function saveUserViewerMode(userId: string | null | undefined, mode: ViewerDimensionMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getViewerModeStorageKey(userId), mode);
  } catch {
    // Ignore storage quota or restricted iframe errors
  }
}

export function getViewerWrapperClass(mode: ViewerDimensionMode): string {
  if (mode === 'fullscreen') {
    return 'fixed inset-0 z-50 flex items-center justify-center p-0 bg-[#181b22]';
  }
  if (mode === 'ampliado') {
    return 'fixed inset-0 z-50 flex items-center justify-center p-1 sm:p-3 bg-black/85 backdrop-blur-md animate-in fade-in duration-200';
  }
  return 'fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200';
}

export function getViewerCardClass(mode: ViewerDimensionMode): string {
  const base = 'bg-[#11151f] flex flex-col relative overflow-hidden modal-dark';
  if (mode === 'fullscreen') {
    return `${base} fixed inset-0 w-screen h-[100dvh] max-w-none rounded-none border-0 m-0 shadow-none pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]`;
  }
  if (mode === 'ampliado') {
    return `${base} border border-cyan-500/35 rounded-xl sm:rounded-2xl w-[99vw] sm:w-[95vw] max-w-[1680px] h-[95dvh] sm:h-[94dvh] shadow-2xl transition-[width,height,border-radius] duration-200`;
  }
  return `${base} border border-cyan-500/30 rounded-2xl sm:rounded-3xl w-[97vw] sm:w-[92vw] lg:w-[86vw] xl:w-[82vw] max-w-6xl h-[88dvh] sm:h-[85dvh] shadow-2xl transition-[width,height,border-radius] duration-200`;
}

export function useSheetViewerDimension(
  isOpen: boolean,
  userId: string | null | undefined,
  onClose: () => void,
  modalRef?: React.RefObject<HTMLDivElement | null>
) {
  const [dimensionMode, setDimensionModeState] = useState<ViewerDimensionMode>(() => loadUserViewerMode(userId));
  const lastNonFullscreenModeRef = useRef<'normal' | 'ampliado'>(
    dimensionMode === 'ampliado' ? 'ampliado' : 'normal'
  );
  const enteredBrowserFullscreenRef = useRef<boolean>(false);

  // Sync per-user preference whenever authenticated user changes
  useEffect(() => {
    const loaded = loadUserViewerMode(userId);
    setDimensionModeState(loaded);
    if (loaded !== 'fullscreen') {
      lastNonFullscreenModeRef.current = loaded;
    }
  }, [userId]);

  const setDimensionMode = useCallback(
    (nextMode: ViewerDimensionMode) => {
      setDimensionModeState(nextMode);
      if (nextMode !== 'fullscreen') {
        lastNonFullscreenModeRef.current = nextMode;
      }
      saveUserViewerMode(userId, nextMode);

      if (typeof document === 'undefined') return;

      if (nextMode === 'fullscreen') {
        const el = modalRef?.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> }) | null;
        if (el && !document.fullscreenElement) {
          const requestFn =
            typeof el.requestFullscreen === 'function'
              ? () => el.requestFullscreen()
              : typeof el.webkitRequestFullscreen === 'function'
                ? () => el.webkitRequestFullscreen!()
                : null;

          if (requestFn) {
            Promise.resolve(requestFn())
              .then(() => {
                enteredBrowserFullscreenRef.current = true;
              })
              .catch(() => {
                // iPhone Safari / restricted contexts cleanly keep CSS 100dvh immersive fullscreen
                enteredBrowserFullscreenRef.current = false;
              });
          }
        }
      } else if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        enteredBrowserFullscreenRef.current = false;
        document.exitFullscreen().catch(() => {});
      }
    },
    [userId, modalRef]
  );

  // Save & restore document.body.style.overflow cleanly while modal is open
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = prevOverflow;
      if (enteredBrowserFullscreenRef.current && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        enteredBrowserFullscreenRef.current = false;
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [isOpen]);

  // Sync if user exits native browser fullscreen via browser Escape key
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && enteredBrowserFullscreenRef.current) {
        enteredBrowserFullscreenRef.current = false;
        setDimensionModeState(prev => {
          if (prev === 'fullscreen') {
            const fallback = lastNonFullscreenModeRef.current;
            saveUserViewerMode(userId, fallback);
            return fallback;
          }
          return prev;
        });
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, [isOpen, userId]);

  // Escape key: exits Tela cheia -> previous non-fullscreen mode; otherwise closes modal
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (dimensionMode === 'fullscreen') {
        e.preventDefault();
        e.stopPropagation();
        setDimensionMode(lastNonFullscreenModeRef.current);
      } else {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, dimensionMode, setDimensionMode, onClose]);

  return {
    dimensionMode,
    setDimensionMode,
    lastNonFullscreenMode: lastNonFullscreenModeRef.current,
  };
}

interface ViewerDimensionSelectorProps {
  mode: ViewerDimensionMode;
  onChange: (mode: ViewerDimensionMode) => void;
}

const DIMENSION_OPTIONS: {
  id: ViewerDimensionMode;
  label: string;
  shortLabel: string;
  title: string;
  Icon: React.ComponentType<{ size?: number; className?: string }>;
}[] = [
  { id: 'normal', label: 'Normal', shortLabel: 'Normal', title: 'Visualização Normal (centralizada)', Icon: Minimize2 },
  { id: 'ampliado', label: 'Ampliado', shortLabel: 'Ampliado', title: 'Visualização Ampliada (larga)', Icon: Monitor },
  { id: 'fullscreen', label: 'Tela cheia', shortLabel: 'Cheia', title: 'Tela cheia (sem distrações — ESC para sair)', Icon: Maximize2 },
];

export const ViewerDimensionSelector: React.FC<ViewerDimensionSelectorProps> = ({ mode, onChange }) => {
  return (
    <div
      role="group"
      aria-label="Dimensão do visualizador"
      className="inline-flex items-center bg-[#0b0e16] p-1 rounded-xl border border-white/15 gap-0.5 shadow-inner shrink-0"
    >
      {DIMENSION_OPTIONS.map(({ id, label, shortLabel, title, Icon }) => {
        const isActive = mode === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-pressed={isActive}
            title={title}
            className={`min-h-[36px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-syne font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 focus-visible:outline-offset-1 ${
              isActive
                ? 'bg-cyan-400 text-slate-950 font-black shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Icon size={13} />
            <span className="hidden sm:inline">{label}</span>
            <span className="sm:hidden">{shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
};
