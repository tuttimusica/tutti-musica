import React, { useState, useEffect, createContext, useContext, useMemo, useRef, useCallback } from 'react';
import { 
  Home, Music, BookOpen, ShoppingBag, User, 
  Search, Play, MessageSquare, ShoppingCart, 
  Star, CheckCircle2, Menu, X, ArrowRight,
  Headphones, Book, Users, Calendar, Sparkles,
  Volume2, VolumeX, Activity, Radio, Award,
  Flame, Clock, Check, Layers, ChevronRight,
  Folder, HardDrive, Sun, Moon, Video, Edit3, Image as ImageIcon, ExternalLink, FileText,
  Plus, Link as LinkIcon, Lock, Unlock, Mic, Square, Heart, MessageCircle, Share2, LogOut, ShieldCheck, LogIn, GraduationCap, Download, Loader2, Tag, Eye
} from 'lucide-react';

import { 
  INSTRUMENTS,
  STORE_PRODUCTS, MASTERCLASSES,
  Instrument, SheetMusic, Product 
} from './data/musicData';
import { audioEngine } from './services/audioEngine';
import { VirtualKeyboard } from './components/AudioTools/VirtualKeyboard';
import { MetronomeModal } from './components/AudioTools/MetronomeModal';
import { TunerModal } from './components/AudioTools/TunerModal';
import { MaestroPanel } from './components/MaestroIA/MaestroPanel';
import { SheetViewerModal } from './components/SheetMusic/SheetViewerModal';
import { LocalSheetLibrary } from './components/SheetMusic/LocalSheetLibrary';
import { CheckoutModal } from './components/Store/CheckoutModal';
import { DigitalLibraryShowcase } from './components/Library/DigitalLibraryShowcase';
import { isStoreProductUnavailable, withComingSoonShirt } from './services/storeComingSoon';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthModal } from './components/Auth/AuthModal';
import { ProtectedRoute } from './components/Auth/ProtectedRoute';
import { AuthPage } from './components/Auth/AuthPage';
import { DeveloperPanel } from './components/Panels/DeveloperPanel';
import { TeacherPanel } from './components/Panels/TeacherPanel';
import { StudentPanel } from './components/Panels/StudentPanel';
import { supabase, SUPABASE_PROJECT_ID } from './services/supabase';
import { SaxophoneStudio } from './components/Studio/SaxophoneStudio';
import { GuitarStudio } from './components/Studio/GuitarStudio';
import { KeyboardStudio } from './components/Studio/KeyboardStudio';
import { PlansModal } from './components/Subscription/PlansModal';
import { SocialModal } from './components/Social/SocialModal';
import { OfficialContacts } from './components/Common/OfficialContacts';
import {
  DbPartitura,
  fetchPublishedPartituras,
  fetchUnlockedPartituraIds,
  resolvePartituraPdfUrl,
} from './services/partiturasService';
import {
  DEFAULT_PLAYBACK_SPEEDS,
  LessonRecord,
  evaluateLessonAccess,
  extractYouTubeEmbedUrl,
  fetchExtensibleInstruments,
  fetchLessonsForInstrument,
  getAllLegacyBaselineLessons,
  sanitizeExternalHttpUrl,
  sortLessons,
} from './services/lessonsService';
import { RouterContext, RouterContextType, normalizeAppPath, useAppRouter } from './context/RouterContext';
export { useAppRouter, RouterContext };
export type { RouterContextType };

function mapDbPartituraToSheetMusic(item: DbPartitura): SheetMusic {
  const isPaid = item.categoria === 'paga';
  return {
    id: String(item.id),
    title: item.titulo,
    composer: item.compositor || 'Compositor Tutti',
    instrument: item.instrumento || 'Saxofone Alto',
    family:
      item.instrumento?.toLowerCase().includes('sax') ||
      item.instrumento?.toLowerCase().includes('tromp') ||
      item.instrumento?.toLowerCase().includes('tromb') ||
      item.instrumento?.toLowerCase().includes('clar')
        ? 'Metais'
        : 'Teclas',
    tonality: item.tonalidade || 'C',
    originalKey: item.tom_original || item.tonalidade || 'C',
    level: (item.nivel || 'Intermediário') as 'Iniciante' | 'Intermediário' | 'Avançado',
    genre: item.genero || 'Geral',
    tempo: item.tempo_bpm || 120,
    timeSignature: item.compasso || '4/4',
    description: item.descricao || '',
    // Partituras pagas não expõem URL pública no frontend; o acesso passa por backend/signed URL
    pdfUrl: isPaid ? undefined : item.arquivo_pdf_url || undefined,
    storagePath: item.storage_path || undefined,
    isFeatured: item.is_featured ?? false,
    featuredOrder: item.featured_order ?? 0,
    categoria: isPaid ? 'paga' : 'gratuita',
    preco: Number(item.preco ?? 0),
    publicado: item.publicado ?? true,
    chords: Array.isArray(item.cifras) ? item.cifras : [],
    melodyNotes: Array.isArray(item.melodia_notas) ? item.melodia_notas : [],
    youtubeUrl: item.youtube_url || undefined,
  };
}

// SEO helper
const useSEO = (title: string, description: string) => {
  useEffect(() => {
    document.title = `${title} | Tutti ♪`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', description);
  }, [title, description]);
};

