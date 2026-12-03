import React, { useState, useEffect, useRef } from 'react';
import {
  Video,
  Activity,
  Download,
  Printer,
  Share2,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  X,
  Upload,
  Lock,
  Check,
  ExternalLink,
  Play,
  Square,
  Plus,
  Minus,
  MoveHorizontal,
  Scan,
} from 'lucide-react';
import { audioEngine } from '../../services/audioEngine';
import { TIME_SIGNATURES, TimeSignatureOption } from '../AudioTools/MetronomeModal';
import type { PdfFitMode } from './PdfScoreViewer';

export function getYouTubeEmbedUrl(url: string): string | null {
  if (!url) return null;
  const match = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|shorts\/|watch\?v=|watch\?.+&v=))([\w-]{11})/
  );
  return match ? `https://www.youtube-nocookie.com/embed/${match[1]}?rel=0` : null;
}

interface InlineMetronomeDeckProps {
  initialBpm?: number;
  initialTimeSignature?: string;
  onClose: () => void;
}

/**
 * Compact metronome mounted only while active inside the viewer,
 * directly reusing Tutti's shared audioEngine.playClick and TIME_SIGNATURES.
 */
export const InlineMetronomeDeck: React.FC<InlineMetronomeDeckProps> = ({
  initialBpm = 100,
  initialTimeSignature,
  onClose,
}) => {
  const [bpm, setBpm] = useState<number>(() =>
    Math.min(260, Math.max(30, Math.round(initialBpm || 100)))
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentBeat, setCurrentBeat] = useState<number>(0);
  const [selectedSig, setSelectedSig] = useState<TimeSignatureOption>(() => {
    const found = TIME_SIGNATURES.find((s) => s.id === initialTimeSignature);
    return found || TIME_SIGNATURES[2]; // 4/4 fallback
  });

  const timerRef = useRef<number | null>(null);
  const tapTimesRef = useRef<number[]>([]);

  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current) clearInterval(timerRef.current);
      setCurrentBeat(0);
      return;
    }

    const intervalMs = (60 / bpm) * 1000;
    let beatCounter = 0;

    audioEngine.playClick(selectedSig.primaryAccents.includes(1));
    setCurrentBeat(1);

    timerRef.current = window.setInterval(() => {
      beatCounter = (beatCounter + 1) % selectedSig.beats;
      const beatNum = beatCounter + 1;
      audioEngine.playClick(selectedSig.primaryAccents.includes(beatNum));
      setCurrentBeat(beatNum);
    }, intervalMs);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, bpm, selectedSig]);

  const handleTap = () => {
    const now = performance.now();
    const taps = tapTimesRef.current;
    taps.push(now);
    if (taps.length > 4) taps.shift();
    if (taps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < taps.length; i++) sum += taps[i] - taps[i - 1];
      const nextBpm = Math.round(60000 / (sum / (taps.length - 1)));
      if (nextBpm >= 30 && nextBpm <= 260) setBpm(nextBpm);
    }
  };

  return (
    <div className="bg-[#0b0f18] border border-cyan-500/30 rounded-2xl p-3 space-y-2.5 shadow-xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-syne font-bold text-white">
          <Activity size={14} className="text-cyan-400" />
          <span>Metrônomo</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setIsPlaying(false);
            onClose();
          }}
          aria-label="Fechar metrônomo"
          className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      {/* BPM Counter & Step Controls */}
      <div className="flex items-center justify-between gap-2 bg-[#121725] p-2 rounded-xl border border-white/10">
        <button
          type="button"
          onClick={() => setBpm((b) => Math.max(30, b - 2))}
          aria-label="Diminuir andamento"
          className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
        >
          <Minus size={14} />
        </button>
        <div className="text-center">
          <div className="text-xl font-syne font-black text-cyan-300 leading-none">{bpm}</div>
          <div className="text-[9px] uppercase tracking-wider text-slate-400 font-bold mt-0.5">
            BPM
          </div>
        </div>
        <button
          type="button"
          onClick={() => setBpm((b) => Math.min(260, b + 2))}
          aria-label="Aumentar andamento"
          className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
        >
          <Plus size={14} />
        </button>
      </div>

      <input
        type="range"
        min={30}
        max={260}
        value={bpm}
        onChange={(e) => setBpm(Number(e.target.value))}
        aria-label="Andamento em BPM"
        className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
      />

      {/* Beat pulse visualizer */}
      <div className="flex items-center justify-center gap-1.5 py-1">
        {Array.from({ length: Math.min(selectedSig.beats, 8) }).map((_, i) => {
          const beatNum = i + 1;
          const active = isPlaying && currentBeat === beatNum;
          const isPrimary = selectedSig.primaryAccents.includes(beatNum);
          return (
            <span
              key={beatNum}
              className={`w-2.5 h-2.5 rounded-full transition-all duration-75 ${
                active
                  ? isPrimary
                    ? 'bg-emerald-400 scale-125 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                    : 'bg-cyan-400 scale-110'
                  : 'bg-white/15'
              }`}
            />
          );
        })}
      </div>

      {/* Quick Signatures & Tap */}
      <div className="grid grid-cols-4 gap-1">
        {['2/4', '3/4', '4/4', '6/8'].map((id) => {
          const sig = TIME_SIGNATURES.find((s) => s.id === id);
          if (!sig) return null;
          const active = selectedSig.id === sig.id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSelectedSig(sig);
                setCurrentBeat(0);
              }}
              className={`py-1 rounded-lg text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                active
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                  : 'bg-[#121725] text-slate-300 border-white/10 hover:bg-white/10'
              }`}
            >
              {sig.name}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleTap}
          className="px-2.5 min-h-[38px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-[11px] font-bold border border-white/10 cursor-pointer shrink-0"
        >
          Tap
        </button>
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          className={`flex-1 min-h-[38px] rounded-xl font-syne font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            isPlaying
              ? 'bg-rose-500 hover:bg-rose-600 text-white'
              : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
          }`}
        >
          {isPlaying ? (
            <>
              <Square size={12} fill="currentColor" /> Parar
            </>
          ) : (
            <>
              <Play size={12} fill="currentColor" /> Iniciar
            </>
          )}
        </button>
      </div>
    </div>
  );
};

