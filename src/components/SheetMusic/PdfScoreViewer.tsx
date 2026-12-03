import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Maximize2,
  Minimize2,
  Download,
  ExternalLink,
  AlertCircle,
  RefreshCw,
  Scan,
  MoveHorizontal,
} from 'lucide-react';

// Initialize PDF.js worker once
if (typeof window !== 'undefined') {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  } catch {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version || '4.10.38'}/pdf.worker.min.mjs`;
  }
}

export type PdfFitMode = 'width' | 'page' | 'custom';

export interface PdfScoreState {
  numPages: number;
  currentPage: number;
  effectiveScale: number;
  loading: boolean;
  error: string | null;
}

export interface PdfScoreViewerProps {
  file?: File | Blob | null;
  fileUrl?: string | null;
  title: string;
  onDownload?: () => void;
  externalFullscreen?: boolean;
  onToggleExternalFullscreen?: () => void;
  hideInternalFullscreen?: boolean;
  /** Hide top/bottom internal bars when hosted inside unified reader layout */
  hideToolbar?: boolean;
  /** Protected paid score flag (prevents signed URL exposure / new-tab leak) */
  isProtected?: boolean;
  /** Optional controlled view props driven by left sidebar */
  fitMode?: PdfFitMode;
  onFitModeChange?: (mode: PdfFitMode) => void;
  scale?: number;
  onScaleChange?: (scale: number) => void;
  rotation?: number;
  onRotationChange?: (rotation: number) => void;
  /** Incrementing request object to scroll smoothly to a specific page */
  pageRequest?: { page: number; seq: number } | null;
  /** Optional handler to obtain a fresh temporary PDF URL if signed URL expires */
  onRefreshUrl?: () => Promise<string | null | void>;
  onStateChange?: (state: PdfScoreState) => void;
}

function getTouchDistance(touches: React.TouchList): number {
  if (touches.length < 2) return 0;
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

export const PdfScoreViewer: React.FC<PdfScoreViewerProps> = ({
  file,
  fileUrl,
  title,
  onDownload,
  externalFullscreen,
  onToggleExternalFullscreen,
  hideInternalFullscreen = false,
  hideToolbar = false,
  isProtected = false,
  fitMode: controlledFitMode,
  onFitModeChange,
  scale: controlledScale,
  onScaleChange,
  rotation: controlledRotation,
  onRotationChange,
  pageRequest,
  onRefreshUrl,
  onStateChange,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollViewportRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef<Record<number, HTMLCanvasElement | null>>({});
  const pageWrapperRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const activeRenderTasksRef = useRef<Record<number, any>>({});
  const loadedDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [refreshingUrl, setRefreshingUrl] = useState<boolean>(false);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [internalFitMode, setInternalFitMode] = useState<PdfFitMode>('width');
  const [internalScale, setInternalScale] = useState<number>(1.2);
  const [internalRotation, setInternalRotation] = useState<number>(0);

  const fitMode = controlledFitMode ?? internalFitMode;
  const scale = controlledScale ?? internalScale;
  const rotation = controlledRotation ?? internalRotation;

  const setFitMode = useCallback(
    (next: PdfFitMode) => {
      if (onFitModeChange) onFitModeChange(next);
      else setInternalFitMode(next);
    },
    [onFitModeChange]
  );

  const setScale = useCallback(
    (nextOrUpdater: number | ((prev: number) => number)) => {
      const next =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(scale) : nextOrUpdater;
      const clamped = Math.min(3.0, Math.max(0.4, Number(next.toFixed(2))));
      if (onScaleChange) onScaleChange(clamped);
      else setInternalScale(clamped);
    },
    [onScaleChange, scale]
  );

  const setRotation = useCallback(
    (nextOrUpdater: number | ((prev: number) => number)) => {
      const next =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(rotation) : nextOrUpdater;
      const normalized = ((next % 360) + 360) % 360;
      if (onRotationChange) onRotationChange(normalized);
      else setInternalRotation(normalized);
    },
    [onRotationChange, rotation]
  );

  const [effectiveScale, setEffectiveScale] = useState<number>(1.0);
  const [loading, setLoading] = useState<boolean>(true);
  const [rendering, setRendering] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [useNativeFallback, setUseNativeFallback] = useState<boolean>(false);
  const [isStandaloneFullscreen, setIsStandaloneFullscreen] = useState<boolean>(false);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  // Pinch-to-zoom state
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(1);
  const [pinchLiveScaleRatio, setPinchLiveScaleRatio] = useState<number>(1);

  // Sync state up to host (for Left Sidebar controls)
  useEffect(() => {
    onStateChange?.({
      numPages,
      currentPage,
      effectiveScale,
      loading,
      error,
    });
  }, [numPages, currentPage, effectiveScale, loading, error, onStateChange]);

  // Cancel any pending PDF.js render tasks
  const cancelAllRenderTasks = useCallback(() => {
    Object.values(activeRenderTasksRef.current).forEach((task) => {
      try {
        task?.cancel?.();
      } catch {
        // Ignore cancellation
      }
    });
    activeRenderTasksRef.current = {};
  }, []);

  // 1. Load PDF document (clean up previous worker instance cleanly)
  useEffect(() => {
    let isCancelled = false;

    async function loadPdf() {
      cancelAllRenderTasks();
      setUseNativeFallback(false);

      if (loadedDocRef.current) {
        try {
          loadedDocRef.current.destroy?.().catch?.(() => {});
        } catch {
          // Ignore destroy errors
        }
        loadedDocRef.current = null;
      }

      if (!file && !fileUrl) {
        setLoading(false);
        setError(null);
        setPdfDoc(null);
        setNumPages(0);
        setCurrentPage(1);
        return;
      }

      setLoading(true);
      setError(null);
      setCurrentPage(1);

      try {
        let docSource: any = null;
        if (file) {
          const arrayBuffer = await file.arrayBuffer();
          docSource = { data: new Uint8Array(arrayBuffer), isEvalSupported: false };
        } else if (fileUrl) {
          docSource = { url: fileUrl, withCredentials: false, isEvalSupported: false };
        }

        const loadingTask = pdfjsLib.getDocument(docSource);
        const doc = await loadingTask.promise;

        if (isCancelled) {
          doc.destroy?.().catch?.(() => {});
          return;
        }

        loadedDocRef.current = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
      } catch (err: any) {
        if (isCancelled) return;
        // Never leak signed URLs in console logs
        console.warn('PDF.js: falha ao carregar documento para renderização direta.');

        const statusCode = Number(err?.status || 0);
        const isAuthOrExpired =
          statusCode === 400 ||
          statusCode === 401 ||
          statusCode === 403 ||
          err?.name === 'UnexpectedResponseException';

        // Fallback to browser native PDF plugin for non-auth external free PDFs if CORS blocks XHR
        if (!file && fileUrl && !isProtected && !isAuthOrExpired && /^https?:\/\//i.test(fileUrl)) {
          setUseNativeFallback(true);
          setError(null);
        } else if (err?.name === 'InvalidPDFException') {
          setError('O arquivo selecionado não é um PDF válido ou está corrompido.');
        } else if (isAuthOrExpired) {
          setError(
            'O link temporário desta partitura expirou ou perdeu autorização. Clique em "Recarregar link do PDF" para continuar lendo.'
          );
        } else {
          setError('Não foi possível renderizar esta partitura em PDF neste momento.');
        }
      } finally {
        if (!isCancelled) setLoading(false);
      }
    }

    loadPdf();

    return () => {
      isCancelled = true;
      cancelAllRenderTasks();
      if (loadedDocRef.current) {
        try {
          loadedDocRef.current.destroy?.().catch?.(() => {});
        } catch {
          // Ignore cleanup failure
        }
        loadedDocRef.current = null;
      }
    };
  }, [file, fileUrl, isProtected, reloadNonce, cancelAllRenderTasks]);

  const handleRefreshUrlClick = async () => {
    if (refreshingUrl) return;
    if (!onRefreshUrl) {
      setReloadNonce((n) => n + 1);
      return;
    }
    setRefreshingUrl(true);
    try {
      await onRefreshUrl();
      setReloadNonce((n) => n + 1);
    } catch (err: any) {
      setError(err?.message || 'Não foi possível renovar o link deste PDF.');
    } finally {
      setRefreshingUrl(false);
    }
  };

  // 2. Track container dimensions smoothly (for fit-width / fit-page & orientation changes)
  useEffect(() => {
    const el = scrollViewportRef.current;
    if (!el) return;

    const updateSize = () => {
      setViewportSize((prev) => {
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (Math.abs(prev.width - w) <= 2 && Math.abs(prev.height - h) <= 2) {
          return prev;
        }
        return { width: w, height: h };
      });
    };

    updateSize();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateSize();
      });
      resizeObserver.observe(el);
    }

    window.addEventListener('resize', updateSize);
    window.addEventListener('orientationchange', updateSize);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('orientationchange', updateSize);
    };
  }, []);

  // 3. Render ALL pages vertically with high-DPI support
  useEffect(() => {
    if (!pdfDoc || numPages < 1 || useNativeFallback) return;

    let isCancelled = false;
    cancelAllRenderTasks();

    async function renderPages() {
      setRendering(true);

      try {
        const containerW = viewportSize.width || scrollViewportRef.current?.clientWidth || 800;
        const containerH = viewportSize.height || scrollViewportRef.current?.clientHeight || 600;
        const horizPad = containerW < 640 ? 16 : 48;
        const vertPad = containerW < 640 ? 20 : 40;
        const availW = Math.max(240, containerW - horizPad);
        const availH = Math.max(240, containerH - vertPad);

        const pixelRatio = Math.min(2.5, window.devicePixelRatio || 1);

        // Compute common scale on page 1 so multi-page width/aspect looks cohesive
        const firstPage = await pdfDoc!.getPage(1);
        if (isCancelled) return;
        const baseVp1 = firstPage.getViewport({ scale: 1, rotation });

        let computedScale = scale;
        if (fitMode === 'width' && baseVp1.width > 0) {
          computedScale = Math.min(2.6, Math.max(0.4, availW / baseVp1.width));
        } else if (fitMode === 'page' && baseVp1.width > 0 && baseVp1.height > 0) {
          const wScale = availW / baseVp1.width;
          const hScale = availH / baseVp1.height;
          computedScale = Math.min(2.6, Math.max(0.35, Math.min(wScale, hScale)));
        }

        if (!isCancelled) {
          setEffectiveScale(Number(computedScale.toFixed(3)));
        }

        for (let pageNum = 1; pageNum <= numPages; pageNum++) {
          if (isCancelled) break;

          const page = pageNum === 1 ? firstPage : await pdfDoc!.getPage(pageNum);
          if (isCancelled) break;

          const canvas = canvasRefs.current[pageNum];
          if (!canvas) continue;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          // Adjust individual page if fitMode==='width' and page has mixed orientations
          const unscaledVp = page.getViewport({ scale: 1, rotation });
          let pageScale = computedScale;
          if (fitMode === 'width' && unscaledVp.width > 0) {
            pageScale = Math.min(2.6, Math.max(0.4, availW / unscaledVp.width));
          } else if (fitMode === 'page' && unscaledVp.width > 0 && unscaledVp.height > 0) {
            pageScale = Math.min(
              2.6,
              Math.max(0.35, Math.min(availW / unscaledVp.width, availH / unscaledVp.height))
            );
          }

          const viewport = page.getViewport({ scale: pageScale, rotation });
          const targetW = Math.max(1, Math.floor(viewport.width));
          const targetH = Math.max(1, Math.floor(viewport.height));

          canvas.width = Math.max(1, Math.floor(viewport.width * pixelRatio));
          canvas.height = Math.max(1, Math.floor(viewport.height * pixelRatio));
          canvas.style.width = `${targetW}px`;
          canvas.style.height = `${targetH}px`;

          ctx.save();
          ctx.scale(pixelRatio, pixelRatio);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, viewport.width, viewport.height);

          const renderTask = page.render({
            canvasContext: ctx,
            viewport,
          });
          activeRenderTasksRef.current[pageNum] = renderTask;

          try {
            await renderTask.promise;
          } catch (err: any) {
            if (err?.name !== 'RenderingCancelledException') {
              console.warn('PDF.js render warning on page', pageNum);
            }
          } finally {
            ctx.restore();
            delete activeRenderTasksRef.current[pageNum];
          }
        }
      } finally {
        if (!isCancelled) {
          setRendering(false);
        }
      }
    }

    const timer = window.setTimeout(renderPages, 25);
    return () => {
      isCancelled = true;
      window.clearTimeout(timer);
      cancelAllRenderTasks();
    };
  }, [pdfDoc, numPages, fitMode, scale, rotation, viewportSize, useNativeFallback, cancelAllRenderTasks]);

  // 4. Track active visible page on vertical scroll
  const handleViewportScroll = useCallback(() => {
    const container = scrollViewportRef.current;
    if (!container || numPages <= 1) return;

    const containerRect = container.getBoundingClientRect();
    const targetY = containerRect.top + containerRect.height * 0.35;

    let closestPage = 1;
    let closestDist = Infinity;

    for (let p = 1; p <= numPages; p++) {
      const el = pageWrapperRefs.current[p];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      // If viewport focal point is inside this page, pick immediately
      if (targetY >= rect.top && targetY <= rect.bottom) {
        closestPage = p;
        break;
      }
      const center = (rect.top + rect.bottom) / 2;
      const dist = Math.abs(center - targetY);
      if (dist < closestDist) {
        closestDist = dist;
        closestPage = p;
      }
    }

    setCurrentPage((prev) => (prev !== closestPage ? closestPage : prev));
  }, [numPages]);

  // 5. Scroll smoothly to a requested page
  const scrollToPage = useCallback(
    (target: number) => {
      const safePage = Math.min(Math.max(1, target), Math.max(1, numPages));
      setCurrentPage(safePage);
      const wrapper = pageWrapperRefs.current[safePage];
      if (wrapper) {
        wrapper.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [numPages]
  );

  useEffect(() => {
    if (pageRequest && numPages > 0) {
      scrollToPage(pageRequest.page);
    }
  }, [pageRequest, numPages, scrollToPage]);

  // 6. Keyboard shortcuts inside reader (+ / - zoom, PageUp/PageDown/Arrows)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'PageUp') {
        e.preventDefault();
        scrollToPage(currentPage - 1);
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        scrollToPage(currentPage + 1);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        const base = fitMode === 'custom' ? scale : effectiveScale;
        setFitMode('custom');
        setScale(base + 0.15);
      } else if (e.key === '-') {
        e.preventDefault();
        const base = fitMode === 'custom' ? scale : effectiveScale;
        setFitMode('custom');
        setScale(base - 0.15);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentPage, fitMode, scale, effectiveScale, setFitMode, setScale, scrollToPage]);

  // 7. Mobile pinch-to-zoom touch handlers
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      pinchStartDistRef.current = getTouchDistance(e.touches);
      pinchStartScaleRef.current = fitMode === 'custom' ? scale : effectiveScale;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDistRef.current && pinchStartDistRef.current > 0) {
      const dist = getTouchDistance(e.touches);
      const ratio = Math.min(2.5, Math.max(0.5, dist / pinchStartDistRef.current));
      setPinchLiveScaleRatio(ratio);
    }
  };

  const handleTouchEnd = () => {
    if (pinchStartDistRef.current !== null) {
      const nextScale = Math.min(3.0, Math.max(0.4, pinchStartScaleRef.current * pinchLiveScaleRatio));
      if (Math.abs(pinchLiveScaleRatio - 1) > 0.04) {
        setFitMode('custom');
        setScale(nextScale);
      }
      pinchStartDistRef.current = null;
      setPinchLiveScaleRatio(1);
    }
  };

  const handleZoomOut = () => {
    const base = fitMode === 'custom' ? scale : effectiveScale;
    setFitMode('custom');
    setScale(base - 0.15);
  };

  const handleZoomIn = () => {
    const base = fitMode === 'custom' ? scale : effectiveScale;
    setFitMode('custom');
    setScale(base + 0.15);
  };

  const handleOpenInNewTab = () => {
    if (isProtected) return;
    if (fileUrl) {
      window.open(fileUrl, '_blank', 'noopener,noreferrer');
    } else if (file) {
      const url = URL.createObjectURL(file);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  };

  return (
    <div
      ref={rootRef}
      className={`w-full h-full flex flex-col bg-[#222630] overflow-hidden ${
        isStandaloneFullscreen ? 'fixed inset-0 z-50 rounded-none' : ''
      }`}
    >
      {/* Optional compact standalone toolbar (hidden when embedded in unified sidebar reader) */}
      {!hideToolbar && (
        <div className="bg-[#121622] px-3 sm:px-5 py-2 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs select-none shrink-0 tutti-viewer-no-print">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollToPage(currentPage - 1)}
              disabled={currentPage <= 1 || loading}
              title="Página anterior"
              className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-white transition-colors flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-2 font-mono text-slate-200 font-semibold whitespace-nowrap">
              {currentPage} / {numPages || 1}
            </span>
            <button
              type="button"
              onClick={() => scrollToPage(currentPage + 1)}
              disabled={currentPage >= numPages || loading}
              title="Próxima página"
              className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-white transition-colors flex items-center justify-center cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center bg-[#0b0e16] p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={handleZoomOut}
                title="Diminuir zoom (-)"
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
              >
                <ZoomOut size={15} />
              </button>
              <span className="px-2 text-[11px] font-mono font-bold text-cyan-300 whitespace-nowrap">
                {Math.round((fitMode === 'custom' ? scale : effectiveScale) * 100)}%
              </span>
              <button
                type="button"
                onClick={handleZoomIn}
                title="Aumentar zoom (+)"
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
              >
                <ZoomIn size={15} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setFitMode('width')}
              title="Ajustar à largura"
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                fitMode === 'width' ? 'bg-cyan-400 text-slate-950' : 'bg-[#0b0e16] text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              <MoveHorizontal size={14} />
            </button>
            <button
              type="button"
              onClick={() => setFitMode('page')}
              title="Ajustar à página"
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                fitMode === 'page' ? 'bg-cyan-400 text-slate-950' : 'bg-[#0b0e16] text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              <Scan size={14} />
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => r + 90)}
              title="Girar 90°"
              className="p-2 rounded-lg bg-[#0b0e16] hover:bg-white/10 text-slate-300 border border-white/10 transition-colors cursor-pointer"
            >
              <RotateCw size={14} />
            </button>

            {!hideInternalFullscreen && (
              <button
                type="button"
                onClick={() => {
                  if (onToggleExternalFullscreen) onToggleExternalFullscreen();
                  else setIsStandaloneFullscreen((prev) => !prev);
                }}
                title="Alternar tela cheia"
                className="p-2 rounded-lg bg-[#0b0e16] hover:bg-white/10 text-slate-300 border border-white/10 transition-colors cursor-pointer"
              >
                {(onToggleExternalFullscreen ? externalFullscreen : isStandaloneFullscreen) ? (
                  <Minimize2 size={14} />
                ) : (
                  <Maximize2 size={14} />
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Neutral Music Stand PDF Scroll Viewport */}
      <div
        ref={scrollViewportRef}
        onScroll={handleViewportScroll}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onContextMenu={isProtected ? (e) => e.preventDefault() : undefined}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-auto bg-[#232730] px-2 sm:px-6 py-3 sm:py-6 relative select-none"
      >
        {loading && (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-11 h-11 rounded-full border-3 border-cyan-400 border-t-transparent animate-spin" />
            <div className="text-white font-syne font-bold text-sm">
              Preparando partitura em alta definição...
            </div>
            <p className="text-xs text-slate-300">Otimizando páginas para leitura musical</p>
          </div>
        )}

        {!loading && error && (
          <div className="h-full min-h-[260px] flex items-center justify-center p-4">
            <div className="text-center max-w-md p-6 bg-[#131722] border border-rose-500/35 rounded-2xl space-y-3 shadow-2xl">
              <AlertCircle size={36} className="text-rose-400 mx-auto" />
              <h4 className="font-syne font-bold text-white text-base">
                Não foi possível exibir esta partitura
              </h4>
              <p className="text-xs text-rose-200 leading-relaxed">{error}</p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {!file && fileUrl && (
                  <button
                    type="button"
                    onClick={handleRefreshUrlClick}
                    disabled={refreshingUrl}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 text-slate-950 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <RefreshCw size={14} className={refreshingUrl ? 'animate-spin' : ''} />
                    <span>{refreshingUrl ? 'Renovando acesso...' : 'Recarregar link do PDF'}</span>
                  </button>
                )}
                {!isProtected && fileUrl && (
                  <button
                    type="button"
                    onClick={handleOpenInNewTab}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ExternalLink size={14} /> Abrir em Nova Aba
                  </button>
                )}
                {onDownload && !isProtected && (
                  <button
                    type="button"
                    onClick={onDownload}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-cyan-400 text-slate-950 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Download size={14} /> Baixar PDF
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Native fallback for CORS-restricted external free PDFs */}
        {!loading && !error && useNativeFallback && fileUrl && !isProtected && (
          <div className="w-full h-full min-h-[480px] flex flex-col">
            <object
              data={`${fileUrl}#toolbar=0&navpanes=0`}
              type="application/pdf"
              className="w-full flex-1 min-h-[500px] rounded-xl bg-white shadow-2xl"
              title={title}
            >
              <iframe
                src={fileUrl}
                title={title}
                className="w-full flex-1 min-h-[500px] rounded-xl bg-white border-0"
              />
            </object>
          </div>
        )}

        {/* Stacked Vertical Multi-Page Score Canvases */}
        {!loading && !error && !useNativeFallback && numPages > 0 && (
          <div
            className="flex flex-col items-center gap-4 sm:gap-6 mx-auto w-fit min-w-full pb-8"
            style={{
              transform: pinchLiveScaleRatio !== 1 ? `scale(${pinchLiveScaleRatio})` : undefined,
              transformOrigin: 'top center',
            }}
          >
            {Array.from({ length: numPages }, (_, idx) => {
              const pageNum = idx + 1;
              return (
                <div
                  key={pageNum}
                  ref={(el) => {
                    pageWrapperRefs.current[pageNum] = el;
                  }}
                  data-page-number={pageNum}
                  className="relative flex flex-col items-center"
                >
                  <canvas
                    ref={(el) => {
                      canvasRefs.current[pageNum] = el;
                    }}
                    className="block rounded-md sm:rounded-lg shadow-[0_14px_38px_rgba(0,0,0,0.48)] bg-white"
                  />
                  {numPages > 1 && (
                    <div className="mt-1.5 text-[10px] font-mono text-slate-300/80 select-none tutti-viewer-no-print">
                      Página {pageNum} de {numPages}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Discrete updating indicator */}
        {rendering && !loading && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none bg-[#0f141e]/90 backdrop-blur-sm text-cyan-300 px-3 py-1.5 rounded-xl border border-cyan-500/30 text-[11px] font-mono font-bold flex items-center gap-2 shadow-lg tutti-viewer-no-print">
            <RefreshCw size={12} className="animate-spin" />
            <span>Ajustando nitidez...</span>
          </div>
        )}
      </div>
    </div>
  );
};
