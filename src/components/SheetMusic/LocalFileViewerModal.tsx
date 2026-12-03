import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Download,
  FileText,
  Music,
  Image as ImageIcon,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { LocalSheetFile, getFileFromLocalItem, formatBytes } from '../../services/localMusicFolder';
import { PdfScoreViewer, PdfFitMode, PdfScoreState } from './PdfScoreViewer';
import { useAuth } from '../../context/AuthContext';
import {
  useSheetViewerDimension,
  ViewerDimensionSelector,
  getViewerWrapperClass,
  getViewerCardClass,
} from './viewerDimensions';
import { ViewerToolsSidebar, ViewerYouTubeFloatingCard } from './ViewerSideTools';

// Match default YouTube video by filename keywords
function getInitialYouTubeUrl(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.includes('garota') || lower.includes('ipanema')) return 'https://www.youtube.com/watch?v=kYJ5oVbY-70';
  if (lower.includes('autumn') || lower.includes('leaves')) return 'https://www.youtube.com/watch?v=PPHtQn3LjbQ';
  if (lower.includes('asa branca')) return 'https://www.youtube.com/watch?v=kly60k3mQ1Y';
  if (lower.includes('sapateiro')) return 'https://www.youtube.com/watch?v=V9L7r94rXwM';
  if (lower.includes('carinhoso')) return 'https://www.youtube.com/watch?v=17XgG7o4v2c';
  if (lower.includes('desafinado')) return 'https://www.youtube.com/watch?v=x9q8mZqQc_M';
  if (lower.includes('georgia')) return 'https://www.youtube.com/watch?v=fRgWbmG1G5c';
  if (lower.includes('flauta') || lower.includes('bach')) return 'https://www.youtube.com/watch?v=0k_2Yx5CqF8';
  return 'https://www.youtube.com/watch?v=kYJ5oVbY-70';
}

interface LocalFileViewerModalProps {
  item: LocalSheetFile | null;
  isOpen: boolean;
  onClose: () => void;
}