interface ViewerYouTubeFloatingCardProps {
  title: string;
  youtubeUrl: string;
  onChangeUrl: (nextUrl: string) => void;
  onClose: () => void;
}

/**
 * Non-intrusive floating YouTube overlay card: never pushes PDF vertically.
 */
export const ViewerYouTubeFloatingCard: React.FC<ViewerYouTubeFloatingCardProps> = ({
  title,
  youtubeUrl,
  onChangeUrl,
  onClose,
}) => {
  const embedUrl = getYouTubeEmbedUrl(youtubeUrl);

  return (
    <div
      role="dialog"
      aria-label="Player YouTube Play-Along"
      className="fixed md:absolute bottom-20 md:bottom-4 right-3 sm:right-4 z-30 w-[calc(100vw-24px)] max-w-[330px] bg-[#0e121c]/95 backdrop-blur-md border border-white/20 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-3 tutti-viewer-no-print"
    >
      <div className="px-3 py-2 bg-[#0a0d14] border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Video size={14} className="text-red-400 shrink-0" />
          <span className="font-syne font-bold text-xs text-white truncate">
            YouTube Play-Along
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {youtubeUrl && (
            <a
              href={youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Abrir no YouTube"
              className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-cyan-300 flex items-center justify-center"
            >
              <ExternalLink size={13} />
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar player do YouTube"
            className="w-7 h-7 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 flex items-center justify-center cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="p-2.5 space-y-2">
        <div className="w-full aspect-video rounded-xl overflow-hidden bg-black border border-white/10">
          {embedUrl ? (
            <iframe
              src={embedUrl}
              title={`YouTube Play-Along: ${title}`}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-[11px] text-slate-400 space-y-1">
              <Video size={22} className="text-red-400" />
              <span className="font-semibold text-white">Cole um link do YouTube abaixo</span>
            </div>
          )}
        </div>

        <input
          type="url"
          value={youtubeUrl}
          onChange={(e) => onChangeUrl(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=..."
          aria-label="Link do vídeo no YouTube"
          className="w-full bg-[#131826] text-white border border-white/15 rounded-xl px-2.5 py-2 text-xs outline-none focus:border-cyan-400"
        />
      </div>
    </div>
  );
};

export interface ViewerToolsSidebarProps {
  /** Desktop collapsed state */
  isDesktopCollapsed: boolean;
  onToggleDesktopCollapse: () => void;
  /** Mobile drawer open state */
  isMobileDrawerOpen: boolean;
  onCloseMobileDrawer: () => void;

  /** YouTube controls */
  isYouTubeOpen: boolean;
  onToggleYouTube: () => void;

  /** Metronome controls */
  isMetronomeOpen: boolean;
  onToggleMetronome: () => void;
  initialBpm?: number;
  initialTimeSignature?: string;

  /** Actions & Permissions */
  canDownload: boolean;
  onDownload: () => void;
  downloadLabel?: string;
  canPrint: boolean;
  onPrint: () => void;
  onShare?: () => void;
  copiedLink?: boolean;
  onUploadLocalPdf?: () => void;
  hasLocalPdfOption?: boolean;
  hasPdfLoaded?: boolean;

  /** View adjustment controls */
  showViewControls: boolean;
  showPageControls?: boolean;
  currentPage?: number;
  numPages?: number;
  onPageChange?: (nextPage: number) => void;
  zoomPercent: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  fitMode?: PdfFitMode;
  onSelectFitMode?: (mode: PdfFitMode) => void;
  onRotate: () => void;
}

export const ViewerToolsSidebar: React.FC<ViewerToolsSidebarProps> = ({
  isDesktopCollapsed,
  onToggleDesktopCollapse,
  isMobileDrawerOpen,
  onCloseMobileDrawer,
  isYouTubeOpen,
  onToggleYouTube,
  isMetronomeOpen,
  onToggleMetronome,
  initialBpm,
  initialTimeSignature,
  canDownload,
  onDownload,
  downloadLabel = 'Baixar PDF',
  canPrint,
  onPrint,
  onShare,
  copiedLink = false,
  onUploadLocalPdf,
  hasLocalPdfOption = false,
  hasPdfLoaded = false,
  showViewControls,
  showPageControls = false,
  currentPage = 1,
  numPages = 1,
  onPageChange,
  zoomPercent,
  onZoomIn,
  onZoomOut,
  fitMode,
  onSelectFitMode,
  onRotate,
}) => {
  const renderPanelContent = (isMobileOverlay: boolean) => (
    <div className="flex flex-col h-full bg-[#10141f] text-slate-100 select-none">
      {/* Sidebar Header */}
      <div className="px-3.5 py-3 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal size={15} className="text-cyan-400 shrink-0" />
          <span className="font-syne font-bold text-xs uppercase tracking-wider text-slate-200 truncate">
            Ferramentas
          </span>
        </div>
        {isMobileOverlay ? (
          <button
            type="button"
            onClick={onCloseMobileDrawer}
            aria-label="Fechar ferramentas"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X size={18} />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleDesktopCollapse}
            title="Recolher painel lateral"
            aria-label="Recolher painel lateral"
            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <PanelLeftClose size={16} />
          </button>
        )}
      </div>

      {/* Scrollable Tools List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {/* 1. YouTube */}
        <button
          type="button"
          onClick={() => {
            onToggleYouTube();
            if (isMobileOverlay) onCloseMobileDrawer();
          }}
          aria-pressed={isYouTubeOpen}
          className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl font-syne font-bold text-xs flex items-center justify-between gap-2 border transition-all cursor-pointer ${
            isYouTubeOpen
              ? 'bg-red-500 text-white border-red-400 shadow-md shadow-red-500/20'
              : 'bg-[#171c2b] hover:bg-[#1e2538] text-slate-100 border-white/10'
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Video size={16} className={isYouTubeOpen ? 'text-white shrink-0' : 'text-red-400 shrink-0'} />
            <span className="truncate">YouTube</span>
          </span>
          <span className="text-[10px] font-mono opacity-80 shrink-0">
            {isYouTubeOpen ? 'Ativo' : 'Abrir'}
          </span>
        </button>

        {/* 2. Metrônomo */}
        <button
          type="button"
          onClick={onToggleMetronome}
          aria-pressed={isMetronomeOpen}
          className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl font-syne font-bold text-xs flex items-center justify-between gap-2 border transition-all cursor-pointer ${
            isMetronomeOpen
              ? 'bg-cyan-400 text-slate-950 border-cyan-300 shadow-md'
              : 'bg-[#171c2b] hover:bg-[#1e2538] text-slate-100 border-white/10'
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Activity size={16} className={isMetronomeOpen ? 'text-slate-950 shrink-0' : 'text-cyan-400 shrink-0'} />
            <span className="truncate">Metrônomo</span>
          </span>
          <span className="text-[10px] font-mono opacity-80 shrink-0">
            {isMetronomeOpen ? 'Aberto' : 'Abrir'}
          </span>
        </button>

        {isMetronomeOpen && (
          <InlineMetronomeDeck
            initialBpm={initialBpm}
            initialTimeSignature={initialTimeSignature}
            onClose={onToggleMetronome}
          />
        )}

        <div className="h-px bg-white/10 my-1" />

        {/* 3. Download */}
        {canDownload ? (
          <button
            type="button"
            onClick={onDownload}
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#171c2b] hover:bg-cyan-500/20 text-slate-100 hover:text-cyan-200 border border-white/10 hover:border-cyan-400/40 font-syne font-bold text-xs flex items-center gap-2.5 transition-all cursor-pointer"
          >
            <Download size={16} className="text-cyan-400 shrink-0" />
            <span className="truncate">{downloadLabel}</span>
          </button>
        ) : (
          <div
            title="Download restrito para partituras pagas protegidas"
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#141824] text-slate-400 border border-white/10 font-syne font-semibold text-xs flex items-center justify-between gap-2 opacity-80"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Lock size={15} className="text-amber-400 shrink-0" />
              <span className="truncate">Download protegido</span>
            </span>
          </div>
        )}

        {/* 4. Imprimir */}
        {canPrint ? (
          <button
            type="button"
            onClick={onPrint}
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#171c2b] hover:bg-white/10 text-slate-100 border border-white/10 font-syne font-bold text-xs flex items-center gap-2.5 transition-all cursor-pointer"
          >
            <Printer size={16} className="text-slate-300 shrink-0" />
            <span className="truncate">Imprimir</span>
          </button>
        ) : (
          <div
            title="Impressão restrita nesta partitura protegida"
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#141824] text-slate-400 border border-white/10 font-syne font-semibold text-xs flex items-center gap-2.5 opacity-80"
          >
            <Lock size={15} className="text-amber-400 shrink-0" />
            <span className="truncate">Impressão protegida</span>
          </div>
        )}

        {/* 5. Compartilhar */}
        {onShare && (
          <button
            type="button"
            onClick={onShare}
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#171c2b] hover:bg-white/10 text-slate-100 border border-white/10 font-syne font-bold text-xs flex items-center justify-between gap-2 transition-all cursor-pointer"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              {copiedLink ? (
                <Check size={16} className="text-emerald-400 shrink-0" />
              ) : (
                <Share2 size={16} className="text-slate-300 shrink-0" />
              )}
              <span className="truncate">
                {copiedLink ? 'Link copiado!' : 'Compartilhar'}
              </span>
            </span>
          </button>
        )}

        {/* Optional local PDF upload/replace */}
        {hasLocalPdfOption && onUploadLocalPdf && (
          <button
            type="button"
            onClick={onUploadLocalPdf}
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#171c2b] hover:bg-white/10 text-slate-200 border border-white/10 font-syne font-semibold text-xs flex items-center gap-2.5 transition-all cursor-pointer"
          >
            <Upload size={15} className="text-emerald-400 shrink-0" />
            <span className="truncate">{hasPdfLoaded ? 'Trocar PDF local' : 'Carregar PDF local'}</span>
          </button>
        )}

        {/* 6. Ajustes de visualização */}
        {showViewControls && (
          <div className="pt-2 border-t border-white/10 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
              Ajustes de Visualização
            </div>

            {/* Page Navigation */}
            {showPageControls && onPageChange && (
              <div className="bg-[#0b0f18] p-2 rounded-xl border border-white/10 flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                  disabled={currentPage <= 1}
                  aria-label="Página anterior"
                  className="min-w-[38px] min-h-[38px] rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="text-xs font-mono font-bold text-slate-200 whitespace-nowrap">
                  Pág. {currentPage} / {Math.max(1, numPages)}
                </span>
                <button
                  type="button"
                  onClick={() => onPageChange(Math.min(numPages, currentPage + 1))}
                  disabled={currentPage >= numPages}
                  aria-label="Próxima página"
                  className="min-w-[38px] min-h-[38px] rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            {/* Zoom In / Out */}
            <div className="bg-[#0b0f18] p-2 rounded-xl border border-white/10 flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={onZoomOut}
                aria-label="Diminuir zoom"
                className="min-w-[38px] min-h-[38px] rounded-lg bg-white/5 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <ZoomOut size={16} />
              </button>
              <span className="text-xs font-mono font-bold text-cyan-300 whitespace-nowrap">
                {zoomPercent}%
              </span>
              <button
                type="button"
                onClick={onZoomIn}
                aria-label="Aumentar zoom"
                className="min-w-[38px] min-h-[38px] rounded-lg bg-white/5 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <ZoomIn size={16} />
              </button>
            </div>

            {/* Fit Modes (when PDF is rendered) */}
            {onSelectFitMode && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectFitMode('width')}
                  className={`min-h-[40px] px-2 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    fitMode === 'width'
                      ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                      : 'bg-[#171c2b] text-slate-200 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <MoveHorizontal size={14} />
                  <span>Largura</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectFitMode('page')}
                  className={`min-h-[40px] px-2 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    fitMode === 'page'
                      ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                      : 'bg-[#171c2b] text-slate-200 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <Scan size={14} />
                  <span>Página</span>
                </button>
              </div>
            )}

            {/* Rotate 90deg */}
            <button
              type="button"
              onClick={onRotate}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#171c2b] hover:bg-white/10 text-slate-200 border border-white/10 font-syne font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCw size={15} className="text-slate-300" />
              <span>Girar 90°</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* DESKTOP SIDEBAR (>= md): 220px–280px collapsible left rail */}
      <aside
        aria-label="Ferramentas da partitura"
        className={`hidden md:flex flex-col border-r border-white/10 bg-[#10141f] shrink-0 transition-[width] duration-200 tutti-viewer-no-print ${
          isDesktopCollapsed ? 'w-12' : 'w-[252px]'
        }`}
      >
        {isDesktopCollapsed ? (
          <div className="flex flex-col items-center py-3 gap-2.5 h-full">
            <button
              type="button"
              onClick={onToggleDesktopCollapse}
              title="Expandir ferramentas"
              aria-label="Expandir ferramentas"
              className="w-9 h-9 rounded-xl bg-white/5 hover:bg-cyan-400 hover:text-slate-950 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
            >
              <PanelLeftOpen size={17} />
            </button>

            <button
              type="button"
              onClick={onToggleYouTube}
              title="YouTube Play-Along"
              aria-label="YouTube Play-Along"
              className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                isYouTubeOpen ? 'bg-red-500 text-white' : 'bg-white/5 text-red-400 hover:bg-white/15'
              }`}
            >
              <Video size={16} />
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleDesktopCollapse();
                if (!isMetronomeOpen) onToggleMetronome();
              }}
              title="Metrônomo"
              aria-label="Metrônomo"
              className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                isMetronomeOpen ? 'bg-cyan-400 text-slate-950' : 'bg-white/5 text-cyan-400 hover:bg-white/15'
              }`}
            >
              <Activity size={16} />
            </button>

            {canDownload && (
              <button
                type="button"
                onClick={onDownload}
                title={downloadLabel}
                aria-label={downloadLabel}
                className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 text-cyan-300 flex items-center justify-center cursor-pointer"
              >
                <Download size={16} />
              </button>
            )}

            {canPrint && (
              <button
                type="button"
                onClick={onPrint}
                title="Imprimir"
                aria-label="Imprimir"
                className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <Printer size={16} />
              </button>
            )}

            {showViewControls && (
              <>
                <div className="w-6 h-px bg-white/10" />
                <button
                  type="button"
                  onClick={onZoomIn}
                  title="Aumentar zoom"
                  aria-label="Aumentar zoom"
                  className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <ZoomIn size={16} />
                </button>
                <button
                  type="button"
                  onClick={onZoomOut}
                  title="Diminuir zoom"
                  aria-label="Diminuir zoom"
                  className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <ZoomOut size={16} />
                </button>
              </>
            )}
          </div>
        ) : (
          renderPanelContent(false)
        )}
      </aside>

      {/* MOBILE / TABLET NARROW DRAWER OVERLAY (< md): closed by default */}
      {isMobileDrawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 flex tutti-viewer-no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de ferramentas da partitura"
        >
          <div
            onClick={onCloseMobileDrawer}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            aria-hidden="true"
          />
          <div className="relative z-10 w-[272px] max-w-[85vw] h-full shadow-2xl border-r border-white/15 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            {renderPanelContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