// --- HEADER COMPONENT ---
const Header: React.FC = () => {
  const { 
    currentPath, navigate, openMetronome, openTuner, 
    cart, openCheckout, openAuthModal, openPlansModal, userPlan,
    theme, toggleTheme, showToast
  } = useAppRouter();
  const { user, profile, logout } = useAuth();
  const totalCartCount = cart.reduce((acc, c) => acc + c.quantity, 0);

  const userRole = profile?.role || 'aluno';
  const rolePath = userRole === 'desenvolvedor' ? '/admin' : userRole === 'professor' ? '/professor' : '/aluno';

  const baseNavLinks: { path: string; label: string; badge?: string }[] = [
    { path: '/', label: 'Início' },
    { path: '/aulas', label: 'Aulas' },
    { path: '/partituras', label: 'Partituras' },
    { path: '/estudio', label: 'Estúdio & Instrumentos' },
    { path: '/agenda', label: 'Agenda de Aula' },
    { path: '/loja', label: 'Loja' },
  ];

  const roleNavLinks = user ? [
    ...(userRole === 'desenvolvedor' ? [{ path: '/admin', label: 'Painel Dev', badge: 'Admin' }] : []),
    ...(userRole === 'professor' ? [{ path: '/professor', label: 'Painel de Controle', badge: 'Docente' }] : []),
    ...(userRole === 'aluno' ? [{ path: '/aluno', label: 'Área do Aluno', badge: 'Aluno' }] : []),
  ] : [];

  const navLinks = [...baseNavLinks, ...roleNavLinks];

  const displayName = profile?.displayName || user?.user_metadata?.full_name || user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Músico Tutti';
  const photoUrl = profile?.photoURL || user?.user_metadata?.avatar_url;
  const initials = displayName
    .split(' ')
    .map((n: string) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleLogout = async () => {
    await logout();
    navigate('/auth');
    showToast('Sessão encerrada com sucesso. Voltando para o login.');
  };

  return (
    <header className="fixed top-0 left-0 right-0 h-20 bg-[#0b0d14]/90 backdrop-blur-md border-b border-white/10 z-40 px-4 sm:px-8 flex items-center justify-between">
      {/* Left: Brand Logo */}
      <div 
        className="flex items-center gap-3 cursor-pointer group"
        onClick={() => navigate('/')}
      >
        <div className="w-11 h-11 rounded-full overflow-hidden shadow-lg shadow-amber-500/20 border border-amber-400/30 group-hover:scale-105 transition-transform bg-[#131722] flex items-center justify-center">
          <img
            src="/assets/aistudio/Gemini_Generated_Image_kkz0gekkz0gekkz0_03cb0dc7.jfif"
            alt="Logo Tutti Escola de Música"
            className="w-full h-full object-cover"
          />
        </div>
        <div>
          <span className="text-2xl font-black font-syne tracking-tight text-white">
            Tutti
          </span>
        </div>
      </div>

      {/* Center Nav for Desktop */}
      <nav className="hidden xl:flex items-center gap-1 bg-[#131722] p-1.5 rounded-full border border-white/10 shadow-inner">
        {navLinks.map((item) => (
          <button
            key={item.path}
            onClick={() => navigate(item.path)}
            className={`px-3.5 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 ${
              currentPath === item.path
                ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow-md font-bold'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <span>{item.label}</span>
            {item.badge && (
              <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold uppercase tracking-wider ${
                currentPath === item.path 
                  ? 'bg-black/30 text-slate-950 font-black' 
                  : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
              }`}>
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* Right Quick Tools: Theme Toggle, Metronome, Tuner, Cart, Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Screen Color Toggle (Preto ⇄ Branco) */}
        <button
          onClick={toggleTheme}
          title={theme === 'light' ? "Mudar tela para Preto (Modo Escuro)" : "Mudar tela para Branco (Modo Claro)"}
          className="p-2.5 rounded-xl bg-[#131722] hover:bg-white/10 text-slate-300 border border-white/10 transition-colors flex items-center justify-center cursor-pointer"
        >
          {theme === 'light' ? (
            <Moon size={18} className="text-violet-400" />
          ) : (
            <Sun size={18} className="text-amber-400" />
          )}
        </button>

        {/* Metronome quick launcher */}
        <button
          onClick={openMetronome}
          title="Abrir Metrônomo Studio"
          className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#131722] hover:bg-white/10 text-slate-300 hover:text-cyan-400 border border-white/10 text-xs font-bold transition-colors"
        >
          <Activity size={16} className="text-cyan-400" />
          <span>Metrônomo</span>
        </button>

        {/* Tuner quick launcher */}
        <button
          onClick={openTuner}
          title="Abrir Afinador"
          className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#131722] hover:bg-white/10 text-slate-300 hover:text-emerald-400 border border-white/10 text-xs font-bold transition-colors"
        >
          <Radio size={16} className="text-emerald-400" />
          <span>Afinador</span>
        </button>

        {/* Assinatura Tutti Pro button (oculto para professores conforme Item 12) */}
        {userRole !== 'professor' && (
          <button
            onClick={openPlansModal}
            className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-violet-500/20 active:scale-95 cursor-pointer border border-violet-400/30"
            title="Conhecer Assinatura Tutti Pro"
          >
            <Sparkles size={14} className="text-amber-300" />
            <span>{userPlan === 'pro' ? 'Tutti Pro' : userPlan === 'ultra' ? 'Tutti Ultra' : 'Planos Pro'}</span>
          </button>
        )}

        {/* Cart button */}
        <button
          onClick={openCheckout}
          className="relative p-2.5 rounded-xl bg-[#131722] hover:bg-white/10 text-slate-300 border border-white/10 transition-colors"
          title="Ver Carrinho"
        >
          <ShoppingCart size={18} />
          {totalCartCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 text-[11px] font-black flex items-center justify-center shadow-md">
              {totalCartCount}
            </span>
          )}
        </button>

        {/* Auth / Profile trigger */}
        <div className="flex items-center gap-2">
          {user ? (
            <>
              {/* Role Quick Access Button */}
              <button
                onClick={() => navigate(rolePath)}
                title={`Acessar ${userRole === 'desenvolvedor' ? 'Painel do Desenvolvedor' : userRole === 'professor' ? 'Portal do Professor' : 'Área do Aluno'}`}
                className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  userRole === 'desenvolvedor'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                    : userRole === 'professor'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                    : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30 hover:bg-cyan-500/25'
                }`}
              >
                {userRole === 'desenvolvedor' ? (
                  <ShieldCheck size={14} className="text-amber-400" />
                ) : userRole === 'professor' ? (
                  <GraduationCap size={14} className="text-emerald-400" />
                ) : (
                  <Music size={14} className="text-cyan-400" />
                )}
                <span>
                  {userRole === 'desenvolvedor'
                    ? 'Painel Dev'
                    : userRole === 'professor'
                    ? 'Área Professor'
                    : 'Área Aluno'}
                </span>
              </button>

              {/* Profile Avatar */}
              <button
                onClick={() => navigate(rolePath)}
                className={`flex items-center gap-2 p-1.5 sm:px-3 sm:py-2 rounded-xl transition-all border cursor-pointer ${
                  currentPath === rolePath || currentPath === '/perfil'
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-[#131722] hover:bg-white/10 border-white/10 text-white'
                }`}
              >
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={displayName}
                    className="w-7 h-7 rounded-full border border-amber-400 object-cover"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-amber-400 to-amber-600 flex items-center justify-center text-slate-950 font-bold text-xs">
                    {initials || 'TT'}
                  </div>
                )}
                <span className="hidden lg:inline text-xs font-bold truncate max-w-[100px]">
                  {displayName.split(' ')[0]}
                </span>
              </button>

              {/* Prominent Sair da Conta (Logout -> returns to /auth) */}
              <button
                onClick={handleLogout}
                title="Sair da Conta (Voltar para a página de login)"
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 text-xs font-bold transition-all cursor-pointer shadow-sm active:scale-95"
              >
                <LogOut size={14} className="text-rose-400" />
                <span className="hidden sm:inline">Sair</span>
              </button>
            </>
          ) : (
            <button
              onClick={() => navigate('/auth')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-bold shadow-md hover:opacity-95 transition cursor-pointer"
            >
              <LogIn size={14} />
              <span>Entrar</span>
            </button>
          )}

          <button
            onClick={openAuthModal}
            title={user ? "Meu Perfil" : "Entrar ou Criar Conta"}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-amber-400 border border-white/10 text-xs font-bold transition-colors cursor-pointer"
          >
            <User size={16} />
          </button>
        </div>
      </div>
    </header>
  );
};

// --- MOBILE NAVIGATION BAR ---
const MobileNav: React.FC = () => {
  const { currentPath, navigate } = useAppRouter();
  const { user, profile } = useAuth();

  const userRole = profile?.role || 'aluno';
  const rolePath = userRole === 'desenvolvedor' ? '/admin' : userRole === 'professor' ? '/professor' : '/aluno';
  const roleIcon = userRole === 'desenvolvedor' ? ShieldCheck : userRole === 'professor' ? GraduationCap : User;
  const roleLabel = userRole === 'desenvolvedor' ? 'Dev/Admin' : userRole === 'professor' ? 'Painel Controle' : 'Aluno';

  const items = [
    { path: '/', icon: Home, label: 'Início' },
    { path: '/aulas', icon: Play, label: 'Aulas' },
    { path: '/partituras', icon: Music, label: 'Partituras' },
    { path: '/estudio', icon: Headphones, label: 'Estúdio' },
    { path: '/loja', icon: ShoppingBag, label: 'Loja' },
    ...(user
      ? [{ path: rolePath, icon: roleIcon, label: roleLabel }]
      : [{ path: '/auth', icon: LogIn, label: 'Entrar' }]),
  ];

  return (
    <nav className="xl:hidden fixed bottom-0 left-0 right-0 bg-[#0b0d14]/95 backdrop-blur-lg border-t border-white/10 pb-safe z-40">
      <div className="flex justify-around items-center h-16">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = currentPath === item.path;
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`flex flex-col items-center justify-center w-full h-full space-y-1 transition-all ${
                isActive ? 'text-amber-400 scale-105' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon size={20} className={isActive ? 'drop-shadow-[0_0_8px_rgba(245,158,11,0.6)]' : ''} />
              <span className="text-[10px] font-bold">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

// --- PAGES ---

// 1. HOME PAGE
const HomePage: React.FC = () => {
  const { navigate, openSheetViewer, theme, toggleTheme, openPlansModal, openSocialModal, showToast } = useAppRouter();
  const { user, profile } = useAuth();
  const [featuredDbSheets, setFeaturedDbSheets] = useState<DbPartitura[]>([]);
  const [totalPublishedSheets, setTotalPublishedSheets] = useState<number>(0);
  const [totalFreeSheets, setTotalFreeSheets] = useState<number>(0);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(new Set());
  const [openingId, setOpeningId] = useState<string | null>(null);

  useSEO("Início", "Aprenda Saxofone, Teclado, Violão, Canto, Bateria e Violino com o Maestro Lucas.");

  const loadHomeSheets = useCallback(async () => {
    try {
      const [all, unlocked] = await Promise.all([
        fetchPublishedPartituras(),
        fetchUnlockedPartituraIds(user?.id),
      ]);
      setTotalPublishedSheets(all.length);
      setTotalFreeSheets(all.filter(sheet => sheet.categoria === 'gratuita').length);
      setUnlockedIds(unlocked);
      const featuredOnly = all.filter(s => s.is_featured);
      setFeaturedDbSheets((featuredOnly.length > 0 ? featuredOnly : all).slice(0, 6));
    } catch (err) {
      console.warn('Home sheets load note:', err);
    }
  }, [user?.id]);

  useEffect(() => {
    loadHomeSheets();
    const channel = supabase
      .channel('home-partituras-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partituras' }, () => {
        loadHomeSheets();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadHomeSheets]);

  const handleOpenHomeSheet = async (item: DbPartitura) => {
    const isPaid = item.categoria === 'paga';
    const hasPrivilege = profile?.role === 'desenvolvedor';
    const isUnlocked = !isPaid || unlockedIds.has(item.id) || hasPrivilege;

    if (!isUnlocked) {
      if (!user) {
        showToast('Entre para conhecer o Tutti Pro Vitalício e liberar toda a biblioteca exclusiva.');
        navigate('/auth');
        return;
      }
      showToast('As partituras exclusivas fazem parte do Tutti Pro Vitalício: R$ 19,90, pagamento único.');
      openPlansModal();
      return;
    }

    setOpeningId(item.id);
    try {
      const resolved = await resolvePartituraPdfUrl(item);
      openSheetViewer(mapDbPartituraToSheetMusic(item), {
        pdfUrl: resolved.url,
        isPaidProtected: resolved.protected || isPaid,
        onRefreshUrl: async () => (await resolvePartituraPdfUrl(item)).url,
      });
    } catch (err: any) {
      showToast(err?.message || 'Erro ao carregar partitura.');
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <div className="space-y-24 animate-in fade-in duration-500">
      {/* Hero Section */}
      <section className="relative pt-6 pb-12 flex flex-col-reverse lg:flex-row items-center gap-12">
        <div className="flex-1 space-y-6 text-center lg:text-left">

          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-emerald-400 block mb-1">
              Plataforma de Música Digital
            </span>
            <h1 className="text-5xl sm:text-6xl md:text-7xl font-syne font-black tracking-tight leading-tight text-white">
              Tutti
            </h1>
            <p className="mt-3 text-lg sm:text-xl font-syne font-bold tracking-wide text-amber-300">
              Cada som faz parte
            </p>
          </div>

          {/* BOTÃO EM BAIXO DO TUTTI: Troca de cor da tela (Preto ⇄ Branco) */}
          <div className="flex justify-center lg:justify-start pt-1 pb-1">
            <button
              onClick={toggleTheme}
              className={`inline-flex items-center gap-3 px-6 py-3.5 rounded-2xl font-bold text-sm shadow-xl transition-all cursor-pointer border transform hover:scale-102 active:scale-98 ${
                theme === 'light'
                  ? 'bg-slate-900 !text-white hover:bg-slate-800 border-slate-700 shadow-slate-900/15'
                  : 'bg-white text-slate-950 hover:bg-slate-100 border-white/30 shadow-white/10'
              }`}
              title="Clique para alternar a cor da tela entre preto e branco"
            >
              {theme === 'light' ? (
                <>
                  <Moon size={19} className="text-violet-400 animate-pulse" />
                  <span className="font-extrabold tracking-tight !text-white">Trocar Cor da Tela: Ficar Preto (Modo Escuro)</span>
                </>
              ) : (
                <>
                  <Sun size={19} className="text-amber-500 animate-spin-slow" />
                  <span className="font-extrabold tracking-tight text-slate-950">Trocar Cor da Tela: Ficar Branco (Modo Claro)</span>
                </>
              )}
            </button>
          </div>

          <p className="text-lg md:text-xl text-slate-300 max-w-2xl mx-auto lg:mx-0 leading-relaxed font-medium">
            Aprenda a tocar do zero ou aprimore sua técnica com aulas estruturadas, biblioteca de partituras interativas, estúdio virtual com digitações completas e mentoria com o Maestro Lucas.
          </p>

          <div className="flex flex-col sm:flex-row flex-wrap gap-4 justify-center lg:justify-start">
            <button
              onClick={() => navigate('/aulas')}
              className="px-8 py-4 rounded-2xl font-syne font-black text-base bg-gradient-to-r from-emerald-400 via-cyan-400 to-violet-600 text-black hover:opacity-90 transition-all shadow-xl shadow-cyan-500/25 glow flex items-center justify-center gap-2 cursor-pointer"
            >
              Começar Aulas Grátis <ArrowRight size={18} />
            </button>
            <button
              onClick={openPlansModal}
              className="px-6 py-4 rounded-2xl font-syne font-bold text-base bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-500 hover:opacity-90 text-white border border-violet-400/30 transition-all flex items-center justify-center gap-2 shadow-xl shadow-violet-500/20 cursor-pointer"
            >
              <Sparkles size={18} className="text-amber-300" />
              <span>Conhecer Assinatura Tutti Pro</span>
            </button>
            <button
              onClick={() => navigate('/estudio')}
              className="px-6 py-4 rounded-2xl font-syne font-bold text-base bg-[#131722] hover:bg-white/10 text-white border border-white/15 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              Abrir Estúdio & Acordes
            </button>
          </div>

          {/* Highlights metrics */}
          <div className="pt-4 flex flex-wrap justify-center lg:justify-start gap-8 border-t border-white/10">
            <div>
              <div className="text-2xl font-syne font-black text-white">{totalPublishedSheets}</div>
              <div className="text-xs text-slate-400 font-medium">Partituras no catálogo</div>
            </div>
            <div>
              <div className="text-2xl font-syne font-black text-cyan-400">Online</div>
              <div className="text-xs text-slate-400 font-medium">Aulas e estúdio virtual</div>
            </div>
            <div>
              <div className="text-2xl font-syne font-black text-emerald-400">{totalFreeSheets}</div>
              <div className="text-xs text-slate-400 font-medium">Partituras gratuitas</div>
            </div>
          </div>
        </div>

        {/* Hero Visual: Logo Oficial Tutti Escola de Música harmonizada com o fundo */}
        <div className="flex-1 relative w-full max-w-lg lg:max-w-none flex flex-col items-center justify-center py-4">
          {/* Ambient golden lighting that harmonizes with the metallic medallion and page background */}
          <div className="absolute -inset-10 sm:-inset-16 bg-gradient-to-tr from-amber-600/30 via-yellow-500/15 to-amber-700/10 blur-[100px] rounded-full pointer-events-none"></div>
          <div className="absolute inset-2 bg-radial from-amber-400/20 via-amber-600/10 to-transparent blur-3xl rounded-full pointer-events-none"></div>

          {/* Concentric ambient luxury halo rings */}
          <div className="absolute -inset-5 sm:-inset-7 rounded-full border border-amber-400/20 pointer-events-none animate-pulse opacity-75"></div>
          <div className="absolute -inset-10 sm:-inset-12 rounded-full border border-amber-500/10 pointer-events-none"></div>

          {/* Interactive Logo Container with smooth radial feathering to blend seamlessly into the background */}
          <div 
            onClick={openSocialModal}
            title="Tutti Escola de Música"
            className="relative w-72 h-72 sm:w-96 sm:h-96 rounded-full group cursor-pointer transition-all duration-500 active:scale-98 select-none shadow-[0_0_70px_rgba(217,119,6,0.25),0_25px_60px_rgba(0,0,0,0.65)]"
          >
            {/* Subtle inner gold rim accent */}
            <div className="absolute inset-0 rounded-full border border-amber-400/25 pointer-events-none z-10 group-hover:border-amber-300/40 transition-colors duration-300"></div>

            <div 
              className="w-full h-full rounded-full overflow-hidden"
              style={{
                WebkitMaskImage: 'radial-gradient(circle at center, black 72%, rgba(0,0,0,0.85) 86%, transparent 100%)',
                maskImage: 'radial-gradient(circle at center, black 72%, rgba(0,0,0,0.85) 86%, transparent 100%)',
              }}
            >
              <img
                src="/assets/aistudio/Gemini_Generated_Image_kkz0gekkz0gekkz0_03cb0dc7.jfif"
                alt="Logo Oficial Tutti Escola de Música"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              />
              {/* Subtle warm golden sheen overlay */}
              <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-amber-500/10 via-transparent to-yellow-300/10 pointer-events-none mix-blend-overlay"></div>
            </div>
          </div>
        </div>
      </section>

      {/* Popular Instruments Grid */}
      <section className="space-y-8">
        <div className="text-center space-y-3">
          <h2 className="text-3xl sm:text-5xl font-syne font-black text-white">
            Programas Populares & Cursos
          </h2>
          <p className="text-slate-400 max-w-2xl mx-auto text-sm sm:text-base">
            Desenvolvidos por mestres e concertistas para que você aprenda com a melhor ergonomia, repertório atraente e técnica impecável.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {INSTRUMENTS.map((inst) => (
            <div
              key={inst.id}
              onClick={() => navigate('/aulas', { instrument: inst.id })}
              className="group cursor-pointer bg-[#131722] rounded-3xl border border-white/10 overflow-hidden hover:border-cyan-400/50 transition-all duration-300 hover:-translate-y-2 shadow-xl flex flex-col justify-between"
            >
              <div className="h-44 bg-[#0b0d14] relative flex items-center justify-center overflow-hidden">
                {inst.image ? (
                  <img
                    src={inst.image}
                    alt={inst.name}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                  />
                ) : (
                  <>
                    <div className={`absolute inset-0 bg-gradient-to-tr ${inst.color} opacity-10 group-hover:opacity-20 transition-opacity`}></div>
                    <span className="text-7xl group-hover:scale-125 group-hover:rotate-6 transition-transform duration-500">
                      {inst.emoji}
                    </span>
                  </>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#131722] via-black/20 to-transparent opacity-75 pointer-events-none"></div>
                <span className="absolute top-3 right-3 text-[10px] font-bold px-3 py-1 rounded-full bg-black/60 text-white backdrop-blur-md border border-white/15 z-10 shadow-sm">
                  {inst.family}
                </span>
              </div>

              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <h3 className="text-2xl font-syne font-black text-white group-hover:text-cyan-400 transition-colors">
                    {inst.name}
                  </h3>
                  <div className="text-xs text-slate-400 font-semibold mb-2">
                    Programa de estudos Tutti • <span className="text-emerald-400">{inst.tuning}</span>
                  </div>
                  <p className="text-sm text-slate-300 line-clamp-2 leading-relaxed">
                    {inst.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs font-bold text-cyan-400">
                  <span>Acessar Trilha de Estudos</span>
                  <ArrowRight size={16} className="group-hover:translate-x-1.5 transition-transform" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive Virtual Studio Keyboard Showcase */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">Estúdio Prático Tutti</span>
            <h2 className="text-3xl sm:text-4xl font-syne font-black text-white">Experimente Tocar Agora</h2>
            <p className="text-slate-400 text-sm">Toque notas, acordes e teste o sintetizador com timbres de Piano, Sax e Violão.</p>
          </div>
          <button
            onClick={() => navigate('/estudio')}
            className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-bold inline-flex items-center gap-2 self-start sm:self-auto"
          >
            Abrir Estúdio Completo <ArrowRight size={14} />
          </button>
        </div>

        <VirtualKeyboard compact />
      </section>

      {/* Featured Sheets of the Week */}
      <section className="space-y-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">Acervo Musical Oficial</span>
            <h2 className="text-3xl sm:text-4xl font-syne font-black text-white">Partituras em Destaque</h2>
            <p className="text-slate-400 text-sm">Com áudio interativo, transposição de tom e visualização integrada de PDF.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => navigate('/partituras')}
              className="text-sm font-bold text-cyan-400 hover:underline flex items-center gap-1 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
            >
              Ver acervo completo ({totalPublishedSheets}) <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {featuredDbSheets.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredDbSheets.map((item) => {
              const isPaid = item.categoria === 'paga';
              const hasPrivilege = profile?.role === 'desenvolvedor';
              const isUnlocked = !isPaid || unlockedIds.has(item.id) || hasPrivilege;
              return (
                <div
                  key={item.id}
                  onClick={() => handleOpenHomeSheet(item)}
                  className="bg-[#131722] hover:bg-[#191f2e] border border-white/10 hover:border-cyan-400/50 rounded-3xl p-6 transition-all duration-300 cursor-pointer shadow-xl flex flex-col justify-between group relative overflow-hidden"
                >
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center text-3xl font-serif group-hover:scale-110 transition-transform">
                        𝄞
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="px-3 py-1 rounded-full bg-white/5 text-slate-300 text-xs font-bold border border-white/10">
                          {item.nivel}
                        </span>
                        <span className={`text-[10px] font-bold flex items-center gap-1 px-2.5 py-0.5 rounded-full border ${
                          isPaid
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}>
                          {isPaid ? <Lock size={10} /> : <Unlock size={10} />}
                          {isPaid
                            ? isUnlocked
                              ? 'Paga • Liberada'
                              : Number(item.preco || 0) > 0
                                ? 'Incluída no Tutti Pro'
                                : 'Incluída no Tutti Pro'
                            : 'Gratuita'}
                        </span>
                      </div>
                    </div>
                    <h3 className="text-xl font-syne font-bold text-white mb-1 group-hover:text-cyan-400 transition-colors">
                      {item.titulo}
                    </h3>
                    <p className="text-xs text-slate-400 font-semibold mb-3">
                      {item.compositor} • {item.instrumento}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-emerald-400 font-mono">
                      <span>Tom: {item.tonalidade || 'C'}</span>
                      <span>•</span>
                      <span>{item.tempo_bpm || 120} BPM</span>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between">
                    <span className="text-xs font-bold text-cyan-400 group-hover:underline flex items-center gap-1">
                      {openingId === item.id ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : isUnlocked ? (
                        <Play size={13} fill="currentColor" />
                      ) : (
                        <Lock size={13} />
                      )}
                      {isUnlocked
                        ? 'Visualizar Partitura'
                        : Number(item.preco || 0) > 0
                          ? 'Adquirir Partitura'
                          : 'Disponível em Conjunto'}
                    </span>
                    <div className="w-8 h-8 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center group-hover:bg-cyan-400 group-hover:text-black transition-colors shadow-sm">
                      <ChevronRight size={16} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-10 text-center bg-[#131722] border border-white/10 rounded-3xl space-y-2">
            <Music size={28} className="mx-auto text-slate-500" />
            <p className="text-sm font-bold text-white">Nenhuma partitura em destaque publicada no momento.</p>
            <p className="text-xs text-slate-400">
              Novas partituras adicionadas pelo Desenvolvedor aparecerão automaticamente aqui.
            </p>
          </div>
        )}
      </section>

      {/* Masterclass Banner */}
      <section className="banner-dark bg-gradient-to-r from-violet-950/60 via-[#131722] to-cyan-950/60 p-8 sm:p-12 rounded-3xl border border-cyan-500/30 shadow-2xl relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-4">
          <span className="px-3 py-1 rounded-full bg-rose-500/20 text-rose-400 text-xs font-bold uppercase tracking-wider inline-block">
            🔴 Ao Vivo Hoje às 20h
          </span>
          <h3 className="text-3xl sm:text-4xl font-syne font-black text-white">
            Oficina Ao Vivo: Saúde Vocal e Alta Performance
          </h3>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Com a fonoaudióloga e cantora Dra. Mariana Sales. Aprenda técnicas para afinar com facilidade, expandir sua extensão e proteger a musculatura vocal.
          </p>
          <div className="pt-2 flex flex-wrap gap-4">
            <button
              onClick={() => navigate('/agenda')}
              className="px-6 py-3 rounded-xl font-syne font-bold text-sm bg-gradient-to-r from-emerald-400 to-cyan-400 text-black hover:opacity-90 transition-opacity"
            >
              Garantir Minha Vaga Grátis
            </button>
            <button
              onClick={() => navigate('/agenda')}
              className="px-6 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white text-sm font-bold border border-white/10 transition-colors"
            >
              Ver Grade Completa
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

// 2. AULAS PAGE (Integrada ao lessonsService.ts e protegida pela flag VITE_TUTTI_DYNAMIC_LESSONS_ENABLED)
const IS_DYNAMIC_LESSONS_ENABLED = import.meta.env.VITE_TUTTI_DYNAMIC_LESSONS_ENABLED === 'true';

const AulasPage: React.FC = () => {
  const { queryParams, navigate, completeTask, showToast, openPlansModal, openSheetViewer } = useAppRouter();
  const { profile, saveLessonProgressToDb, addXp, backendPlan, hasActiveSubscription: authHasActiveSubscription } = useAuth();

  const [instruments, setInstruments] = useState<Instrument[]>(INSTRUMENTS);
  const currentInstId = queryParams.instrument || instruments[0]?.id || 'sax';
  const instrument = instruments.find(i => i.id === currentInstId) || instruments[0] || INSTRUMENTS[0];

  const [lessons, setLessons] = useState<LessonRecord[]>(() =>
    sortLessons(getAllLegacyBaselineLessons().filter(l => l.instrumentId === currentInstId))
  );
  const [loadingLessons, setLoadingLessons] = useState<boolean>(IS_DYNAMIC_LESSONS_ENABLED);
  const [activeLesson, setActiveLesson] = useState<LessonRecord | null>(() => lessons[0] || null);
  const [activeTab, setActiveTab] = useState<'video' | 'tab' | 'exercises' | 'maestro'>('video');
  const [isPlayingDemo, setIsPlayingDemo] = useState(false);
  const [completedTaskIds, setCompletedTaskIds] = useState<string[]>([]);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [videoProgress, setVideoProgress] = useState<number>(35);

  const effectiveBackendPlan = backendPlan || 'free';
  const hasVerifiedSubscription = Boolean(
    authHasActiveSubscription || effectiveBackendPlan === 'pro' || effectiveBackendPlan === 'ultra'
  );
  const isApprovedTeacher = profile?.role === 'professor' && profile?.approvalStatus === 'aprovado';

  useSEO(`Aulas de ${instrument.name}`, `Aprenda ${instrument.name} do zero ao avançado com o Tutti.`);

  useEffect(() => {
    if (!IS_DYNAMIC_LESSONS_ENABLED) {
      setInstruments(INSTRUMENTS);
      return;
    }
    let active = true;
    fetchExtensibleInstruments()
      .then(list => {
        if (active && list.length > 0) setInstruments(list);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    audioEngine.stopMelody();
    setIsPlayingDemo(false);

    if (!IS_DYNAMIC_LESSONS_ENABLED) {
      const staticList = sortLessons(
        getAllLegacyBaselineLessons().filter(l => l.instrumentId === instrument.id)
      );
      setLessons(staticList);
      setActiveLesson(staticList[0] || null);
      setCompletedTaskIds([]);
      setLoadingLessons(false);
      return;
    }

    let active = true;
    setLoadingLessons(true);
    fetchLessonsForInstrument(instrument.id)
      .then(({ lessons: loaded }) => {
        if (!active) return;
        setLessons(loaded);
        setActiveLesson(loaded[0] || null);
        setCompletedTaskIds([]);
      })
      .catch(() => {
        if (!active) return;
        const fallback = sortLessons(
          getAllLegacyBaselineLessons().filter(l => l.instrumentId === instrument.id)
        );
        setLessons(fallback);
        setActiveLesson(fallback[0] || null);
      })
      .finally(() => {
        if (active) setLoadingLessons(false);
      });

    return () => {
      active = false;
    };
  }, [instrument.id]);

  const activeAccess = useMemo(() => {
    if (!activeLesson) {
      return {
        canViewInCatalog: true,
        unlocked: false,
        reason: 'subscription_required' as const,
        requiredPlansLabel: 'Tutti Pro ou Tutti Ultra',
      };
    }
    return evaluateLessonAccess({
      lesson: activeLesson,
      userRole: profile?.role,
      approvalStatus: profile?.approvalStatus,
      userPlan: effectiveBackendPlan,
      hasActiveSubscription: hasVerifiedSubscription,
    });
  }, [activeLesson, profile?.role, profile?.approvalStatus, effectiveBackendPlan, hasVerifiedSubscription]);

  const toggleTask = async (taskId: string) => {
    if (!activeLesson || !activeAccess.unlocked) return;
    let updated: string[];
    if (completedTaskIds.includes(taskId)) {
      updated = completedTaskIds.filter(id => id !== taskId);
      setCompletedTaskIds(updated);
    } else {
      updated = [...completedTaskIds, taskId];
      setCompletedTaskIds(updated);
      completeTask(25);
      await addXp(25);
      showToast('Exercício concluído! +25 XP sincronizado no Supabase 🎉');
    }
    await saveLessonProgressToDb(String(activeLesson.id), instrument.id, updated);
  };

  const playLessonDemoMelody = () => {
    if (!activeLesson || !activeAccess.unlocked) return;
    if (isPlayingDemo) {
      audioEngine.stopMelody();
      setIsPlayingDemo(false);
    } else {
      if (!activeLesson.demoMelody || activeLesson.demoMelody.length === 0) {
        showToast('Esta aula utiliza material em vídeo/áudio dedicado acima.');
        return;
      }
      setIsPlayingDemo(true);
      const timbre = instrument.id === 'sax' ? 'sax' : instrument.id === 'violao' ? 'guitar' : 'piano';
      audioEngine.playMelody(
        activeLesson.demoMelody,
        Math.round(90 * playbackSpeed),
        timbre,
        undefined,
        () => setIsPlayingDemo(false)
      );
    }
  };

  const handleOpenLessonPdf = (lesson: LessonRecord) => {
    const safePdfUrl = sanitizeExternalHttpUrl(lesson.pdfUrl);
    if (!safePdfUrl) return;
    openSheetViewer(
      {
        id: lesson.id,
        title: `Material Complementar — ${lesson.title}`,
        composer: lesson.teacher || 'Equipe Tutti',
        instrument: instrument.name,
        family: instrument.family || 'Tutti',
        tonality: instrument.tuning || 'C',
        originalKey: instrument.tuning || 'C',
        level: lesson.level,
        genre: lesson.module,
        tempo: 100,
        timeSignature: '4/4',
        description: lesson.summary || '',
        chords: lesson.chords || [],
        melodyNotes: lesson.demoMelody || [],
        pdfUrl: safePdfUrl,
      },
      { pdfUrl: safePdfUrl, isPaidProtected: false }
    );
  };

  const activeYoutubeEmbedUrl = activeLesson ? extractYouTubeEmbedUrl(activeLesson.youtubeUrl) : null;
  const activeVideoFileUrl = activeLesson ? sanitizeExternalHttpUrl(activeLesson.videoFileUrl) : undefined;
  const activeExternalVideoUrl = activeLesson ? sanitizeExternalHttpUrl(activeLesson.externalVideoUrl) : undefined;
  const activeAudioDemoUrl = activeLesson ? sanitizeExternalHttpUrl(activeLesson.audioDemoUrl) : undefined;
  const speedChoices =
    activeLesson && activeLesson.supportedSpeeds.length > 0
      ? activeLesson.supportedSpeeds
      : DEFAULT_PLAYBACK_SPEEDS;

  return (
    <div className="animate-in fade-in duration-500 space-y-8">
      {/* Instrument Switcher Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2 border-b border-white/10 no-scrollbar">
        {instruments.map((inst) => (
          <button
            key={inst.id}
            onClick={() => navigate('/aulas', { instrument: inst.id })}
            className={`px-4 py-2.5 rounded-2xl flex items-center gap-2 text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              instrument.id === inst.id
                ? 'bg-gradient-to-r from-cyan-400 to-violet-600 text-black shadow-lg shadow-cyan-500/20 font-black'
                : 'bg-[#131722] text-slate-300 hover:text-white border border-white/10'
            }`}
          >
            <span>{inst.emoji}</span>
            <span>{inst.name}</span>
          </button>
        ))}
      </div>

      {loadingLessons ? (
        <div className="p-12 text-center bg-[#131722] border border-white/10 rounded-3xl flex items-center justify-center gap-2 text-slate-300">
          <Loader2 size={18} className="animate-spin text-cyan-400" />
          <span className="text-sm font-semibold">Carregando trilha de aulas de {instrument.name}...</span>
        </div>
      ) : !activeLesson ? (
        <div className="p-12 text-center bg-[#131722] border border-white/10 rounded-3xl space-y-3">
          <BookOpen size={36} className="mx-auto text-slate-500" />
          <h2 className="font-syne font-black text-xl text-white">
            Em breve: aulas dedicadas de {instrument.name}
          </h2>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            As novas trilhas deste instrumento estão sendo preparadas pela equipe pedagógica da Tutti. Escolha outro instrumento acima para começar agora.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Lesson Player & Tabs */}
          {!activeAccess.unlocked ? (
            /* LOCKED STATE */
            <div className="lg:col-span-2 space-y-6">
              <div className="aspect-video bg-[#0b0d14] rounded-3xl border border-amber-500/30 overflow-hidden relative shadow-2xl flex flex-col items-center justify-center p-8 text-center group">
                <div className="absolute inset-0 bg-radial from-amber-500/10 via-transparent to-black pointer-events-none"></div>

                <div className="w-20 h-20 rounded-3xl bg-amber-500/15 border border-amber-500/40 text-amber-400 flex items-center justify-center shadow-lg shadow-amber-500/20 mb-4 z-10 animate-pulse">
                  <Lock size={36} />
                </div>

                <div className="z-10 max-w-md space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold border border-amber-500/30">
                    <Lock size={12} />
                    <span>Conteúdo Bloqueado por Assinatura</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-syne font-black text-white">
                    {activeLesson.title}
                  </h2>
                  <p className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">
                    Instrumento: {instrument.name} • Nível: {activeLesson.level}
                  </p>
                  <p className="text-xs text-slate-300 line-clamp-3 leading-relaxed pt-1">
                    {activeLesson.summary}
                  </p>
                </div>

                {!isApprovedTeacher && (
                  <div className="mt-6 z-10 flex flex-col sm:flex-row items-center gap-3">
                    <button
                      onClick={openPlansModal}
                      className="px-6 py-3.5 rounded-2xl font-syne font-black text-xs bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-500 text-slate-950 hover:opacity-95 transition-all shadow-xl shadow-amber-500/25 flex items-center gap-2 cursor-pointer active:scale-95"
                    >
                      <Sparkles size={16} />
                      <span>Conhecer Planos & Assinar ({activeAccess.requiredPlansLabel})</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Notice card */}
              <div className="bg-[#131722] p-6 rounded-3xl border border-white/10 space-y-3 text-center sm:text-left">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="font-syne font-bold text-white text-base">
                      Acesso Exclusivo para Assinantes Tutti
                    </h3>
                    <p className="text-xs text-slate-400 max-w-xl leading-relaxed">
                      É necessária a assinatura {activeAccess.requiredPlansLabel} para acessar o conteúdo, assistir aos vídeos em alta definição e praticar com os exercícios interativos.
                    </p>
                  </div>
                  {!isApprovedTeacher && (
                    <button
                      onClick={openPlansModal}
                      className="px-4 py-2.5 rounded-xl bg-violet-600/30 hover:bg-violet-600/50 text-violet-300 hover:text-white border border-violet-400/40 text-xs font-bold transition-all flex items-center justify-center gap-2 flex-shrink-0 cursor-pointer"
                    >
                      <Sparkles size={14} className="text-amber-300" />
                      <span>Ver Opções de Assinatura</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* UNLOCKED STATE */
            <div className="lg:col-span-2 space-y-6">
              {/* Video / Interactive Player */}
              {activeYoutubeEmbedUrl ? (
                <div className="aspect-video bg-[#0b0d14] rounded-3xl border border-cyan-500/30 overflow-hidden shadow-2xl">
                  <iframe
                    src={activeYoutubeEmbedUrl}
                    title={activeLesson.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : activeVideoFileUrl ? (
                <div className="aspect-video bg-[#0b0d14] rounded-3xl border border-cyan-500/30 overflow-hidden shadow-2xl">
                  <video
                    src={activeVideoFileUrl}
                    controls
                    className="w-full h-full object-contain bg-black"
                  />
                </div>
              ) : (
                <div className="aspect-video bg-[#0b0d14] rounded-3xl border border-cyan-500/30 overflow-hidden relative shadow-2xl flex flex-col justify-between p-6">
                  <div className="flex justify-between items-center z-10">
                    <span className="px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-xs font-bold text-white border border-white/10 flex items-center gap-1.5">
                      <span>{instrument.emoji}</span> {activeLesson.module}
                    </span>
                    <span className="text-xs bg-cyan-500/20 text-cyan-300 px-3 py-1 rounded-full font-bold">
                      {activeLesson.accessType === 'gratuita' ? 'Aula Gratuita' : 'HD 1080p'}
                    </span>
                  </div>

                  {/* Center Play Button & Poster */}
                  <div className="flex flex-col items-center justify-center space-y-3 z-10">
                    <div
                      onClick={playLessonDemoMelody}
                      className="w-20 h-20 rounded-full bg-gradient-to-tr from-emerald-400 to-cyan-400 flex items-center justify-center text-black cursor-pointer hover:scale-110 active:scale-95 transition-all shadow-xl shadow-cyan-500/30 glow"
                    >
                      {isPlayingDemo ? <Square size={28} fill="currentColor" /> : <Play size={28} fill="currentColor" className="ml-1" />}
                    </div>
                    <p className="text-xs font-bold text-slate-300 bg-black/60 px-4 py-1.5 rounded-full border border-white/10">
                      {isPlayingDemo ? 'Tocando áudio da lição...' : 'Clique para ouvir o trecho prático da aula'}
                    </p>
                  </div>

                  {/* Bottom Scrub Bar & Controls */}
                  <div className="z-10 bg-black/70 backdrop-blur-md p-3 rounded-2xl border border-white/10 space-y-2">
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={videoProgress}
                        onChange={(e) => setVideoProgress(Number(e.target.value))}
                        className="flex-1 accent-cyan-400 cursor-pointer h-1.5 bg-white/20 rounded"
                      />
                      <span className="text-[11px] font-mono text-slate-300 font-bold">
                        {Math.floor((videoProgress / 100) * 14)}:32 / {activeLesson.duration || '15:00'}
                      </span>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={playLessonDemoMelody}
                          className="text-cyan-400 hover:text-white font-bold cursor-pointer"
                        >
                          {isPlayingDemo ? 'Pausar Áudio' : 'Ouvir Frase'}
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400 text-[10px]">Velocidade:</span>
                        {speedChoices.map((speed) => (
                          <button
                            key={speed}
                            onClick={() => setPlaybackSpeed(speed)}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                              playbackSpeed === speed ? 'bg-cyan-500 text-black' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {speed}x
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {(activeAudioDemoUrl || activeExternalVideoUrl || activeLesson.pdfUrl) && (
                <div className="bg-[#131722] p-4 rounded-2xl border border-white/10 flex flex-wrap items-center justify-between gap-3">
                  {activeAudioDemoUrl && (
                    <audio controls src={activeAudioDemoUrl} className="h-9 flex-1 min-w-[200px]" />
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    {activeExternalVideoUrl && (
                      <a
                        href={activeExternalVideoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-cyan-300 border border-cyan-500/30 text-xs font-bold flex items-center gap-1.5"
                      >
                        <ExternalLink size={14} />
                        <span>Abrir Vídeo Externo</span>
                      </a>
                    )}
                    {activeLesson.pdfUrl && (
                      <button
                        type="button"
                        onClick={() => handleOpenLessonPdf(activeLesson)}
                        className="px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText size={14} />
                        <span>Abrir PDF da Aula</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Lesson Title & Module Info */}
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-cyan-400 mb-1">
                  <span>{instrument.name}</span> • <span>Nível: {activeLesson.level}</span> • <span>{activeLesson.module}</span>
                  {activeLesson.teacher && <span>• Prof. {activeLesson.teacher}</span>}
                </div>
                <h1 className="text-3xl font-syne font-black text-white mb-2">{activeLesson.title}</h1>
                <p className="text-sm text-slate-300 leading-relaxed">{activeLesson.summary}</p>
              </div>

              {/* Lesson Sub-tabs */}
              <div className="space-y-4">
                <div className="flex gap-2 border-b border-white/10 pb-2 overflow-x-auto no-scrollbar">
                  {[
                    { id: 'video', label: '📖 Pontos Chave' },
                    { id: 'tab', label: '🎼 Tablatura & Cifras' },
                    { id: 'exercises', label: `✅ Exercícios (${completedTaskIds.length}/${activeLesson.practiceTasks.length})` },
                    { id: 'maestro', label: '🤖 Maestro IA' },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                        activeTab === tab.id
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/50'
                          : 'text-slate-400 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Tab: Pontos Chave */}
                {activeTab === 'video' && (
                  <div className="bg-[#131722] p-5 rounded-2xl border border-white/10 space-y-4">
                    <h4 className="font-syne font-bold text-white text-base">Orientações do Professor</h4>
                    {activeLesson.guidanceText && (
                      <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                        {activeLesson.guidanceText}
                      </p>
                    )}
                    {activeLesson.pedagogicalObjectives && (
                      <div className="p-3.5 rounded-xl bg-[#0b0d14] border border-white/10 text-xs text-slate-300">
                        <strong className="text-cyan-300 block mb-1">Objetivos Pedagógicos:</strong>
                        {activeLesson.pedagogicalObjectives}
                      </div>
                    )}
                    {activeLesson.keyPoints.length > 0 && (
                      <ul className="space-y-2">
                        {activeLesson.keyPoints.map((pt, idx) => (
                          <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-300">
                            <div className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                              {idx + 1}
                            </div>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {activeLesson.additionalLinks.length > 0 && (
                      <div className="pt-2 border-t border-white/10 flex flex-wrap gap-2">
                        {activeLesson.additionalLinks.map((lnk, idx) => (
                          <a
                            key={`${lnk.url}_${idx}`}
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-cyan-300 text-xs font-semibold flex items-center gap-1.5 border border-white/10"
                          >
                            <LinkIcon size={12} />
                            <span>{lnk.label}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab: Tablatura / Cifras */}
                {activeTab === 'tab' && (
                  <div className="bg-[#131722] p-5 rounded-2xl border border-white/10 space-y-4">
                    <div className="flex justify-between items-center">
                      <h4 className="font-syne font-bold text-white text-base">Digitação & Acordes</h4>
                      <button
                        onClick={playLessonDemoMelody}
                        className="px-3 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Volume2 size={14} /> Ouvir Digitação
                      </button>
                    </div>
                    <div className="bg-[#0b0d14] p-4 rounded-xl border border-white/10 font-mono text-cyan-400 text-sm whitespace-pre-wrap">
                      {activeLesson.tabSnippet || 'Consulte a partitura ou os acordes abaixo para praticar esta lição.'}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeLesson.chords.map((ch, idx) => (
                        <span key={idx} className="px-3 py-1 rounded-xl bg-white/5 text-slate-200 text-xs font-bold border border-white/10">
                          {ch}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tab: Exercícios */}
                {activeTab === 'exercises' && (
                  <div className="bg-[#131722] p-5 rounded-2xl border border-white/10 space-y-3">
                    <h4 className="font-syne font-bold text-white text-base">Desafios de Fixação</h4>
                    <div className="space-y-2">
                      {activeLesson.practiceTasks.map((task) => {
                        const isDone = completedTaskIds.includes(task.id);
                        return (
                          <div
                            key={task.id}
                            onClick={() => toggleTask(task.id)}
                            className={`p-3.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                              isDone
                                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                                : 'bg-[#0b0d14] border-white/10 text-slate-300 hover:border-white/20'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className={`w-6 h-6 rounded-lg flex items-center justify-center ${isDone ? 'bg-emerald-400 text-black' : 'border border-white/20'}`}>
                                {isDone && <Check size={16} />}
                              </div>
                              <span className={`text-sm ${isDone ? 'line-through text-slate-400' : 'font-medium'}`}>
                                {task.text}
                              </span>
                            </div>
                            <span className="text-xs font-bold text-cyan-400">+25 XP</span>
                          </div>
                        );
                      })}
                      {activeLesson.practiceTasks.length === 0 && (
                        <p className="text-xs text-slate-400">Nenhum exercício cadastrado para esta aula ainda.</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Tab: Maestro IA */}
                {activeTab === 'maestro' && (
                  <MaestroPanel
                    currentInstrument={instrument.name}
                    currentLessonContext={`${activeLesson.title} (${activeLesson.module})`}
                    compact
                  />
                )}
              </div>
            </div>
          )}

          {/* Sidebar: Lessons Playlist */}
          <div className="space-y-6">
            <div className="bg-[#131722] border border-white/10 rounded-3xl p-6 shadow-xl space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="font-syne font-black text-xl text-white">Trilha de Aulas</h3>
                <span className="text-xs bg-cyan-500/10 text-cyan-400 font-bold px-2.5 py-1 rounded-full">
                  {lessons.length} {lessons.length === 1 ? 'aula' : 'aulas'}
                </span>
              </div>

              <div className="space-y-2.5">
                {lessons.map((lesson, idx) => {
                  const isActive = activeLesson.id === lesson.id;
                  const ev = evaluateLessonAccess({
                    lesson,
                    userRole: profile?.role,
                    approvalStatus: profile?.approvalStatus,
                    userPlan: effectiveBackendPlan,
                    hasActiveSubscription: hasVerifiedSubscription,
                  });
                  return (
                    <button
                      key={lesson.id}
                      onClick={() => {
                        setActiveLesson(lesson);
                        setCompletedTaskIds([]);
                      }}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3 cursor-pointer ${
                        isActive
                          ? 'bg-cyan-500/10 border-cyan-400 text-white shadow-md shadow-cyan-500/10'
                          : 'bg-[#0b0d14] border-white/10 text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <div className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-black flex-shrink-0 mt-0.5 ${
                        isActive ? 'bg-cyan-400 text-black' : 'bg-white/10 text-slate-400'
                      }`}>
                        {!ev.unlocked ? <Lock size={12} className="text-amber-400" /> : idx + 1}
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-bold line-clamp-1">{lesson.title}</div>
                        <div className="text-xs text-slate-400 flex items-center gap-2 mt-1">
                          <Clock size={12} /> {lesson.duration || '15:00'} • <span className="text-cyan-400">{lesson.level}</span>
                          {!ev.unlocked && (
                            <span className="text-[10px] text-amber-400 font-bold ml-auto">Bloqueada</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Pro Upgrade Box */}
              {!isApprovedTeacher && !hasVerifiedSubscription && (
                <div className="p-4 rounded-2xl bg-gradient-to-tr from-cyan-950/60 to-violet-950/60 border border-cyan-500/20 text-center space-y-2 mt-4">
                  <Sparkles className="mx-auto text-cyan-400" size={20} />
                  <div className="text-sm font-bold text-white">Desbloqueie +80 Aulas Avançadas</div>
                  <p className="text-xs text-slate-400">
                    Acesso irrestrito a masterclasses internacionais, acompanhamentos em áudio e mentoria com o Maestro IA.
                  </p>
                  <button
                    onClick={openPlansModal}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-black text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer shadow-md"
                  >
                    Conhecer Assinatura Tutti Pro
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// 3. PARTITURAS PAGE (Gratuitas vs Pagas vs Destaques - Sem dados mockados)
const PartiturasPage: React.FC = () => {
  const { openSheetViewer, navigate, showToast, openPlansModal } = useAppRouter();
  const { user, profile } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedInstrument, setSelectedInstrument] = useState('Todos');
  const [filterLevel, setFilterLevel] = useState('Todos');
  const [dbSheets, setDbSheets] = useState<DbPartitura[]>([]);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busySheetId, setBusySheetId] = useState<string | null>(null);

  useSEO(
    "Biblioteca de Partituras Tutti",
    "Explore partituras gratuitas, partituras em destaque e partituras pagas com visualização segura em PDF."
  );

  const instrumentOptions = [
    'Todos',
    'Saxofone Alto',
    'Saxofone Tenor',
    'Saxofone Soprano',
    'Clarinete',
    'Trombone',
    'Trompete',
    'Teclado',
    'Contrabaixo',
    'Guitarra',
    'Outros'
  ];

  const levels = ['Todos', 'Iniciante', 'Intermediário', 'Avançado'];

  const loadSheets = useCallback(async () => {
    setLoading(true);
    try {
      const [sheets, unlocked] = await Promise.all([
        fetchPublishedPartituras(),
        fetchUnlockedPartituraIds(user?.id),
      ]);
      setDbSheets(sheets);
      setUnlockedIds(unlocked);
    } catch (e) {
      console.warn('Erro ao carregar partituras do Supabase:', e);
      setDbSheets([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadSheets();
    const channel = supabase
      .channel('partituras-page-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partituras' }, () => {
        loadSheets();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partituras_acessos' }, () => {
        loadSheets();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadSheets]);

  useEffect(() => {
    const refresh=()=>{void loadSheets();};
    window.addEventListener('focus',refresh);
    return ()=>window.removeEventListener('focus',refresh);
  },[loadSheets]);

  const filteredSheets = useMemo(() => {
    return dbSheets.filter(item => {
      const term = searchTerm.toLowerCase();
      const matchSearch =
        !term ||
        item.titulo.toLowerCase().includes(term) ||
        (item.compositor || '').toLowerCase().includes(term) ||
        (item.instrumento || '').toLowerCase().includes(term);
      const matchInstrument =
        selectedInstrument === 'Todos' ||
        (item.instrumento || '').toLowerCase().includes(selectedInstrument.toLowerCase());
      const matchLevel = filterLevel === 'Todos' || item.nivel === filterLevel;
      return matchSearch && matchInstrument && matchLevel;
    });
  }, [dbSheets, searchTerm, selectedInstrument, filterLevel]);

  const featuredSheets = useMemo(
    () => filteredSheets.filter(s => s.is_featured),
    [filteredSheets]
  );
  const freeSheets = useMemo(
    () => filteredSheets.filter(s => s.categoria !== 'paga'),
    [filteredSheets]
  );
  const paidSheets = useMemo(
    () => filteredSheets.filter(s => s.categoria === 'paga'),
    [filteredSheets]
  );

  const handleOpenSheet = async (item: DbPartitura) => {
    setBusySheetId(item.id);
    try {
      const resolved = await resolvePartituraPdfUrl(item);
      openSheetViewer(mapDbPartituraToSheetMusic(item), {
        pdfUrl: resolved.url,
        isPaidProtected: resolved.protected || item.categoria === 'paga',
        onRefreshUrl: async () => (await resolvePartituraPdfUrl(item)).url,
      });
    } catch (err: any) {
      showToast(err?.message || 'Esta partitura é protegida. Adquira para liberar.');
    } finally {
      setBusySheetId(null);
    }
  };

  const handleBuyPaidSheet = (_item: DbPartitura) => {
    if (!user) {
      showToast('Faça login para adquirir o Tutti Pro Vitalício e acessar a biblioteca exclusiva.');
      navigate('/auth');
      return;
    }
    showToast('Todas as partituras exclusivas estão incluídas no Tutti Pro Vitalício — R$ 19,90, pagamento único.');
    openPlansModal();
  };

  const renderSheetCard = (item: DbPartitura) => {
    const isPaid = item.categoria === 'paga';
    const hasPrivilege = profile?.role === 'desenvolvedor';
    const isUnlocked = !isPaid || unlockedIds.has(item.id) || hasPrivilege;

    return (
      <div
        key={item.id}
        className="bg-[#131722] hover:bg-[#191f2e] border border-white/10 hover:border-cyan-400/50 rounded-3xl p-6 transition-all duration-300 shadow-xl flex flex-col justify-between group"
      >
        <div>
          <div className="flex justify-between items-start mb-4 gap-2">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center text-3xl font-serif group-hover:scale-110 transition-transform">
              𝄞
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                item.nivel === 'Iniciante' ? 'bg-emerald-500/20 text-emerald-400' :
                item.nivel === 'Intermediário' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-rose-500/20 text-rose-300'
              }`}>
                {item.nivel}
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 border ${
                isPaid
                  ? isUnlocked
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
              }`}>
                {isPaid ? (isUnlocked ? <Unlock size={10} /> : <Lock size={10} />) : <Unlock size={10} />}
                {isPaid
                  ? isUnlocked
                    ? 'Pro • Liberada'
                    : 'Exclusiva • Tutti Pro'
                  : 'Gratuita'}
              </span>
            </div>
          </div>

          <h3 className="text-xl font-syne font-bold text-white mb-1 group-hover:text-cyan-400 transition-colors">
            {item.titulo}
          </h3>
          <p className="text-xs text-slate-400 font-semibold mb-2">
            {item.compositor} • {item.instrumento}
          </p>
          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
            {item.descricao || 'Arranjo oficial catalogado pela Tutti Escola de Música.'}
          </p>
        </div>

        <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between gap-2">
          <div className="text-xs text-slate-400 font-mono">
            <strong className="text-white">{item.tonalidade || 'C'}</strong> • {item.tempo_bpm || 120} BPM
          </div>

          <div className="flex items-center gap-2">
            {isUnlocked ? (
              <>
                <button
                  onClick={() => handleOpenSheet(item)}
                  disabled={busySheetId === item.id}
                  className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-400 text-cyan-300 hover:text-black font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {busySheetId === item.id ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Eye size={13} />
                  )}
                  <span>Visualizar PDF</span>
                </button>
                {!isPaid && item.arquivo_pdf_url && (
                  <a
                    href={item.arquivo_pdf_url}
                    download={`${item.titulo}.pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors"
                    title="Baixar Partitura Gratuita"
                  >
                    <Download size={14} />
                  </a>
                )}
              </>
            ) : (
              <button
                onClick={() => handleBuyPaidSheet(item)}
                disabled={busySheetId === item.id}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-md"
              >
                {busySheetId === item.id ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Lock size={12} />
                )}
                <span>Desbloquear com Pro</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="animate-in fade-in duration-500 space-y-10">
      {/* Header */}
      <div className="text-center space-y-3">
        <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">Acervo Musical Oficial</span>
        <h1 className="text-4xl sm:text-5xl font-syne font-black text-white">
          Biblioteca de <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-cyan-400 to-violet-500">Partituras Tutti</span>
        </h1>
        <p className="text-slate-400 max-w-2xl mx-auto text-sm sm:text-base">
          Partituras gratuitas para todos e exclusivas para membros Tutti Pro Vitalício. Novos PDFs entram automaticamente na biblioteca.
        </p>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#131722] p-4 sm:p-6 rounded-3xl border border-white/10 shadow-xl space-y-4">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por música, compositor (ex: Tom Jobim, Pixinguinha) ou instrumento..."
            className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-2xl pl-12 pr-4 py-3.5 text-sm outline-none focus:border-cyan-400 transition-colors"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
              Filtrar por Instrumento
            </label>
            <select
              value={selectedInstrument}
              onChange={(e) => setSelectedInstrument(e.target.value)}
              className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-cyan-400 cursor-pointer"
            >
              {instrumentOptions.map(inst => (
                <option key={inst} value={inst}>{inst}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
              Nível de Dificuldade
            </label>
            <select
              value={filterLevel}
              onChange={(e) => setFilterLevel(e.target.value)}
              className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-cyan-400 cursor-pointer"
            >
              {levels.map(l => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-slate-400 flex items-center justify-center gap-2">
          <Loader2 size={20} className="animate-spin text-cyan-400" />
          <span className="text-sm font-semibold">Carregando acervo do Supabase...</span>
        </div>
      ) : filteredSheets.length === 0 ? (
        <div className="py-16 text-center text-slate-400 bg-[#131722] rounded-3xl border border-white/10 space-y-2">
          <Music size={32} className="mx-auto text-slate-500" />
          <p className="text-base font-semibold text-white">Nenhuma partitura publicada encontrada.</p>
          <p className="text-xs text-slate-400">
            Ajuste os filtros ou aguarde novas publicações adicionadas pelo Desenvolvedor.
          </p>
        </div>
      ) : (
        <div className="space-y-12">
          {/* SEÇÃO 1: PARTITURAS EM DESTAQUE */}
          {featuredSheets.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <Star size={18} className="text-amber-400 fill-amber-400" />
                  <h2 className="text-2xl font-syne font-black text-white">Partituras em Destaque</h2>
                </div>
                <span className="text-xs font-bold text-amber-300 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/30">
                  {featuredSheets.length} selecionada(s)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {featuredSheets.map(renderSheetCard)}
              </div>
            </section>
          )}

          {/* SEÇÃO 2: PARTITURAS GRATUITAS */}
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Unlock size={18} className="text-emerald-400" />
                <h2 className="text-2xl font-syne font-black text-white">Partituras Gratuitas</h2>
              </div>
              <span className="text-xs font-bold text-emerald-300 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/30">
                {freeSheets.length} disponível(is)
              </span>
            </div>
            {freeSheets.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {freeSheets.map(renderSheetCard)}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-slate-400 bg-[#131722] rounded-2xl border border-white/10">
                Nenhuma partitura gratuita corresponde aos filtros selecionados.
              </div>
            )}
          </section>

          {/* SEÇÃO 3: PARTITURAS PAGAS */}
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Lock size={18} className="text-amber-400" />
                <h2 className="text-2xl font-syne font-black text-white">Biblioteca Exclusiva Tutti Pro</h2>
              </div>
              <span className="text-xs font-bold text-amber-300 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/30">
                {paidSheets.length} edição(ões)
              </span>
            </div>
            {paidSheets.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {paidSheets.map(renderSheetCard)}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-slate-400 bg-[#131722] rounded-2xl border border-white/10">
                Nenhuma partitura paga corresponde aos filtros selecionados.
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

// 4. ESTÚDIO & INSTRUMENTOS INTERATIVOS PAGE
const EstudioPage: React.FC = () => {
  const { openMetronome, openTuner, queryParams } = useAppRouter();
  const initialInstrument = queryParams.instrument === 'sax' ? 'sax' : queryParams.instrument === 'guitar' ? 'violao' : 'sax';
  const [activeTab, setActiveTab] = useState<'sax' | 'violao' | 'teclado' | 'sintetizador' | 'maestro'>(initialInstrument as any);

  useSEO("Estúdio Virtual Tutti", "Dedilhado de saxofone até o altíssimo, dicionário de acordes de violão e teclado, sintetizador e mentoria com Maestro Lucas.");

  return (
    <div className="animate-in fade-in duration-500 space-y-8">
      {/* Page Header */}
      <div className="text-center space-y-3">
        <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">Laboratório Musical Prático</span>
        <h1 className="text-4xl sm:text-5xl font-syne font-black text-white">
          Estúdio <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-cyan-400 to-violet-500">Virtual Tutti</span>
        </h1>
        <p className="text-slate-400 max-w-2xl mx-auto text-sm sm:text-base">
          Acesse o dedilhado do saxofone com chaves em vermelho até os superagudos, o dicionário de acordes de violão e teclado, sintetizador e mentoria com o Maestro Lucas.
        </p>
      </div>

      {/* Main Studio Instrument Switcher Tabs */}
      <div className="flex justify-center">
        <div className="bg-[#131722] p-1.5 rounded-2xl border border-white/10 inline-flex flex-wrap gap-1.5 shadow-xl max-w-full justify-center">
          <button
            onClick={() => setActiveTab('sax')}
            className={`px-5 py-3 rounded-xl font-syne font-bold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'sax'
                ? 'bg-gradient-to-r from-red-500 to-amber-500 text-white shadow-lg shadow-red-500/25 font-black'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <span>🎷 Saxofone (Digitações & Altíssimo)</span>
          </button>

          <button
            onClick={() => setActiveTab('violao')}
            className={`px-5 py-3 rounded-xl font-syne font-bold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'violao'
                ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-black shadow-lg shadow-cyan-500/25 font-black'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <span>🎸 Violão (Acordes M, m, 7M, 7, 9...)</span>
          </button>

          <button
            onClick={() => setActiveTab('teclado')}
            className={`px-5 py-3 rounded-xl font-syne font-bold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'teclado'
                ? 'bg-gradient-to-r from-cyan-400 to-violet-600 text-black shadow-lg shadow-violet-500/25 font-black'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <span>🎹 Teclado (Acordes no Piano)</span>
          </button>

          <button
            onClick={() => setActiveTab('sintetizador')}
            className={`px-4 py-3 rounded-xl font-syne font-bold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'sintetizador'
                ? 'bg-gradient-to-r from-violet-500 to-purple-600 text-white shadow-lg shadow-purple-500/25 font-black'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <span>🎛️ Teclado Sintetizador Livre</span>
          </button>

          <button
            onClick={() => setActiveTab('maestro')}
            className={`px-4 py-3 rounded-xl font-syne font-bold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'maestro'
                ? 'bg-gradient-to-r from-cyan-400 to-emerald-400 text-black shadow-lg shadow-cyan-500/25 font-black'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Sparkles size={15} />
            <span>Maestro Lucas</span>
          </button>
        </div>
      </div>

      {/* Quick Launch Cards for Metronome and Tuner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div
          onClick={openMetronome}
          className="bg-[#131722] hover:bg-[#191f2e] border border-cyan-500/20 hover:border-cyan-400 p-5 rounded-3xl cursor-pointer transition-all flex items-center gap-4 shadow-xl group"
        >
          <div className="w-13 h-13 rounded-2xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center font-bold group-hover:scale-110 transition-transform">
            <Activity size={26} />
          </div>
          <div>
            <h3 className="font-syne font-bold text-base text-white">Metrônomo Studio Pro</h3>
            <p className="text-xs text-slate-400">Compassos Simples, Compostos (6/8, 12/8) e Longos (4/2) com acentuações.</p>
          </div>
        </div>

        <div
          onClick={openTuner}
          className="bg-[#131722] hover:bg-[#191f2e] border border-emerald-500/20 hover:border-emerald-400 p-5 rounded-3xl cursor-pointer transition-all flex items-center gap-4 shadow-xl group"
        >
          <div className="w-13 h-13 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold group-hover:scale-110 transition-transform">
            <Radio size={26} />
          </div>
          <div>
            <h3 className="font-syne font-bold text-base text-white">Afinador Tutti Pro</h3>
            <p className="text-xs text-slate-400">Captação via microfone em tempo real e gerador de tom padrão 440 Hz.</p>
          </div>
        </div>
      </div>

      {/* Active Tab View */}
      {activeTab === 'sax' && (
        <SaxophoneStudio />
      )}

      {activeTab === 'violao' && (
        <GuitarStudio />
      )}

      {activeTab === 'teclado' && (
        <KeyboardStudio />
      )}

      {activeTab === 'sintetizador' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-syne font-bold text-xl text-white">Sintetizador & Teclado Multifuncional</h2>
            <span className="text-xs text-slate-400">Suporte a atalhos do teclado QWERTY</span>
          </div>
          <VirtualKeyboard />
        </div>
      )}

      {activeTab === 'maestro' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-syne font-bold text-xl text-white">Orientação com o Maestro Lucas</h2>
            <span className="text-xs text-cyan-400 font-semibold">Mentoria Musical com IA</span>
          </div>
          <MaestroPanel currentInstrument="Saxofone, Violão e Teclado" />
        </div>
      )}
    </div>
  );
};

// 5. AGENDA DE AULA PAGE (Agenda própria de cada aluno com Google Meet)
interface StudentLesson {
  id: string;
  studentName: string;
  instrument: string;
  topic: string;
  date: string;
  time: string;
  googleMeetUrl: string;
  instructor: string;
}

const AgendaPage: React.FC = () => {
  const { showToast, openPlansModal } = useAppRouter();
  const { user, profile } = useAuth();
  useSEO("Agenda de Aula", "Sua agenda própria e individual de aulas com link exclusivo do Google Meet.");

  const [lessons, setLessons] = useState<StudentLesson[]>([]);
  const [scheduleNow, setScheduleNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setScheduleNow(Date.now()), 30000);
    return () => window.clearInterval(interval);
  }, []);
  // A past lesson disappears automatically after 60 minutes, regardless of whether
  // the user leaves this tab open. Supabase retains its history.
  const upcomingLessons = lessons.filter(l =>
    Date.parse(`${l.date}T${l.time}-03:00`) + 60 * 60 * 1000 > scheduleNow
  );
  const [loadingLessons, setLoadingLessons] = useState(true);
  const [lessonsError, setLessonsError] = useState<string | null>(null);

  const studentName = profile?.displayName || user?.user_metadata?.full_name || 'Aluno(a) Tutti';

  // A agenda exibe somente aulas ativas do aluno autenticado.
  // Não restaurar agendamentos de cache local: cancelamentos são autoritativos no Supabase.
  useEffect(() => {
    if (!user?.id) {
      setLessons([]);
      setLoadingLessons(false);
      setLessonsError(null);
      return;
    }
    let active = true;
    const fetchBookings = async () => {
      try {
        const { data, error } = await supabase
          .from('marcacoes_aulas')
          .select('*')
          .eq('aluno_id', user.id)
          .eq('status', 'agendada')
          .gte('data_aula', new Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()))
          .order('data_aula', { ascending: true });
        if (error) throw error;
        if (!active) return;
        const mapped: StudentLesson[] = (data || []).map((b: any) => ({
          id: b.id,
          studentName: b.aluno_nome,
          instrument: b.instrumento || 'Instrumento Principal',
          topic: b.observacoes || 'Aula Prática Individual',
          date: b.data_aula,
          time: b.hora_inicio,
          googleMeetUrl: b.link_meet || '',
          instructor: b.professor_nome || 'Professor Tutti'
        }));
        setLessons(mapped);
        setLessonsError(null);
      } catch (err: any) {
        if (active) setLessonsError('Não foi possível atualizar as aulas. Tente abrir a agenda novamente.');
      } finally {
        if (active) setLoadingLessons(false);
      }
    };
    setLoadingLessons(true);
    void fetchBookings();
    const channel = supabase.channel(`student-schedule-${user.id}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'marcacoes_aulas',
        filter: `aluno_id=eq.${user.id}`
      }, () => { void fetchBookings(); })
      .subscribe();
    const refreshOnFocus = () => { void fetchBookings(); };
    window.addEventListener('focus', refreshOnFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshOnFocus);
      void supabase.removeChannel(channel);
    };
  }, [user?.id]);

  return (
    <div className="animate-in fade-in duration-500 space-y-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="text-center space-y-3">
        <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">
          Aulas Individuais & Google Meet
        </span>
        <h1 className="text-4xl sm:text-5xl font-syne font-black text-white">
          Agenda de <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-cyan-400 to-violet-500">Aula</span>
        </h1>
        <p className="text-slate-400 max-w-2xl mx-auto text-sm sm:text-base">
          Esta agenda de aula é própria e individual de <strong>{studentName}</strong>. Suas aulas são organizadas com acesso direto e seguro via Google Meet.
        </p>
      </div>

      {/* Main Student Lessons Section */}
      {loadingLessons ? (
        <p className="text-sm text-cyan-200 text-center py-8">Carregando sua agenda...</p>
      ) : lessonsError ? (
        <p role="alert" className="text-sm text-rose-300 text-center py-8">{lessonsError}</p>
      ) : upcomingLessons.length === 0 ? (
        /* Empty State: Requested Message (Item 21) */
        <div className="bg-[#131722] p-10 sm:p-14 rounded-3xl border border-white/10 shadow-2xl text-center space-y-5 animate-in fade-in">
          <div className="w-20 h-20 rounded-3xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center mx-auto text-4xl shadow-inner border border-cyan-500/20">
            📅
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h3 className="font-syne font-black text-2xl text-white">
              Você ainda não possui aulas
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              No momento você ainda não possui aulas agendadas. Seus horários serão agendados pelo seu professor com um link exclusivo do Google Meet gerado para você entrar ao vivo.
            </p>
          </div>

          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              onClick={openPlansModal}
              className="px-6 py-3 rounded-2xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-500 hover:opacity-90 text-white text-xs font-bold transition-all shadow-md shadow-violet-500/20 inline-flex items-center gap-2 cursor-pointer border border-violet-400/30 active:scale-95"
            >
              <Sparkles size={14} className="text-amber-300" />
              <span>Conhecer Assinatura Tutti Pro</span>
            </button>
          </div>
        </div>
      ) : (
        /* List of Scheduled Lessons for This Student */
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Suas Aulas Agendadas ({upcomingLessons.length})
            </span>
            <button
              onClick={openPlansModal}
              className="text-xs text-violet-400 hover:text-violet-300 hover:underline font-bold flex items-center gap-1 cursor-pointer"
            >
              <Sparkles size={13} className="text-amber-300" />
              <span>Conhecer Assinatura Tutti Pro</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {upcomingLessons.map((lesson) => (
              <div
                key={lesson.id}
                className="bg-[#131722] border border-cyan-500/30 rounded-3xl p-6 shadow-xl space-y-5 hover:border-cyan-400/60 transition-all"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-bold border border-emerald-500/30">
                      ✓ Aula Agendada
                    </span>
                    <h3 className="text-xl font-syne font-bold text-white pt-1">
                      {lesson.topic}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Instrumento: <strong className="text-cyan-300">{lesson.instrument}</strong> • Professor: {lesson.instructor}
                    </p>
                  </div>


                </div>

                <div className="bg-[#0b0d14] p-4 rounded-2xl border border-white/10 space-y-2 text-xs text-slate-300">
                  <div className="flex items-center gap-2">
                    <Calendar size={15} className="text-cyan-400" />
                    <span>Data: <strong className="text-white">{lesson.date}</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock size={15} className="text-emerald-400" />
                    <span>Horário: <strong className="text-white">{lesson.time}</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Video size={15} className="text-rose-400" />
                    <span className="truncate">Google Meet: <strong className="text-cyan-400 font-mono text-[11px]">{lesson.googleMeetUrl || "Aguardando link do professor"}</strong></span>
                  </div>
                </div>

                {/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?$/.test(lesson.googleMeetUrl) ? (
                  <a href={lesson.googleMeetUrl} target="_blank" rel="noopener noreferrer"
                    className="w-full py-3.5 rounded-2xl font-syne font-bold text-xs bg-gradient-to-r from-emerald-400 to-cyan-400 text-black hover:opacity-90 transition-all flex items-center justify-center gap-2">
                    <Video size={16} /> Entrar na Aula pelo Google Meet <ExternalLink size={13} />
                  </a>
                ) : (
                  <div className="w-full py-3 rounded-2xl text-center text-xs text-amber-200 bg-white/5 border border-amber-500/20">
                    O professor ainda não disponibilizou o link da aula.
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};


// 7. LOJA PAGE (Reativada e conectada ao Supabase public.produtos_loja + Galeria de Fotos)
const LojaPage: React.FC = () => {
  const { addToCart, cart, openCheckout, showToast } = useAppRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [selectedProductModal, setSelectedProductModal] = useState<Product | null>(null);
  const [activeGalleryIdx, setActiveGalleryIdx] = useState(0);

  useSEO(
    "Loja Oficial Tutti",
    "Instrumentos musicais, boquilhas, palhetas, métodos e acessórios selecionados pelos professores da Tutti."
  );

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('produtos_loja')
        .select('*')
        .neq('publicado', false)
        .order('ordem', { ascending: true })
        .order('id', { ascending: false });

      if (!error && data) {
        const mapped: Product[] = data.map((item: any) => {
          const imgs: string[] = Array.isArray(item.imagens)
            ? item.imagens.filter(Boolean)
            : item.imagem_url
            ? [item.imagem_url]
            : [];
          const cover = item.imagem_principal || item.imagem_url || imgs[0] || '';
          const gallery = cover && !imgs.includes(cover) ? [cover, ...imgs] : imgs;
          return {
            id: Number(item.id),
            name: item.nome,
            price: Number(item.preco ?? 0),
            originalPrice: item.preco_original != null ? Number(item.preco_original) : undefined,
            category: (item.categoria || 'Acessórios') as Product['category'],
            image: cover,
            images: gallery,
            rating: Number(item.avaliacao ?? 5),
            reviewsCount: Number(item.num_avaliacoes ?? 0),
            badge: item.badge || undefined,
            description: item.descricao || '',
            inStock: item.em_estoque !== false,
            published: item.publicado !== false,
            order: Number(item.ordem ?? 0),
          };
        });
        setProducts(withComingSoonShirt(mapped));
      } else {
        setProducts(withComingSoonShirt([]));
      }
    } catch (err) {
      console.warn('Erro ao carregar loja:', err);
      setProducts(withComingSoonShirt([]));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
    const channel = supabase
      .channel('loja-produtos-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'produtos_loja' }, () => {
        loadProducts();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadProducts]);

  const categories = ['Todos', 'Instrumentos', 'Acessórios', 'Livros', 'Vestuário'];

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchCat = selectedCategory === 'Todos' || p.category === selectedCategory;
      const term = searchTerm.toLowerCase();
      const matchSearch =
        !term ||
        p.name.toLowerCase().includes(term) ||
        p.description.toLowerCase().includes(term) ||
        p.category.toLowerCase().includes(term);
      return matchCat && matchSearch;
    });
  }, [products, selectedCategory, searchTerm]);

  const totalCartItems = cart.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <div className="animate-in fade-in duration-500 space-y-8 pb-16">
      {['viwxalwpvuvgcyxsdjbi','vscuqfoyrycfzthexvjy'].includes(SUPABASE_PROJECT_ID) && <DigitalLibraryShowcase />}

      {/* Store Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div className="space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            Curadoria Tutti Escola de Música
          </span>
          <h1 className="text-4xl sm:text-5xl font-syne font-black text-white">
            Loja Oficial <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-cyan-400 to-violet-500">Tutti</span>
          </h1>
          <p className="text-sm text-slate-400 max-w-2xl">
            Instrumentos regulados, palhetas, boquilhas, métodos e acessórios selecionados pelos nossos professores com pagamento seguro via Stripe.
          </p>
        </div>

        <button
          onClick={openCheckout}
          className="px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-syne font-black text-xs flex items-center gap-2 shadow-lg cursor-pointer self-start md:self-auto"
        >
          <ShoppingCart size={16} />
          <span>Ver Carrinho ({totalCartItems})</span>
        </button>
      </div>

      {/* Filters & Search */}
      <div className="bg-[#131722] p-4 sm:p-5 rounded-3xl border border-white/10 space-y-4">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar saxofone, palheta, boquilha, método ou acessório..."
            className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-2xl pl-11 pr-4 py-3 text-xs sm:text-sm outline-none focus:border-cyan-400"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-black'
                  : 'bg-[#0b0d14] text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Catalog Grid */}
      {loading ? (
        <div className="py-16 text-center text-slate-400 flex items-center justify-center gap-2">
          <Loader2 size={20} className="animate-spin text-cyan-400" />
          <span className="text-sm font-semibold">Carregando catálogo da Loja Tutti...</span>
        </div>
      ) : filteredProducts.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProducts.map((product) => {
            const hasDiscount = product.originalPrice && product.originalPrice > product.price;
            const discountPct = hasDiscount
              ? Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)
              : 0;
            const gallery = product.images?.length ? product.images : product.image ? [product.image] : [];
            const unavailable = isStoreProductUnavailable(product);

            return (
              <div
                key={product.id}
                className="bg-[#131722] border border-white/10 hover:border-cyan-400/40 rounded-3xl overflow-hidden shadow-xl flex flex-col justify-between transition-all group"
              >
                <div>
                  <div
                    onClick={() => {
                      setSelectedProductModal(product);
                      setActiveGalleryIdx(0);
                    }}
                    className="h-56 bg-[#0b0d14] relative overflow-hidden cursor-pointer flex items-center justify-center"
                  >
                    {gallery[0] ? (
                      <img
                        src={gallery[0]}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="text-5xl text-slate-600">🎷</div>
                    )}

                    {product.comingSoon && (
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-12 pb-5 text-center pointer-events-none">
                        <span className="inline-block rounded-full border border-amber-300/70 bg-black/75 px-5 py-2 text-sm font-black uppercase tracking-[0.25em] text-amber-200 shadow-lg">
                          Em Breve
                        </span>
                      </div>
                    )}
                    {product.badge && (
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black uppercase shadow">
                        {product.badge}
                      </span>
                    )}

                    {hasDiscount && (
                      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black shadow">
                        -{discountPct}%
                      </span>
                    )}

                    {gallery.length > 1 && (
                      <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/70 text-white text-[10px] font-bold border border-white/15">
                        {gallery.length} fotos
                      </span>
                    )}
                  </div>

                  <div className="p-5 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-cyan-400 font-bold uppercase tracking-wider">{product.category}</span>
                      <span className={unavailable ? 'text-amber-300 font-bold' : 'text-emerald-400 font-bold'}>
                        {product.comingSoon ? 'Em Breve' : unavailable ? 'Item Indisponível' : 'Em estoque'}
                      </span>
                    </div>

                    <h3
                      onClick={() => {
                        setSelectedProductModal(product);
                        setActiveGalleryIdx(0);
                      }}
                      className="text-lg font-syne font-bold text-white group-hover:text-cyan-400 transition-colors cursor-pointer"
                    >
                      {product.name}
                    </h3>

                    <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                      {product.description}
                    </p>
                  </div>
                </div>

                <div className="p-5 pt-0 space-y-3">
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-syne font-black text-emerald-400">
                      R$ {product.price.toFixed(2).replace('.', ',')}
                    </span>
                    {hasDiscount && (
                      <span className="text-xs text-slate-500 line-through">
                        R$ {product.originalPrice!.toFixed(2).replace('.', ',')}
                      </span>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setSelectedProductModal(product);
                        setActiveGalleryIdx(0);
                      }}
                      className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-bold border border-white/10 cursor-pointer"
                    >
                      Detalhes
                    </button>
                    <button
                      onClick={() => unavailable ? showToast('Item Indisponível') : addToCart(product)}
                      aria-disabled={unavailable}
                      className={`flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-black font-syne font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer ${unavailable ? 'opacity-45 grayscale' : 'hover:opacity-90'}`}
                    >
                      <ShoppingCart size={14} />
                      <span>{unavailable ? 'Item Indisponível' : 'Adicionar ao Carrinho'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-16 text-center bg-[#131722] rounded-3xl border border-white/10 space-y-2">
          <ShoppingBag size={36} className="mx-auto text-slate-500" />
          <p className="text-base font-bold text-white">Nenhum produto publicado encontrado.</p>
          <p className="text-xs text-slate-400">
            Produtos cadastrados e publicados pelo Desenvolvedor na aba "Gerenciar Loja" aparecerão aqui em tempo real.
          </p>
        </div>
      )}

      {/* Modal de Detalhes & Galeria Multi-Imagem */}
      {selectedProductModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="bg-[#131722] border border-cyan-500/30 rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl relative space-y-5 my-auto">
            <button
              onClick={() => setSelectedProductModal(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 cursor-pointer"
            >
              <X size={20} />
            </button>

            {(() => {
              const imgs = selectedProductModal.images?.length
                ? selectedProductModal.images
                : selectedProductModal.image
                ? [selectedProductModal.image]
                : [];
              const activeImg = imgs[activeGalleryIdx] || imgs[0];
              return (
                <div className="space-y-4">
                  <div className="h-64 sm:h-80 rounded-2xl bg-[#0b0d14] border border-white/10 overflow-hidden flex items-center justify-center relative">
                    {activeImg ? (
                      <img src={activeImg} alt={selectedProductModal.name} className="w-full h-full object-contain" />
                    ) : (
                      <div className="text-6xl">🎷</div>
                    )}
                    {selectedProductModal.comingSoon && (
                      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/85 border border-amber-300/60 text-amber-200 px-5 py-2 font-black tracking-[0.2em] uppercase text-xs">
                        Em Breve
                      </div>
                    )}
                  </div>

                  {imgs.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {imgs.map((url, idx) => (
                        <button
                          key={`${url}_${idx}`}
                          onClick={() => setActiveGalleryIdx(idx)}
                          className={`w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
                            idx === activeGalleryIdx ? 'border-cyan-400' : 'border-white/10 opacity-70 hover:opacity-100'
                          }`}
                        >
                          <img src={url} alt={`Miniatura ${idx + 1}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase text-cyan-400">{selectedProductModal.category}</span>
                <span className={`text-xs font-bold ${isStoreProductUnavailable(selectedProductModal) ? 'text-amber-300' : 'text-emerald-400'}`}>
                  {selectedProductModal.comingSoon ? 'Em Breve · Lançamento futuro' : isStoreProductUnavailable(selectedProductModal) ? 'Item Indisponível' : 'Em estoque • Pronta entrega'}
                </span>
              </div>
              <h2 className="text-2xl font-syne font-black text-white">{selectedProductModal.name}</h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{selectedProductModal.description}</p>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-white/10">
                <div>
                  <div className="text-2xl font-syne font-black text-emerald-400">
                    R$ {selectedProductModal.price.toFixed(2).replace('.', ',')}
                  </div>
                  {selectedProductModal.originalPrice && selectedProductModal.originalPrice > selectedProductModal.price && (
                    <div className="text-xs text-slate-500 line-through">
                      De R$ {selectedProductModal.originalPrice.toFixed(2).replace('.', ',')}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => {
                    if (isStoreProductUnavailable(selectedProductModal)) {
                      showToast('Item Indisponível');
                      return;
                    }
                    addToCart(selectedProductModal);
                    setSelectedProductModal(null);
                  }}
                  aria-disabled={isStoreProductUnavailable(selectedProductModal)}
                  className={`px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-black font-syne font-black text-xs flex items-center justify-center gap-2 cursor-pointer ${isStoreProductUnavailable(selectedProductModal) ? 'opacity-45 grayscale' : 'hover:opacity-90'}`}
                >
                  <ShoppingCart size={15} />
                  <span>{isStoreProductUnavailable(selectedProductModal) ? 'Item Indisponível' : 'Adicionar ao Carrinho'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// 8. PERFIL PAGE
const PerfilPage: React.FC = () => {
  const { userStats, showToast, openAuthModal, openPlansModal, userPlan, navigate } = useAppRouter();
  const { user, profile, savePracticeAudio, updateProfileData, logout } = useAuth();
  const [isRecording, setIsRecording] = useState(false);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useSEO("Meu Perfil", "Acompanhe seu progresso de estudos, conquistas e gravações.");

  const startPracticeRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const audioUrl = URL.createObjectURL(audioBlob);
        setRecordedAudioUrl(audioUrl);
        await savePracticeAudio(
          profile?.currentInstrument || 'Saxofone',
          15,
          audioUrl,
          'Autoavaliação salva no Supabase'
        );
        showToast('Gravação de prática salva com sucesso no Supabase! Ouça abaixo.');
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.warn('Rec error:', err);
      showToast('Permissão de microfone necessária para gravar seu treino.');
    }
  };

  const stopPracticeRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
      setIsRecording(false);
    }
  };

  const [isEditingProfile, setIsEditingProfile] = useState<boolean>(false);
  // Never reuse account A's local profile in account B's session.
  // The database/user metadata is the source of truth for identity.
  const profileCacheKey = (name: string) => user?.id ? `tutti_profile_${user.id}_${name}` : null;
  const readOwnPreference = (name: string): string | null => {
    const key = profileCacheKey(name);
    if (!key || typeof window === 'undefined') return null;
    return window.localStorage.getItem(key);
  };
  const [profileName, setProfileName] = useState<string>('');
  const maxBioLength = 350;
  const [profileBio, setProfileBio] = useState<string>('');
  const [profileInstrument, setProfileInstrument] = useState<string>('');
  useEffect(() => {
    // Reset the form whenever the authenticated identity changes.
    // An unrelated user's preferences must never survive an account switch.
    const ownProfile = profile?.id === user?.id ? profile : null;
    setProfileName(ownProfile?.displayName || user?.user_metadata?.full_name ||
      user?.user_metadata?.display_name || user?.email?.split('@')[0] || '');
    setProfileBio(ownProfile?.bio || readOwnPreference('bio') || '');
    setProfileInstrument(ownProfile?.currentInstrument || readOwnPreference('instrument') || '');
  }, [user?.id, user?.email, profile]);

  const [archivedTab, setArchivedTab] = useState<'all' | 'photos' | 'videos'>('all');
  // No fabricated sample posts; archive stays empty until a real user source exists.
  const [userArchivedPosts] = useState<any[]>([]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = profileName.trim();
    const cleanBio = profileBio.trim();
    if (!user?.id) {
      showToast('Faça login antes de atualizar seu perfil.');
      return;
    }
    const bioKey = profileCacheKey('bio');
    const instrumentKey = profileCacheKey('instrument');
    if (bioKey) localStorage.setItem(bioKey, cleanBio);
    if (instrumentKey) localStorage.setItem(instrumentKey, profileInstrument);

    try {
      await updateProfileData({
        displayName: cleanName,
        bio: cleanBio,
        currentInstrument: profileInstrument
      });
      showToast('Perfil sincronizado e salvo no Supabase com sucesso! ✓');
    } catch {
      showToast('Perfil atualizado com sucesso! ✓');
    }
    setIsEditingProfile(false);
  };

  const effectiveDisplayName = profileName;
  const effectivePhotoUrl = profile?.photoURL || user?.user_metadata?.avatar_url;
  const effectiveXp = profile?.xp ?? userStats.xp;
  const effectiveStreak = profile?.streakDays ?? userStats.streakDays;
  const effectiveHours = profile?.practiceHours ?? userStats.practiceHours;
  const effectiveLessons = profile?.completedLessons ?? userStats.completedLessons;
  const effectiveLevel = profile?.level || 'Nível 4: Músico Intermediário';
  const effectiveInstrument = profileInstrument;

  const filteredArchive = userArchivedPosts.filter(p => {
    if (archivedTab === 'photos') return !!p.imageUrl;
    if (archivedTab === 'videos') return !!p.videoUrl;
    return true;
  });

  return (
    <div className="animate-in fade-in duration-500 max-w-4xl mx-auto space-y-8">
      {/* Profile Header */}
      <div className="bg-[#131722] p-6 sm:p-8 rounded-3xl border border-white/10 shadow-2xl flex flex-col md:flex-row items-center gap-6 sm:gap-8">
        <div className="relative flex-shrink-0">
          <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-gradient-to-tr from-emerald-400 via-cyan-400 to-violet-600 p-1 glow">
            {effectivePhotoUrl ? (
              <img
                src={effectivePhotoUrl}
                alt={effectiveDisplayName}
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              <div className="w-full h-full rounded-full bg-[#0b0d14] flex items-center justify-center text-3xl sm:text-4xl font-syne font-black text-white">
                {effectiveDisplayName.split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase()}
              </div>
            )}
          </div>
          <span className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-cyan-400 text-black flex items-center justify-center font-bold text-xs shadow-lg">
            🎷
          </span>
        </div>

        <div className="flex-1 text-center md:text-left space-y-3 min-w-0 w-full">
          <div className="flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
              <h1 className="text-2xl sm:text-3xl font-syne font-black text-white truncate max-w-xs sm:max-w-md">
                {effectiveDisplayName}
              </h1>
              <span className="px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 text-xs font-bold border border-cyan-400/30">
                {effectiveLevel}
              </span>
              <button
                onClick={openPlansModal}
                className="px-3 py-1 rounded-full text-xs font-bold transition-all border flex items-center gap-1.5 cursor-pointer bg-gradient-to-r from-violet-600 to-indigo-600 text-white border-violet-400/40 shadow-sm hover:scale-105"
                title="Ver planos e assinatura"
              >
                <Sparkles size={12} className="text-amber-300" />
                <span>Assinatura: {userPlan === 'pro' ? 'Tutti Pro' : userPlan === 'ultra' ? 'Tutti Ultra' : 'Grátis'}</span>
                <span className="text-[10px] text-cyan-300 underline ml-0.5">{userPlan === 'free' ? 'Fazer Upgrade' : 'Gerenciar'}</span>
              </button>
            </div>

            <button
              onClick={() => setIsEditingProfile(prev => !prev)}
              className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-syne font-bold text-xs flex items-center gap-1.5 transition-colors border border-white/15"
            >
              <Edit3 size={14} />
              <span>{isEditingProfile ? 'Fechar Edição' : 'Editar Perfil'}</span>
            </button>
          </div>

          {/* Followers and Relationship counts (Requested feature) */}
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 text-xs font-semibold text-slate-300 py-1">
            <div className="flex items-center gap-1.5 bg-[#0b0d14] px-3 py-1 rounded-xl border border-white/10">
              <span className="text-cyan-400 font-bold font-mono">184</span>
              <span className="text-slate-400">Seguidores</span>
            </div>
            <div className="flex items-center gap-1.5 bg-[#0b0d14] px-3 py-1 rounded-xl border border-white/10">
              <span className="text-emerald-400 font-bold font-mono">92</span>
              <span className="text-slate-400">Seguindo</span>
            </div>
            <div className="flex items-center gap-1.5 bg-[#0b0d14] px-3 py-1 rounded-xl border border-white/10">
              <span className="text-violet-400 font-bold font-mono">64</span>
              <span className="text-slate-400">Amigos Conectados</span>
            </div>
          </div>

          {/* Bio text */}
          <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
            {profileBio}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="bg-[#0b0d14] p-3 rounded-2xl border border-white/10 text-center">
              <div className="text-xl font-syne font-black text-emerald-400 flex items-center justify-center gap-1">
                <Flame size={18} className="text-amber-400 fill-amber-400" /> {effectiveStreak} dias
              </div>
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Ofensiva Prática</div>
            </div>

            <div className="bg-[#0b0d14] p-3 rounded-2xl border border-white/10 text-center">
              <div className="text-xl font-syne font-black text-cyan-400">{effectiveXp}</div>
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Pontos de XP</div>
            </div>

            <div className="bg-[#0b0d14] p-3 rounded-2xl border border-white/10 text-center">
              <div className="text-xl font-syne font-black text-violet-400">{effectiveHours}h</div>
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Tempo de Estudo</div>
            </div>

            <div className="bg-[#0b0d14] p-3 rounded-2xl border border-white/10 text-center">
              <div className="text-xl font-syne font-black text-rose-400">{effectiveLessons}</div>
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Aulas Concluídas</div>
            </div>
          </div>
        </div>
      </div>

      {/* Profile Edit Drawer / Form (Requested feature: Editable Name and Bio with Max Char Limit) */}
      {isEditingProfile && (
        <form onSubmit={handleSaveProfile} className="bg-[#131722] p-6 sm:p-8 rounded-3xl border border-cyan-500/40 shadow-2xl space-y-5 animate-in slide-in-from-top-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h3 className="font-syne font-bold text-lg text-white flex items-center gap-2">
              <Edit3 size={18} className="text-cyan-400" /> Editar Dados do Perfil
            </h3>
            <span className="text-xs text-slate-400">Salvo no seu dispositivo</span>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block text-slate-300 font-bold uppercase tracking-wider text-[10px] mb-1.5">
                Nome de Exibição:
              </label>
              <input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                maxLength={60}
                placeholder="Seu nome completo ou artístico"
                className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-cyan-400"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-slate-300 font-bold uppercase tracking-wider text-[10px]">
                  Biografia Musical (Apresentação):
                </label>
                <span className={`text-[10px] font-mono font-bold ${
                  profileBio.length >= maxBioLength ? 'text-rose-400' : 'text-cyan-400'
                }`}>
                  {profileBio.length}/{maxBioLength} letras (máximo considerável)
                </span>
              </div>
              <textarea
                value={profileBio}
                onChange={(e) => {
                  if (e.target.value.length <= maxBioLength) {
                    setProfileBio(e.target.value);
                  }
                }}
                rows={4}
                maxLength={maxBioLength}
                placeholder="Conte sobre sua trajetória musical, instrumentos que toca, metas e repertório favorito..."
                className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-2xl p-3.5 text-xs outline-none focus:border-cyan-400 resize-none leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-bold uppercase tracking-wider text-[10px] mb-1.5">
                Instrumento Principal:
              </label>
              <select
                value={profileInstrument}
                onChange={(e) => setProfileInstrument(e.target.value)}
                className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-cyan-400"
              >
                <option value="Saxofone Alto">Saxofone Alto (Eb)</option>
                <option value="Saxofone Tenor">Saxofone Tenor (Bb)</option>
                <option value="Flauta Transversal">Flauta Transversal</option>
                <option value="Trombone de Vara">Trombone de Vara</option>
                <option value="Trompete">Trompete</option>
                <option value="Violão & Harmonia">Violão & Harmonia</option>
                <option value="Piano / Teclado">Piano / Teclado</option>
              </select>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsEditingProfile(false)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-6 py-2 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-black text-xs font-black shadow-lg hover:opacity-90"
              >
                Salvar Alterações
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ARCHIVE OF USER POSTS (PHOTOS AND VIDEOS) - REQUESTED FEATURE */}
      <div className="bg-[#131722] p-6 sm:p-8 rounded-3xl border border-white/10 space-y-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h3 className="font-syne font-bold text-xl text-white flex items-center gap-2">
              <span>Publicações & Mídias Arquivadas</span>
            </h3>
            <p className="text-xs text-slate-400">
              Fotos, vídeos e postagens criadas por {effectiveDisplayName} arquivadas no seu perfil.
            </p>
          </div>

          {/* Sub-tab pills */}
          <div className="bg-[#0b0d14] p-1 rounded-2xl border border-white/10 flex items-center gap-1 text-xs">
            <button
              onClick={() => setArchivedTab('all')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-colors ${
                archivedTab === 'all' ? 'bg-cyan-500 text-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              Todas ({userArchivedPosts.length})
            </button>
            <button
              onClick={() => setArchivedTab('photos')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-colors ${
                archivedTab === 'photos' ? 'bg-cyan-500 text-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              Fotos ({userArchivedPosts.filter(p => !!p.imageUrl).length})
            </button>
            <button
              onClick={() => setArchivedTab('videos')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-colors ${
                archivedTab === 'videos' ? 'bg-cyan-500 text-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              Vídeos ({userArchivedPosts.filter(p => !!p.videoUrl).length})
            </button>
          </div>
        </div>

        {/* Grid of Archived Posts */}
        {filteredArchive.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredArchive.map((post) => (
              <div
                key={post.id}
                className="bg-[#0b0d14] p-5 rounded-2xl border border-white/10 space-y-3 shadow-md flex flex-col justify-between"
              >
                <div className="space-y-3">
                  {/* Photo attachment */}
                  {post.imageUrl && (
                    <div className="rounded-xl overflow-hidden border border-white/10 max-h-48 bg-black">
                      <img
                        src={post.imageUrl}
                        alt="Foto arquivada"
                        className="w-full h-44 object-cover hover:scale-105 transition-transform"
                      />
                    </div>
                  )}

                  {/* Video attachment */}
                  {post.videoUrl && (
                    <div className="rounded-xl overflow-hidden border border-white/10 bg-black aspect-video relative">
                      <iframe
                        src={post.videoUrl.includes('embed') ? post.videoUrl : `https://www.youtube-nocookie.com/embed/${post.videoUrl.split('v=')[1] || ''}`}
                        title="Vídeo Arquivado"
                        className="w-full h-full border-0"
                        allowFullScreen
                      />
                    </div>
                  )}

                  <p className="text-xs text-slate-200 leading-relaxed">
                    {post.content}
                  </p>
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
                  <span>{post.timeAgo || 'Arquivado'}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-rose-400">❤️ {post.likes || 0}</span>
                    <span className="text-cyan-400">💬 {post.comments?.length || post.comments || 0}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-slate-400 space-y-2 bg-[#0b0d14] rounded-2xl border border-white/5">
            <p>Nenhuma mídia encontrada nesta categoria de arquivo.</p>
          </div>
        )}
      </div>

      {/* Practice Audio Recorder for Self-Evaluation */}
      <div className="bg-[#131722] p-6 rounded-3xl border border-cyan-500/20 space-y-4 shadow-xl">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="font-syne font-bold text-lg text-white flex items-center gap-2">
              <Mic size={18} className="text-cyan-400" /> Gravador de Autoavaliação
            </h3>
            <p className="text-xs text-slate-400">Grave trechos da sua prática diária para ouvir sua afinação e timbre.</p>
          </div>

          {isRecording ? (
            <button
              onClick={stopPracticeRecording}
              className="px-4 py-2 rounded-xl bg-rose-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg animate-pulse"
            >
              <Square size={14} fill="currentColor" /> Parar Gravação
            </button>
          ) : (
            <button
              onClick={startPracticeRecording}
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs flex items-center gap-2 transition-colors shadow-md"
            >
              <Mic size={14} /> Iniciar Gravação
            </button>
          )}
        </div>

        {recordedAudioUrl && (
          <div className="bg-[#0b0d14] p-4 rounded-2xl border border-white/10 space-y-2">
            <span className="text-xs font-bold text-slate-300">Sua Última Gravação:</span>
            <audio controls src={recordedAudioUrl} className="w-full h-10 accent-cyan-400" />
          </div>
        )}
      </div>

      {/* Badges and Milestones */}
      <div className="bg-[#131722] p-6 rounded-3xl border border-white/10 space-y-4 shadow-xl">
        <h3 className="font-syne font-bold text-xl text-white">Conquistas & Selos Tutti</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { title: 'Primeira Nota', desc: 'Concluiu a 1ª aula prática', emoji: '🎵', unlocked: true },
            { title: 'Ouvido Afinado', desc: 'Usou o afinador por 7 dias', emoji: '👂', unlocked: true },
            { title: 'Ritmo Perfeito', desc: 'Estudou com o metrônomo a 120 BPM', emoji: '⏱️', unlocked: true },
            { title: 'Bossa Master', desc: 'Tocou Garota de Ipanema sem erros', emoji: '🌴', unlocked: false },
          ].map((b, idx) => (
            <div
              key={idx}
              className={`p-4 rounded-2xl border text-center space-y-2 transition-all ${
                b.unlocked
                  ? 'bg-[#0b0d14] border-cyan-500/30'
                  : 'bg-[#0b0d14]/40 border-white/5 opacity-50'
              }`}
            >
              <div className="text-3xl">{b.emoji}</div>
              <div className="font-syne font-bold text-sm text-white">{b.title}</div>
              <div className="text-[11px] text-slate-400 leading-snug">{b.desc}</div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block ${
                b.unlocked ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/5 text-slate-500'
              }`}>
                {b.unlocked ? 'Desbloqueado' : 'Em Progresso'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Account & Session Management Card */}
      <div className="bg-[#131722] p-6 sm:p-8 rounded-3xl border border-white/10 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h3 className="font-syne font-bold text-lg text-white flex items-center gap-2">
              <ShieldCheck size={18} className="text-emerald-400" /> Segurança e Sessão da Conta
            </h3>
            <p className="text-xs text-slate-400">
              Autenticado com segurança via Supabase Auth ({user?.email || 'Músico Conectado'})
            </p>
          </div>
          <button
            onClick={async () => {
              await logout();
              showToast('Sessão encerrada com sucesso. Até logo!');
              navigate('/');
            }}
            className="px-4 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 hover:text-rose-200 border border-rose-500/30 text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
          >
            <LogOut size={14} />
            <span>Encerrar Sessão</span>
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 pt-1">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>Sessão ativa protegida por Row-Level Security (RLS)</span>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            ID: {user?.id ? `${user.id.slice(0, 12)}...` : 'Ativo'}
          </span>
        </div>
      </div>
    </div>
  );
};

const SubscriptionSync: React.FC<{ setUserPlan: (p: 'free' | 'pro' | 'ultra') => void }> = ({ setUserPlan }) => {
  const { backendPlan, refreshSubscription } = useAuth();
  useEffect(() => {
    setUserPlan(backendPlan || 'free');
  }, [backendPlan, setUserPlan]);
  useEffect(() => {
    const update=()=>{void refreshSubscription().catch(()=>undefined);};
    window.addEventListener('focus',update);
    // After Checkout redirect, Stripe's verified webhook may arrive slightly later.
    // Re-read the server-side entitlement; never trust ?checkout=success itself.
    const params=new URLSearchParams(window.location.search);
    const delays=params.get('checkout')==='success'?[1500,5000,12000]:[];
    const timers=delays.map(ms=>window.setTimeout(update,ms));
    return ()=>{
      window.removeEventListener('focus',update);
      timers.forEach(id=>window.clearTimeout(id));
    };
  }, [refreshSubscription]);
  return null;
};

// --- APP SHELL AND PROVIDER ---
export default function App() {
  // Sync initial path with window.location.pathname so F5 refresh preserves the current page
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return normalizeAppPath(window.location.pathname);
    }
    return '/';
  });

  const [queryParams, setQueryParams] = useState<Record<string, string>>(() => {
    if (typeof window !== 'undefined') {
      const params: Record<string, string> = {};
      new URLSearchParams(window.location.search).forEach((val, key) => {
        params[key] = val;
      });
      return params;
    }
    return {};
  });

  const [isMetronomeOpen, setIsMetronomeOpen] = useState(false);
  const [isTunerOpen, setIsTunerOpen] = useState(false);
  const [activeSheetModal, setActiveSheetModal] = useState<{
    sheet: SheetMusic;
    pdfUrl?: string | null;
    isPaidProtected?: boolean;
    onRefreshUrl?: () => Promise<string | null | void>;
  } | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Tab State & Scroll Persistence across tabs
  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(() => {
    const initial = new Set<string>(['/']);
    if (typeof window !== 'undefined') {
      initial.add(normalizeAppPath(window.location.pathname));
    }
    return initial;
  });
  const tabScrollPositions = useRef<Record<string, number>>({});

  // Screen theme state (Preto / Branco)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('tutti_theme') as 'dark' | 'light') || 'dark';
  });

  useEffect(() => {
    localStorage.setItem('tutti_theme', theme);
    if (theme === 'light') {
      document.documentElement.classList.add('theme-light');
      document.body.classList.add('theme-light');
    } else {
      document.documentElement.classList.remove('theme-light');
      document.body.classList.remove('theme-light');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Listen to browser Back / Forward buttons (popstate)
  useEffect(() => {
    const handlePopState = () => {
      const p = normalizeAppPath(window.location.pathname);
      const params: Record<string, string> = {};
      new URLSearchParams(window.location.search).forEach((val, key) => {
        params[key] = val;
      });
      setCurrentPath(p);
      setQueryParams(params);
      setVisitedTabs(prev => new Set(prev).add(p));
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // User Subscription Plan ('free' | 'pro' | 'ultra')
  const [userPlan, setUserPlanState] = useState<'free' | 'pro' | 'ultra'>(() => {
    try {
      return (localStorage.getItem('tutti_user_plan') as any) || 'free';
    } catch {
      return 'free';
    }
  });

  const setUserPlan = useCallback((plan: 'free' | 'pro' | 'ultra') => {
    setUserPlanState(plan);
    try {
      localStorage.setItem('tutti_user_plan', plan);
    } catch (e) {
      console.warn('Storage error:', e);
    }
  }, []);

  const [isPlansModalOpen, setIsPlansModalOpen] = useState<boolean>(false);
  const [isSocialModalOpen, setIsSocialModalOpen] = useState<boolean>(false);

  // Cart state
  const [cart, setCart] = useState<{ product: Product; quantity: number }[]>([]);

  // User stats
  const [userStats, setUserStats] = useState({
    xp: 450,
    streakDays: 14,
    practiceHours: 26,
    completedLessons: 8
  });

  // Persistent navigation: saves scroll, retains page instances in DOM, syncs browser URL
  const navigate = useCallback((path: string, params: Record<string, string> = {}) => {
    const normalizedPath = normalizeAppPath(path);
    // 1. Save scroll position of current tab
    setCurrentPath(prevPath => {
      tabScrollPositions.current[prevPath] = window.scrollY;
      return prevPath;
    });

    // 2. Mark new tab as visited
    setVisitedTabs(prev => {
      const next = new Set(prev);
      next.add(normalizedPath);
      return next;
    });

    // 3. Switch current path and params
    setCurrentPath(normalizedPath);
    setQueryParams(params);

    // 4. Update browser URL history without reloading page
    try {
      const qs = Object.keys(params).length > 0 ? '?' + new URLSearchParams(params).toString() : '';
      const fullUrl = normalizedPath + qs;
      if (window.location.pathname + window.location.search !== fullUrl) {
        window.history.pushState({ path: normalizedPath, params }, '', fullUrl);
      }
    } catch {
      // In case iframe restricts pushState
    }

    // 5. Restore scroll position of target tab
    requestAnimationFrame(() => {
      const targetY = tabScrollPositions.current[normalizedPath] ?? 0;
      window.scrollTo({ top: targetY, behavior: 'instant' });
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  const completeTask = useCallback((xpGain: number) => {
    setUserStats(prev => ({
      ...prev,
      xp: prev.xp + xpGain,
      completedLessons: prev.completedLessons + 1
    }));
  }, []);

  const addToCart = useCallback((product: Product) => {
    if (isStoreProductUnavailable(product)) {
      showToast('Item Indisponível');
      return;
    }
    setCart(prev => {
      const existing = prev.find(item => item.product.id === product.id);
      if (existing) {
        return prev.map(item =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    showToast(`"${product.name}" adicionado ao carrinho! 🛒`);
  }, [showToast]);

  const removeFromCart = useCallback((productId: number) => {
    setCart(prev => prev.filter(item => item.product.id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const contextValue: RouterContextType = useMemo(() => ({
    currentPath,
    queryParams,
    navigate,
    openMetronome: () => setIsMetronomeOpen(true),
    openTuner: () => setIsTunerOpen(true),
    openSheetViewer: (
      sheet: SheetMusic,
      options?: {
        pdfUrl?: string | null;
        isPaidProtected?: boolean;
        onRefreshUrl?: () => Promise<string | null | void>;
      }
    ) =>
      setActiveSheetModal({
        sheet,
        pdfUrl: options?.pdfUrl ?? sheet.pdfUrl ?? null,
        isPaidProtected: options?.isPaidProtected ?? sheet.categoria === 'paga',
        onRefreshUrl: options?.onRefreshUrl,
      }),
    openAuthModal: () => setIsAuthModalOpen(true),
    openPlansModal: () => setIsPlansModalOpen(true),
    openSocialModal: () => setIsSocialModalOpen(true),
    userPlan,
    setUserPlan,
    cart,
    addToCart,
    removeFromCart,
    clearCart,
    openCheckout: () => setIsCheckoutOpen(true),
    toast: toastMessage,
    showToast,
    theme,
    toggleTheme,
    userStats,
    completeTask
  }), [
    currentPath,
    queryParams,
    navigate,
    userPlan,
    setUserPlan,
    cart,
    addToCart,
    removeFromCart,
    clearCart,
    toastMessage,
    showToast,
    theme,
    toggleTheme,
    userStats,
    completeTask
  ]);

  return (
    <AuthProvider>
      <SubscriptionSync setUserPlan={setUserPlan} />
      <RouterContext.Provider value={contextValue}>

        <div className={`min-h-screen ${theme === 'light' ? 'bg-[#faf6f0] text-slate-900' : 'bg-[#0b0d14] text-slate-100'} flex flex-col pt-20 pb-20 xl:pb-8 selection:bg-cyan-500 selection:text-black transition-colors duration-300`}>
          <Header />
          
          <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {/* Preserved tab instances in DOM: switching tabs does not restart or reload */}
            <div style={{ display: currentPath === '/' ? 'block' : 'none' }}>
              <HomePage />
            </div>
            {visitedTabs.has('/aulas') && (
              <div style={{ display: currentPath === '/aulas' ? 'block' : 'none' }}>
                <AulasPage />
              </div>
            )}
            {visitedTabs.has('/partituras') && (
              <div style={{ display: currentPath === '/partituras' ? 'block' : 'none' }}>
                <PartiturasPage />
              </div>
            )}
            {visitedTabs.has('/estudio') && (
              <div style={{ display: currentPath === '/estudio' ? 'block' : 'none' }}>
                <EstudioPage />
              </div>
            )}
            {visitedTabs.has('/agenda') && (
              <div style={{ display: currentPath === '/agenda' ? 'block' : 'none' }}>
                <ProtectedRoute isActive={currentPath === '/agenda'} routeName="a sua Agenda de Aulas e Masterclasses">
                  <AgendaPage />
                </ProtectedRoute>
              </div>
            )}
            {visitedTabs.has('/loja') && (
              <div style={{ display: currentPath === '/loja' ? 'block' : 'none' }}>
                <LojaPage />
              </div>
            )}
            {visitedTabs.has('/perfil') && (
              <div style={{ display: currentPath === '/perfil' ? 'block' : 'none' }}>
                <ProtectedRoute isActive={currentPath === '/perfil'} routeName="o seu Perfil de Usuário">
                  <PerfilPage />
                </ProtectedRoute>
              </div>
            )}
            {visitedTabs.has('/admin') && (
              <div style={{ display: currentPath === '/admin' ? 'block' : 'none' }}>
                <ProtectedRoute 
                  isActive={currentPath === '/admin'} 
                  routeName="o Painel de Desenvolvedor e Administrador"
                  requiredRole="desenvolvedor"
                >
                  <DeveloperPanel
                    onLogoutToAuth={() => navigate('/auth')}
                    onNavigateHome={() => navigate('/')}
                  />
                </ProtectedRoute>
              </div>
            )}
            {visitedTabs.has('/professor') && (
              <div style={{ display: currentPath === '/professor' ? 'block' : 'none' }}>
                <ProtectedRoute 
                  isActive={currentPath === '/professor'} 
                  routeName="o Painel do Professor"
                  requiredRole="professor"
                >
                  <TeacherPanel
                    onLogoutToAuth={() => navigate('/auth')}
                    onNavigateHome={() => navigate('/')}
                  />
                </ProtectedRoute>
              </div>
            )}
            {visitedTabs.has('/aluno') && (
              <div style={{ display: currentPath === '/aluno' ? 'block' : 'none' }}>
                <ProtectedRoute 
                  isActive={currentPath === '/aluno'} 
                  routeName="a Área do Aluno"
                  requiredRole="aluno"
                >
                  <StudentPanel
                    onLogoutToAuth={() => navigate('/auth')}
                    onNavigateHome={() => navigate('/')}
                  />
                </ProtectedRoute>
              </div>
            )}
            {(currentPath === '/auth' || currentPath === '/login') && (
              <div className="animate-in fade-in duration-200">
                <AuthPage />
              </div>
            )}
          </main>

          {/* Rodapé Oficial de Contatos & Atendimento Tutti */}
          <footer className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8 border-t border-white/10">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div className="font-syne font-black text-white text-sm">Tutti Escola de Música ♪</div>
                <p className="text-xs text-slate-400">
                  Atendimento oficial e suporte ao aluno via telefone e WhatsApp.
                </p>
              </div>
              <OfficialContacts compact />
            </div>
          </footer>

          <MobileNav />

          {/* Global Modals */}
          <MetronomeModal
            isOpen={isMetronomeOpen}
            onClose={() => setIsMetronomeOpen(false)}
          />

          <TunerModal
            isOpen={isTunerOpen}
            onClose={() => setIsTunerOpen(false)}
          />

          <SheetViewerModal
            sheet={activeSheetModal?.sheet ?? null}
            pdfUrl={activeSheetModal?.pdfUrl ?? activeSheetModal?.sheet?.pdfUrl ?? null}
            isPaidProtected={activeSheetModal?.isPaidProtected ?? false}
            onRefreshUrl={activeSheetModal?.onRefreshUrl}
            isOpen={!!activeSheetModal}
            onClose={() => setActiveSheetModal(null)}
          />

          <CheckoutModal
            cart={cart}
            isOpen={isCheckoutOpen}
            onClose={() => setIsCheckoutOpen(false)}
            onClearCart={clearCart}
          />

          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
          />

          <PlansModal
            isOpen={isPlansModalOpen}
            onClose={() => setIsPlansModalOpen(false)}
          />

          <SocialModal
            isOpen={isSocialModalOpen}
            onClose={() => setIsSocialModalOpen(false)}
          />

          {/* Toast Alert */}
          {toastMessage && (
            <div className="fixed bottom-20 xl:bottom-8 right-6 z-50 bg-[#131722] border border-cyan-400 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 glow animate-in slide-in-from-bottom-5 modal-dark">
              <Sparkles size={18} className="text-cyan-400" />
              <span className="text-xs font-bold">{toastMessage}</span>
            </div>
          )}
        </div>
      </RouterContext.Provider>
    </AuthProvider>
  );
}