const LocalFileViewerSession: React.FC<{ item: LocalSheetFile; onClose: () => void }> = ({
  item,
  onClose,
}) => {
  const { user } = useAuth();
  const modalCardRef = useRef<HTMLDivElement>(null);
  const { dimensionMode, setDimensionMode } = useSheetViewerDimension(
    true,
    user?.id,
    onClose,
    modalCardRef
  );

  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [fileBlob, setFileBlob] = useState<File | Blob | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Side Tools Panel & Overlays (closed by default to keep score reading unobstructed)
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [isYouTubeOpen, setIsYouTubeOpen] = useState<boolean>(false);
  const [youtubeUrl, setYoutubeUrl] = useState<string>(() => getInitialYouTubeUrl(item.name));
  const [isMetronomeOpen, setIsMetronomeOpen] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // Unified view controls (for PDF & Image)
  const [fitMode, setFitMode] = useState<PdfFitMode>('width');
  const [pdfScale, setPdfScale] = useState<number>(1.2);
  const [imageZoom, setImageZoom] = useState<number>(100);
  const [rotation, setRotation] = useState<number>(0);
  const [pageRequest, setPageRequest] = useState<{ page: number; seq: number } | null>(null);
  const [pdfState, setPdfState] = useState<PdfScoreState>({
    numPages: 0,
    currentPage: 1,
    effectiveScale: 1.0,
    loading: false,
    error: null,
  });

  useEffect(() => {
    setYoutubeUrl(getInitialYouTubeUrl(item.name));
  }, [item]);

  useEffect(() => {
    let activeUrl: string | null = null;
    let isCancelled = false;

    async function loadFile() {
      setLoading(true);
      setError(null);
      setTextContent(null);
      setFileBlob(null);
      setFitMode('width');
      setPdfScale(1.2);
      setImageZoom(100);
      setRotation(0);

      try {
        const file = await getFileFromLocalItem(item);
        if (!file) {
          throw new Error(
            'Não foi possível acessar os dados do arquivo local. Conceda permissão à pasta novamente.'
          );
        }

        if (isCancelled) return;
        setFileBlob(file);

        if (['txt', 'cifra', 'chordpro'].includes(item.extension)) {
          const text = await file.text();
          if (!isCancelled) setTextContent(text);
        } else {
          activeUrl = URL.createObjectURL(file);
          if (!isCancelled) setFileUrl(activeUrl);
        }
      } catch (err: any) {
        if (!isCancelled) {
          setError(err?.message || 'Erro ao carregar partitura local.');
        }
      } finally {
        if (!isCancelled) setLoading(false);
      }
    }

    loadFile();

    return () => {
      isCancelled = true;
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
      setFileUrl(null);
      setFileBlob(null);
    };
  }, [item]);

  const isPdf = item.extension === 'pdf';
  const isImage = ['jpg', 'jpeg', 'png', 'webp', 'svg', 'gif'].includes(item.extension);
  const isText = ['txt', 'cifra', 'chordpro'].includes(item.extension);
  const isNotation = ['mxl', 'xml', 'musicxml', 'mid', 'midi', 'gp', 'gp5', 'gpx'].includes(
    item.extension
  );

  const handleDownload = async () => {
    try {
      const file = fileBlob || (await getFileFromLocalItem(item));
      if (!file) return;
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.warn('Download error:', e);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const zoomPercent = isPdf
    ? Math.round((fitMode === 'custom' ? pdfScale : pdfState.effectiveScale || 1) * 100)
    : imageZoom;

  const handleZoomIn = () => {
    if (isPdf) {
      const base = fitMode === 'custom' ? pdfScale : pdfState.effectiveScale || 1;
      setFitMode('custom');
      setPdfScale(Math.min(3.0, Number((base + 0.15).toFixed(2))));
    } else if (isImage) {
      setImageZoom((z) => Math.min(300, z + 20));
    }
  };

  const handleZoomOut = () => {
    if (isPdf) {
      const base = fitMode === 'custom' ? pdfScale : pdfState.effectiveScale || 1;
      setFitMode('custom');
      setPdfScale(Math.max(0.4, Number((base - 0.15).toFixed(2))));
    } else if (isImage) {
      setImageZoom((z) => Math.max(40, z - 20));
    }
  };

  return (
    <div className={getViewerWrapperClass(dimensionMode)}>
      <div ref={modalCardRef} className={getViewerCardClass(dimensionMode)}>
        {/* Responsive Reader Header */}
        <header className="bg-[#0c101a] border-b border-white/10 px-2.5 sm:px-4 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shrink-0 tutti-viewer-no-print">
          <div className="flex items-center justify-between gap-2 min-w-0 sm:flex-1">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center shrink-0">
                {isPdf ? <FileText size={17} /> : isImage ? <ImageIcon size={17} /> : <Music size={17} />}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-syne font-bold text-sm sm:text-base text-white truncate">
                  {item.name}
                </h3>
                <p className="hidden sm:block text-[11px] text-slate-400 truncate">
                  Pasta Local: <span className="text-cyan-400 font-mono">{item.relativePath}</span> •{' '}
                  {formatBytes(item.size)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              title="Fechar visualizador (ESC)"
              aria-label="Fechar visualizador"
              className="sm:hidden min-w-[40px] min-h-[40px] rounded-xl bg-white/5 hover:bg-rose-500/25 hover:text-rose-300 text-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X size={19} />
            </button>
          </div>

          <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
            <ViewerDimensionSelector mode={dimensionMode} onChange={setDimensionMode} />

            <button
              type="button"
              onClick={onClose}
              title="Fechar visualizador (ESC)"
              aria-label="Fechar visualizador"
              className="hidden sm:flex min-w-[36px] min-h-[36px] rounded-xl bg-white/5 hover:bg-rose-500/25 hover:text-rose-300 text-slate-300 items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X size={19} />
            </button>
          </div>
        </header>

        {/* 2-Zone Body: Left Tools Rail + Full-Height Score Viewport */}
        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          <ViewerToolsSidebar
            isDesktopCollapsed={isDesktopSidebarCollapsed}
            onToggleDesktopCollapse={() => setIsDesktopSidebarCollapsed((c) => !c)}
            isMobileDrawerOpen={isMobileDrawerOpen}
            onCloseMobileDrawer={() => setIsMobileDrawerOpen(false)}
            isYouTubeOpen={isYouTubeOpen}
            onToggleYouTube={() => setIsYouTubeOpen((o) => !o)}
            isMetronomeOpen={isMetronomeOpen}
            onToggleMetronome={() => setIsMetronomeOpen((o) => !o)}
            canDownload={true}
            onDownload={handleDownload}
            downloadLabel="Baixar Arquivo"
            canPrint={true}
            onPrint={handlePrint}
            onShare={handleShare}
            copiedLink={copiedLink}
            showViewControls={isPdf || isImage}
            showPageControls={isPdf && pdfState.numPages > 0}
            currentPage={pdfState.currentPage}
            numPages={pdfState.numPages}
            onPageChange={(nextPage) =>
              setPageRequest((prev) => ({ page: nextPage, seq: (prev?.seq || 0) + 1 }))
            }
            zoomPercent={zoomPercent}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            fitMode={isPdf ? fitMode : undefined}
            onSelectFitMode={isPdf ? (m) => setFitMode(m) : undefined}
            onRotate={() => setRotation((r) => (r + 90) % 360)}
          />

          <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#232730] relative overflow-hidden">
            {loading && (
              <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-11 h-11 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
                <p className="text-xs text-slate-300">Carregando arquivo da pasta local...</p>
              </div>
            )}

            {!loading && error && (
              <div className="flex-1 flex items-center justify-center p-4">
                <div className="text-center max-w-md p-6 bg-[#131722] border border-rose-500/35 rounded-2xl space-y-3 shadow-2xl">
                  <AlertCircle size={36} className="text-rose-400 mx-auto" />
                  <h4 className="font-syne font-bold text-white text-base">
                    Não foi possível exibir
                  </h4>
                  <p className="text-xs text-rose-200">{error}</p>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Download size={14} /> Baixar Arquivo
                  </button>
                </div>
              </div>
            )}

            {!loading && !error && (
              <>
                {isPdf && (fileBlob || fileUrl) && (
                  <PdfScoreViewer
                    file={fileBlob}
                    fileUrl={fileBlob ? null : fileUrl}
                    title={item.name}
                    hideToolbar={true}
                    onDownload={handleDownload}
                    fitMode={fitMode}
                    onFitModeChange={setFitMode}
                    scale={pdfScale}
                    onScaleChange={setPdfScale}
                    rotation={rotation}
                    onRotationChange={setRotation}
                    pageRequest={pageRequest}
                    onStateChange={setPdfState}
                  />
                )}

                {isImage && fileUrl && (
                  <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-4 sm:p-6">
                    <img
                      src={fileUrl}
                      alt={item.name}
                      style={{
                        transform: `scale(${imageZoom / 100}) rotate(${rotation}deg)`,
                        transition: 'transform 0.15s ease',
                      }}
                      className="max-w-full max-h-full object-contain rounded-lg shadow-2xl origin-center bg-white"
                    />
                  </div>
                )}

                {isText && textContent !== null && (
                  <div className="flex-1 min-h-0 overflow-auto bg-[#0f131d] p-4 sm:p-8 text-left font-mono text-xs sm:text-sm leading-relaxed text-emerald-300 whitespace-pre-wrap break-words">
                    {textContent}
                  </div>
                )}

                {isNotation && (
                  <div className="flex-1 flex items-center justify-center p-4">
                    <div className="text-center max-w-lg p-6 sm:p-8 bg-[#131722] border border-cyan-500/30 rounded-3xl space-y-4 shadow-2xl">
                      <div className="w-14 h-14 rounded-2xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center mx-auto text-2xl font-bold">
                        🎼
                      </div>
                      <div>
                        <span className="px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 font-mono text-xs font-bold uppercase">
                          Notação Digital .{item.extension.toUpperCase()}
                        </span>
                        <h4 className="font-syne font-bold text-lg text-white mt-2">
                          {item.name}
                        </h4>
                        <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                          Arquivo de notação digital ({item.extension.toUpperCase()}). Exporte para abrir em MuseScore, Finale, Sibelius ou Guitar Pro.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleDownload}
                        className="w-full min-h-[44px] py-3 rounded-xl font-syne font-bold text-sm bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Download size={16} /> Baixar Arquivo de Notação
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {isYouTubeOpen && (
              <ViewerYouTubeFloatingCard
                title={item.name}
                youtubeUrl={youtubeUrl}
                onChangeUrl={setYoutubeUrl}
                onClose={() => setIsYouTubeOpen(false)}
              />
            )}

            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              aria-label="Abrir ferramentas da partitura"
              className="md:hidden fixed bottom-4 right-4 z-30 min-w-[48px] min-h-[48px] px-3.5 rounded-2xl bg-[#101522]/95 backdrop-blur-md border border-cyan-400/50 text-cyan-300 shadow-[0_8px_28px_rgba(0,0,0,0.65)] flex items-center gap-2 font-syne font-bold text-xs cursor-pointer mb-[env(safe-area-inset-bottom)] active:scale-95 transition-transform tutti-viewer-no-print"
            >
              <SlidersHorizontal size={17} />
              <span>Ferramentas</span>
            </button>
          </main>
        </div>
      </div>
    </div>
  );
};

export const LocalFileViewerModal: React.FC<LocalFileViewerModalProps> = ({
  item,
  isOpen,
  onClose,
}) => {
  if (!isOpen || !item) return null;
  return <LocalFileViewerSession item={item} onClose={onClose} />;
};
