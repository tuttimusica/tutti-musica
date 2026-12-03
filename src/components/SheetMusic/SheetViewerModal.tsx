import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Play,
  Square,
  Music,
  Volume2,
  ArrowUp,
  ArrowDown,
  FileText,
  Upload,
  SlidersHorizontal,
  Shield,
} from 'lucide-react';
import { SheetMusic } from '../../data/musicData';
import { audioEngine } from '../../services/audioEngine';
import { useAuth } from '../../context/AuthContext';
import {
  useSheetViewerDimension,
  ViewerDimensionSelector,
  getViewerWrapperClass,
  getViewerCardClass,
} from './viewerDimensions';
import { PdfScoreViewer, PdfFitMode, PdfScoreState } from './PdfScoreViewer';
import { ViewerToolsSidebar, ViewerYouTubeFloatingCard } from './ViewerSideTools';

export interface SheetViewerModalProps {
  sheet?: SheetMusic | null;
  file?: File | Blob | null;
  pdfUrl?: string | null;
  title?: string;
  isPaidProtected?: boolean;
  allowDownload?: boolean;
  allowPrint?: boolean;
  onRefreshUrl?: () => Promise<string | null | void>;
  isOpen: boolean;
  onClose: () => void;
}

const SheetViewerSession: React.FC<Omit<SheetViewerModalProps, 'isOpen'>> = ({
  sheet,
  file,
  pdfUrl,
  title,
  isPaidProtected = false,
  allowDownload,
  allowPrint,
  onRefreshUrl,
  onClose,
}) => {
  const { user, profile } = useAuth();
  const modalCardRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Interactive audio playback & transposition state
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeNoteIdx, setActiveNoteIdx] = useState<number | null>(null);
  const [transposition, setTransposition] = useState<number>(0);
  const [tempo, setTempo] = useState<number>(sheet?.tempo || 100);
  const [instrumentTimbre, setInstrumentTimbre] = useState<'piano' | 'sax' | 'guitar'>('piano');
  const [copiedLink, setCopiedLink] = useState(false);

  // Side Tools Panel & Auxiliary Overlays (closed by default to prioritize sheet reading)
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [isYouTubeOpen, setIsYouTubeOpen] = useState<boolean>(false);
  const [youtubeUrl, setYoutubeUrl] = useState<string>(sheet?.youtubeUrl || '');
  const [isMetronomeOpen, setIsMetronomeOpen] = useState<boolean>(false);

  // PDF viewer controlled state
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [localPdfBlob, setLocalPdfBlob] = useState<File | Blob | null>(file ?? null);
  const [localFileName, setLocalFileName] = useState<string | null>(
    file instanceof File ? file.name : null
  );
  const [activeTab, setActiveTab] = useState<'pdf' | 'interactive'>(
    file || pdfUrl ? 'pdf' : sheet ? 'interactive' : 'pdf'
  );
  const [fitMode, setFitMode] = useState<PdfFitMode>('width');
  const [pdfScale, setPdfScale] = useState<number>(1.2);
  const [pdfRotation, setPdfRotation] = useState<number>(0);
  const [pageRequest, setPageRequest] = useState<{ page: number; seq: number } | null>(null);
  const [pdfState, setPdfState] = useState<PdfScoreState>({
    numPages: 0,
    currentPage: 1,
    effectiveScale: 1.0,
    loading: false,
    error: null,
  });

  const handleSafeClose = useCallback(() => {
    audioEngine.stopMelody();
    onClose();
  }, [onClose]);

  const { dimensionMode, setDimensionMode } = useSheetViewerDimension(
    true,
    user?.id,
    handleSafeClose,
    modalCardRef
  );

  const createSafePdfBlobUrl = (inputFile: File | Blob): string => {
    const safeBlob =
      inputFile instanceof Blob && inputFile.type === 'application/pdf'
        ? inputFile
        : new Blob([inputFile], { type: 'application/pdf' });
    return URL.createObjectURL(safeBlob);
  };

  // Sync incoming file / pdfUrl / sheet props safely
  useEffect(() => {
    let createdUrl: string | null = null;

    if (file) {
      createdUrl = createSafePdfBlobUrl(file);
      setPdfBlobUrl(createdUrl);
      setLocalPdfBlob(file);
      if (file instanceof File) {
        setLocalFileName(file.name);
      }
      setActiveTab('pdf');
    } else if (pdfUrl) {
      setPdfBlobUrl(pdfUrl);
      setLocalPdfBlob(null);
      setActiveTab('pdf');
    } else if (sheet) {
      setPdfBlobUrl(null);
      setLocalPdfBlob(null);
      setActiveTab('interactive');
    }

    return () => {
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [file, pdfUrl, sheet]);

  // Reset audio/meta when switching sheet
  useEffect(() => {
    if (sheet) {
      setTempo(sheet.tempo || 100);
      setTransposition(0);
      setIsPlaying(false);
      setActiveNoteIdx(null);
      setYoutubeUrl(sheet.youtubeUrl || '');
      const instLower = (sheet.instrument || '').toLowerCase();
      if (instLower.includes('sax')) setInstrumentTimbre('sax');
      else if (instLower.includes('violão') || instLower.includes('guitar')) setInstrumentTimbre('guitar');
      else setInstrumentTimbre('piano');
    } else {
      setYoutubeUrl('');
    }
    return () => {
      audioEngine.stopMelody();
    };
  }, [sheet]);

  const handleLocalPdfSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      if (pdfBlobUrl && pdfBlobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(pdfBlobUrl);
      }
      const newUrl = createSafePdfBlobUrl(selected);
      setPdfBlobUrl(newUrl);
      setLocalPdfBlob(selected);
      setLocalFileName(selected.name);
      setFitMode('width');
      setPdfRotation(0);
      setActiveTab('pdf');
    }
  };

  const handleRefreshSignedUrl = useCallback(async () => {
    if (!onRefreshUrl) return null;
    const nextUrl = await onRefreshUrl();
    if (typeof nextUrl === 'string' && nextUrl.trim().length > 0) {
      setPdfBlobUrl(nextUrl);
      setLocalPdfBlob(null);
      return nextUrl;
    }
    return null;
  }, [onRefreshUrl]);

  const displayTitle = title || sheet?.title || localFileName || 'Partitura';
  const displaySubtitle = sheet
    ? `${sheet.composer} • ${sheet.instrument} • ${sheet.tonality}`
    : localFileName
      ? `Arquivo local: ${localFileName}`
      : 'Partitura Musical em PDF';

  // Authorization checks: paid sheets remain protected unless owned locally or developer
  const isPaidSheet = Boolean(isPaidProtected || sheet?.categoria === 'paga');
  const hasUserLocalPdf = Boolean(localFileName || file);
  const isPrivilegedRole = profile?.role === 'desenvolvedor';
  const isContentProtected = isPaidSheet && !hasUserLocalPdf;

  const canDownload = allowDownload ?? (!isPaidSheet || hasUserLocalPdf || isPrivilegedRole);
  const canPrint = allowPrint ?? (!isPaidSheet || hasUserLocalPdf || isPrivilegedRole);

  // Transposition algorithm
  const transposeNote = (noteStr: string, semitones: number): string => {
    if (noteStr === 'REST' || semitones === 0) return noteStr;
    const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const normalized = noteStr
      .replace('Db', 'C#')
      .replace('Eb', 'D#')
      .replace('Gb', 'F#')
      .replace('Ab', 'G#')
      .replace('Bb', 'A#');

    const match = normalized.match(/([A-G]#?)(\d)/);
    if (!match) return noteStr;

    const baseNote = match[1];
    let octave = parseInt(match[2], 10);
    const noteIndex = notes.indexOf(baseNote);
    if (noteIndex === -1) return noteStr;

    let newIndex = noteIndex + semitones;
    while (newIndex < 0) {
      newIndex += 12;
      octave -= 1;
    }
    while (newIndex >= 12) {
      newIndex -= 12;
      octave += 1;
    }

    return `${notes[newIndex]}${octave}`;
  };

  const transposedNotes = sheet
    ? sheet.melodyNotes.map((n) => ({
        ...n,
        note: transposeNote(n.note, transposition),
      }))
    : [];

  const handlePlayToggle = () => {
    if (!sheet) return;
    if (isPlaying) {
      audioEngine.stopMelody();
      setIsPlaying(false);
      setActiveNoteIdx(null);
    } else {
      setIsPlaying(true);
      audioEngine.playMelody(
        transposedNotes,
        tempo,
        instrumentTimbre,
        (idx) => setActiveNoteIdx(idx),
        () => {
          setIsPlaying(false);
          setActiveNoteIdx(null);
        }
      );
    }
  };

  const handlePrint = () => {
    if (!canPrint) return;
    window.print();
  };

  const handleShare = () => {
    // Only copies public application URL — never exposes temporary signed storage URLs
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleDownload = async () => {
    if (!canDownload) return;
    if (localPdfBlob) {
      const safeUrl = createSafePdfBlobUrl(localPdfBlob);
      const a = document.createElement('a');
      a.href = safeUrl;
      a.download = `${displayTitle.replace(/\s+/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(safeUrl);
      return;
    }
    if (pdfBlobUrl) {
      try {
        if (!pdfBlobUrl.startsWith('blob:')) {
          const response = await fetch(pdfBlobUrl);
          const blob = await response.blob();
          const safeUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
          const a = document.createElement('a');
          a.href = safeUrl;
          a.download = `${displayTitle.replace(/\s+/g, '_')}.pdf`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(safeUrl);
          return;
        }
      } catch {
        // Fallback below
      }
      const a = document.createElement('a');
      a.href = pdfBlobUrl;
      a.download = `${displayTitle.replace(/\s+/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else if (sheet) {
      const jsonBlob = new Blob([JSON.stringify(sheet, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(jsonBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${sheet.title.replace(/\s+/g, '_')}_Tutti.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const zoomPercent = Math.round(
    (fitMode === 'custom' ? pdfScale : pdfState.effectiveScale || 1) * 100
  );

  const handleZoomIn = () => {
    const base = fitMode === 'custom' ? pdfScale : pdfState.effectiveScale || 1;
    setFitMode('custom');
    setPdfScale(Math.min(3.0, Number((base + 0.15).toFixed(2))));
  };

  const handleZoomOut = () => {
    const base = fitMode === 'custom' ? pdfScale : pdfState.effectiveScale || 1;
    setFitMode('custom');
    setPdfScale(Math.max(0.4, Number((base - 0.15).toFixed(2))));
  };

  return (
    <div className={getViewerWrapperClass(dimensionMode)}>
      <div ref={modalCardRef} className={getViewerCardClass(dimensionMode)}>
        {/* Hidden input for loading local PDF */}
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleLocalPdfSelect}
          className="hidden"
        />

        {/* Responsive Reader Header: single compact row on sm+, clean 2-strip non-clipping layout on mobile */}
        <header className="bg-[#0c101a] border-b border-white/10 px-2.5 sm:px-4 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shrink-0 tutti-viewer-no-print">
          <div className="flex items-center justify-between gap-2 min-w-0 sm:flex-1">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center shrink-0">
                {activeTab === 'pdf' ? <FileText size={17} /> : <Music size={17} />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="font-syne font-bold text-sm sm:text-base text-white truncate">
                    {displayTitle}
                  </h3>
                  {isContentProtected && (
                    <span
                      title="Partitura exclusiva com acesso protegido"
                      className="inline-flex items-center gap-1 text-[10px] text-amber-300 font-bold shrink-0"
                    >
                      <Shield size={11} />
                      <span className="hidden sm:inline">Protegida</span>
                    </span>
                  )}
                </div>
                <p className="hidden sm:block text-[11px] text-slate-400 truncate">
                  {displaySubtitle}
                </p>
              </div>
            </div>

            {/* Mobile Close button pinned safely on top-right */}
            <button
              type="button"
              onClick={handleSafeClose}
              title="Fechar visualizador (ESC)"
              aria-label="Fechar visualizador"
              className="sm:hidden min-w-[40px] min-h-[40px] rounded-xl bg-white/5 hover:bg-rose-500/25 hover:text-rose-300 text-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X size={19} />
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 shrink-0">
            {/* Compact Tab Toggle when interactive sheet exists */}
            {sheet && (
              <div className="inline-flex bg-[#090c14] p-0.5 rounded-xl border border-white/15 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('pdf')}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg font-syne font-bold text-[11px] flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    activeTab === 'pdf'
                      ? 'bg-cyan-400 text-slate-950 font-black'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <FileText size={13} />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('interactive')}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg font-syne font-bold text-[11px] flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    activeTab === 'interactive'
                      ? 'bg-cyan-400 text-slate-950 font-black'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Music size={13} />
                  <span className="hidden sm:inline">Interativo</span>
                </button>
              </div>
            )}

            {/* Mode Selector: Normal | Ampliado | Tela cheia */}
            <ViewerDimensionSelector mode={dimensionMode} onChange={setDimensionMode} />

            {/* Desktop Close button */}
            <button
              type="button"
              onClick={handleSafeClose}
              title="Fechar visualizador (ESC)"
              aria-label="Fechar visualizador"
              className="hidden sm:flex min-w-[36px] min-h-[36px] rounded-xl bg-white/5 hover:bg-rose-500/25 hover:text-rose-300 text-slate-300 items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X size={19} />
            </button>
          </div>
        </header>

        {/* Main 2-Zone Reader Body: Left Collapsible Tools Sidebar + Center Full-Height Score Stage */}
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
            initialBpm={sheet?.tempo || 100}
            initialTimeSignature={sheet?.timeSignature}
            canDownload={canDownload}
            onDownload={handleDownload}
            downloadLabel={pdfBlobUrl || localPdfBlob ? 'Baixar PDF' : 'Exportar JSON'}
            canPrint={canPrint}
            onPrint={handlePrint}
            onShare={handleShare}
            copiedLink={copiedLink}
            hasLocalPdfOption={true}
            hasPdfLoaded={Boolean(pdfBlobUrl || localPdfBlob)}
            onUploadLocalPdf={() => fileInputRef.current?.click()}
            showViewControls={activeTab === 'pdf' && Boolean(localPdfBlob || pdfBlobUrl)}
            showPageControls={pdfState.numPages > 0}
            currentPage={pdfState.currentPage}
            numPages={pdfState.numPages}
            onPageChange={(nextPage) =>
              setPageRequest((prev) => ({ page: nextPage, seq: (prev?.seq || 0) + 1 }))
            }
            zoomPercent={zoomPercent}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            fitMode={fitMode}
            onSelectFitMode={(mode) => setFitMode(mode)}
            onRotate={() => setPdfRotation((r) => (r + 90) % 360)}
          />

          {/* Center Score Reading Area (all remaining width & height) */}
          <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#232730] relative overflow-hidden">
            {activeTab === 'pdf' && (
              <>
                {localPdfBlob || pdfBlobUrl ? (
                  <PdfScoreViewer
                    file={localPdfBlob}
                    fileUrl={localPdfBlob ? null : pdfBlobUrl}
                    title={displayTitle}
                    hideToolbar={true}
                    isProtected={isContentProtected}
                    onDownload={canDownload ? handleDownload : undefined}
                    fitMode={fitMode}
                    onFitModeChange={setFitMode}
                    scale={pdfScale}
                    onScaleChange={setPdfScale}
                    rotation={pdfRotation}
                    onRotationChange={setPdfRotation}
                    pageRequest={pageRequest}
                    onRefreshUrl={onRefreshUrl ? handleRefreshSignedUrl : undefined}
                    onStateChange={setPdfState}
                  />
                ) : (
                  <div className="flex-1 flex items-center justify-center p-6">
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="max-w-md w-full flex flex-col items-center justify-center p-8 text-center space-y-4 bg-[#131722] rounded-2xl border-2 border-dashed border-white/15 hover:border-cyan-400/50 cursor-pointer transition-all shadow-2xl"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center">
                        <FileText size={28} />
                      </div>
                      <div className="space-y-1">
                        <h4 className="font-syne font-bold text-lg text-white">
                          Nenhum arquivo PDF carregado
                        </h4>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          Selecione um arquivo PDF do seu dispositivo para ler em tela cheia ou ampliada com zoom e metrônomo.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          fileInputRef.current?.click();
                        }}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl font-syne font-bold text-xs bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Upload size={15} /> Selecionar Partitura em PDF
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* TAB 2: Interactive Notes, Audio Engine & Chords */}
            {activeTab === 'interactive' && sheet && (
              <div className="flex-1 min-h-0 flex flex-col overflow-y-auto bg-[#0d111a] p-3 sm:p-6 space-y-4">
                {/* Playback & Transposition Controls Toolbar */}
                <div className="bg-[#131722] p-3 sm:p-4 rounded-2xl border border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      onClick={handlePlayToggle}
                      className={`min-h-[42px] px-4 py-2 rounded-xl font-syne font-bold text-xs sm:text-sm flex items-center gap-2 transition-all shadow-md cursor-pointer ${
                        isPlaying
                          ? 'bg-rose-500 text-white'
                          : 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 hover:opacity-90'
                      }`}
                    >
                      {isPlaying ? (
                        <>
                          <Square size={15} fill="currentColor" /> Parar Áudio
                        </>
                      ) : (
                        <>
                          <Play size={15} fill="currentColor" /> Tocar Partitura
                        </>
                      )}
                    </button>

                    <div className="bg-[#0b0d14] p-1 rounded-xl flex gap-1 border border-white/10 text-xs">
                      {(['piano', 'sax', 'guitar'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setInstrumentTimbre(t)}
                          className={`px-2.5 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                            instrumentTimbre === t
                              ? 'bg-cyan-400 text-slate-950 font-bold'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {t === 'piano' ? 'Piano' : t === 'sax' ? 'Sax' : 'Violão'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 bg-[#0b0d14] px-3 py-1.5 rounded-xl border border-white/10 text-xs">
                      <span className="text-slate-400 font-semibold">Transposição:</span>
                      <button
                        type="button"
                        onClick={() => setTransposition((t) => Math.max(-6, t - 1))}
                        className="w-7 h-7 rounded bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-200 cursor-pointer"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <span className="w-7 text-center font-bold text-cyan-400 font-mono">
                        {transposition > 0 ? `+${transposition}` : transposition}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTransposition((t) => Math.min(6, t + 1))}
                        className="w-7 h-7 rounded bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-200 cursor-pointer"
                      >
                        <ArrowUp size={13} />
                      </button>
                    </div>

                    <div className="flex items-center gap-2 bg-[#0b0d14] px-3 py-1.5 rounded-xl border border-white/10 text-xs">
                      <span className="text-slate-400 font-semibold">Tempo:</span>
                      <input
                        type="range"
                        min={60}
                        max={180}
                        value={tempo}
                        onChange={(e) => setTempo(Number(e.target.value))}
                        className="w-20 accent-cyan-400 cursor-pointer h-1.5 bg-slate-800 rounded"
                      />
                      <span className="font-bold text-white font-mono w-14">{tempo} BPM</span>
                    </div>
                  </div>
                </div>

                {/* Chords Bar */}
                <div className="bg-[#0b0d14] p-4 rounded-2xl border border-white/10 space-y-2">
                  <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                    <Volume2 size={14} className="text-cyan-400" /> Cifras Harmônicas & Progressão
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sheet.chords.map((ch, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-emerald-300 font-syne font-bold text-sm"
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Interactive Notes Grid */}
                <div className="bg-[#0b0d14] p-4 sm:p-6 rounded-2xl border border-white/10 space-y-4">
                  <div className="flex flex-wrap justify-between items-center gap-2 border-b border-white/10 pb-3">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Melodia & Notação ({sheet.timeSignature})
                    </span>
                    <span className="text-xs text-cyan-400 font-semibold">
                      {isPlaying ? 'Toque ativo (acompanhe as notas)' : 'Clique em "Tocar Partitura"'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                    {transposedNotes.map((noteItem, idx) => {
                      const isActive = isPlaying && activeNoteIdx === idx;
                      return (
                        <div
                          key={idx}
                          className={`p-3 rounded-xl border text-center transition-all duration-150 ${
                            isActive
                              ? 'bg-cyan-400 text-slate-950 border-cyan-300 scale-105 shadow-xl'
                              : 'bg-[#131722] border-white/10 text-slate-200'
                          }`}
                        >
                          <div className="text-xl mb-1">{noteItem.note === 'REST' ? '𝄽' : '𝅘𝅥𝅮'}</div>
                          <div className="font-syne font-black text-base">
                            {noteItem.note === 'REST' ? 'Pausa' : noteItem.note}
                          </div>
                          {noteItem.lyric && (
                            <div
                              className={`text-xs mt-1 italic ${
                                isActive ? 'text-slate-950 font-bold' : 'text-slate-400'
                              }`}
                            >
                              "{noteItem.lyric}"
                            </div>
                          )}
                          <div className="text-[10px] opacity-70 mt-1">
                            {noteItem.duration} tempo(s)
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-[#131722] p-4 rounded-2xl border border-cyan-500/20 space-y-1.5">
                  <h4 className="font-syne font-bold text-white text-sm">
                    Dica de Estudo Tutti
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {sheet.description} Pratique no {sheet.instrument} começando por volta de{' '}
                    {Math.round(tempo * 0.75)} BPM até consolidar a leitura e a articulação.
                  </p>
                </div>
              </div>
            )}

            {/* Floating Non-Intrusive YouTube Overlay */}
            {isYouTubeOpen && (
              <ViewerYouTubeFloatingCard
                title={displayTitle}
                youtubeUrl={youtubeUrl}
                onChangeUrl={setYoutubeUrl}
                onClose={() => setIsYouTubeOpen(false)}
              />
            )}

            {/* Mobile Discrete Fixed Floating Tools Trigger (>= 48x48 touch target, respects safe-area) */}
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

export const SheetViewerModal: React.FC<SheetViewerModalProps> = ({
  isOpen,
  sheet,
  file,
  pdfUrl,
  ...rest
}) => {
  if (!isOpen || (!sheet && !file && !pdfUrl)) return null;
  return (
    <SheetViewerSession
      sheet={sheet}
      file={file}
      pdfUrl={pdfUrl}
      {...rest}
    />
  );
};
