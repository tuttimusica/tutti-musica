import { supabase } from '../lib/supabase';
import { INSTRUMENTS, Instrument, LESSONS_DATABASE, Lesson } from '../data/musicData';

export type LessonStatus = 'rascunho' | 'publicada' | 'arquivada';
export type LessonAccessType = 'gratuita' | 'assinantes';
export type LessonLevel = 'Iniciante' | 'Intermediário' | 'Avançado';
export type LessonPreviewRole = 'real' | 'aluno_free' | 'aluno_pro' | 'professor';

export interface LessonResourceLink {
  label: string;
  url: string;
  type?: 'pdf' | 'partitura' | 'link';
}

export interface LessonPracticeTask {
  id: string;
  text: string;
  done?: boolean;
}

export interface LessonModule {
  id: string;
  instrumentId: string;
  title: string;
  level: LessonLevel;
  order: number;
  description?: string;
  teacher?: string;
  published: boolean;
  createdAt?: string;
}

export interface LessonRecord {
  id: string;
  instrumentId: string;
  instrumentName?: string;
  courseId?: string | null;
  title: string;
  module: string;
  moduleOrder: number;
  lessonNumber: number;
  order: number;
  level: LessonLevel;
  duration: string;
  teacher: string;
  summary: string;
  pedagogicalObjectives: string;
  prerequisites: string;
  keywords: string[];
  // Video & Audio
  youtubeUrl?: string;
  externalVideoUrl?: string;
  videoFileUrl?: string;
  videoStoragePath?: string;
  audioDemoUrl?: string;
  audioStoragePath?: string;
  demoMelody: { note: string; duration: number }[];
  supportedSpeeds: number[];
  coverImageUrl?: string;
  videoPoster?: string;
  // Didactic materials
  guidanceText: string;
  keyPoints: string[];
  practiceTasks: LessonPracticeTask[];
  chords: string[];
  tabSnippet: string;
  complementarySheetIds: string[];
  complementarySheetTitles: string[];
  pdfUrl?: string;
  pdfStoragePath?: string;
  additionalLinks: LessonResourceLink[];
  // Access & lifecycle
  accessType: LessonAccessType;
  allowedPlans: string[];
  status: LessonStatus;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string | null;
  source: 'supabase' | 'legacy_static';
}

export interface LessonSchemaAudit {
  checkedAt: string;
  aulasTableReachable: boolean;
  cursosTableReachable: boolean;
  instrumentosTableReachable: boolean;
  aulasCount: number;
  cursosCount: number;
  instrumentosCount: number;
  hasExtendedLessonColumns: boolean;
  missingColumns: string[];
  errorMessage?: string;
}

export interface LessonAccessEvaluation {
  canViewInCatalog: boolean;
  unlocked: boolean;
  reason: 'developer' | 'approved_teacher' | 'free_lesson' | 'active_subscription' | 'subscription_required' | 'unpublished';
  requiredPlansLabel: string;
}

export const DEFAULT_PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5];

export const LESSON_LEVEL_ORDER: Record<LessonLevel, number> = {
  Iniciante: 1,
  Intermediário: 2,
  Avançado: 3,
};

export function normalizeLessonLevel(raw?: string | null): LessonLevel {
  const val = (raw || '').trim().toLowerCase();
  if (val.includes('avanc') || val.includes('avanç')) return 'Avançado';
  if (val.includes('inter')) return 'Intermediário';
  return 'Iniciante';
}

export function normalizeLessonStatus(row: any): LessonStatus {
  const statusRaw = String(row?.status || '').trim().toLowerCase();
  if (statusRaw === 'publicada' || statusRaw === 'published') return 'publicada';
  if (statusRaw === 'arquivada' || statusRaw === 'archived') return 'arquivada';
  if (statusRaw === 'rascunho' || statusRaw === 'draft') return 'rascunho';
  if (typeof row?.arquivada === 'boolean' && row.arquivada) return 'arquivada';
  if (typeof row?.publicado === 'boolean') return row.publicado ? 'publicada' : 'rascunho';
  // Legacy rows created before the status column existed were implicitly visible
  return 'publicada';
}

export function normalizeLessonAccessType(row: any): LessonAccessType {
  const raw = String(row?.tipo_acesso || row?.access_type || row?.categoria || '').trim().toLowerCase();
  if (raw === 'gratuita' || raw === 'free' || raw === 'gratis') return 'gratuita';
  if (raw === 'assinantes' || raw === 'paga' || raw === 'paid' || raw === 'pro') return 'assinantes';
  if (row?.gratuita === true) return 'gratuita';
  return 'assinantes';
}

/**
 * Sanitizes external URLs to allow only safe HTTP(S) links.
 * Blocks javascript:, data:, vbscript:, and malformed protocols.
 */
export function sanitizeExternalHttpUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Extracts a safe youtube-nocookie embed URL from standard YouTube URLs.
 */
export function extractYouTubeEmbedUrl(rawUrl?: string | null): string | null {
  const clean = sanitizeExternalHttpUrl(rawUrl);
  if (!clean) return null;
  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let videoId = '';

    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') || '';
      } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] || '';
      }
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
    return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
  } catch {
    return null;
  }
}

export function canManageLessons(profile?: { role?: string } | null): boolean {
  return profile?.role === 'desenvolvedor';
}

export function evaluateLessonAccess(params: {
  lesson: LessonRecord;
  userRole?: 'desenvolvedor' | 'professor' | 'aluno' | null;
  approvalStatus?: string | null;
  userPlan?: string | null;
  hasActiveSubscription?: boolean;
  previewMode?: LessonPreviewRole;
}): LessonAccessEvaluation {
  const {
    lesson,
    userRole,
    approvalStatus,
    userPlan,
    hasActiveSubscription,
    previewMode = 'real',
  } = params;

  const allowedPlans = lesson.allowedPlans.length > 0 ? lesson.allowedPlans : ['pro', 'ultra'];
  const requiredPlansLabel = allowedPlans
    .map((p) => (p.toLowerCase() === 'ultra' ? 'Tutti Ultra' : 'Tutti Pro'))
    .join(' ou ');

  // Preview mode is strictly an in-memory UI simulation for the Developer Panel
  if (previewMode !== 'real') {
    if (lesson.status !== 'publicada') {
      return {
        canViewInCatalog: false,
        unlocked: false,
        reason: 'unpublished',
        requiredPlansLabel,
      };
    }
    if (previewMode === 'professor') {
      return {
        canViewInCatalog: true,
        unlocked: true,
        reason: 'approved_teacher',
        requiredPlansLabel,
      };
    }
    if (lesson.accessType === 'gratuita') {
      return {
        canViewInCatalog: true,
        unlocked: true,
        reason: 'free_lesson',
        requiredPlansLabel,
      };
    }
    if (previewMode === 'aluno_pro') {
      return {
        canViewInCatalog: true,
        unlocked: true,
        reason: 'active_subscription',
        requiredPlansLabel,
      };
    }
    return {
      canViewInCatalog: true,
      unlocked: false,
      reason: 'subscription_required',
      requiredPlansLabel,
    };
  }

  if (userRole === 'desenvolvedor') {
    return {
      canViewInCatalog: true,
      unlocked: true,
      reason: 'developer',
      requiredPlansLabel,
    };
  }

  if (lesson.status !== 'publicada') {
    return {
      canViewInCatalog: false,
      unlocked: false,
      reason: 'unpublished',
      requiredPlansLabel,
    };
  }

  // Only explicitly approved professors receive teacher catalog access
  if (userRole === 'professor' && approvalStatus === 'aprovado') {
    return {
      canViewInCatalog: true,
      unlocked: true,
      reason: 'approved_teacher',
      requiredPlansLabel,
    };
  }

  if (lesson.accessType === 'gratuita') {
    return {
      canViewInCatalog: true,
      unlocked: true,
      reason: 'free_lesson',
      requiredPlansLabel,
    };
  }

  const normalizedPlan = (userPlan || 'free').toLowerCase();
  const planGrantsPro = normalizedPlan === 'pro' || normalizedPlan === 'ultra';
  const planMatches =
    allowedPlans.includes('pro')
      ? planGrantsPro
      : allowedPlans.includes(normalizedPlan) || normalizedPlan === 'ultra';

  if ((hasActiveSubscription || planGrantsPro) && planMatches) {
    return {
      canViewInCatalog: true,
      unlocked: true,
      reason: 'active_subscription',
      requiredPlansLabel,
    };
  }

  return {
    canViewInCatalog: true,
    unlocked: false,
    reason: 'subscription_required',
    requiredPlansLabel,
  };
}

function normalizeStaticLesson(lesson: Lesson, orderIdx: number): LessonRecord {
  return {
    id: String(lesson.id),
    instrumentId: lesson.instrumentId,
    instrumentName: INSTRUMENTS.find((i) => i.id === lesson.instrumentId)?.name || lesson.instrumentId,
    courseId: null,
    title: lesson.title,
    module: lesson.module || 'Módulo 1',
    moduleOrder: 1,
    lessonNumber: orderIdx + 1,
    order: orderIdx + 1,
    level: normalizeLessonLevel(lesson.level),
    duration: lesson.duration || '',
    teacher: lesson.teacher || 'Equipe Tutti',
    summary: lesson.summary || '',
    pedagogicalObjectives: '',
    prerequisites: '',
    keywords: [],
    youtubeUrl: undefined,
    externalVideoUrl: undefined,
    videoFileUrl: undefined,
    audioDemoUrl: undefined,
    demoMelody: Array.isArray(lesson.demoMelody) ? lesson.demoMelody : [],
    supportedSpeeds: [...DEFAULT_PLAYBACK_SPEEDS],
    videoPoster: lesson.videoPoster,
    guidanceText: '',
    keyPoints: Array.isArray(lesson.keyPoints) ? lesson.keyPoints : [],
    practiceTasks: Array.isArray(lesson.practiceTasks)
      ? lesson.practiceTasks.map((t, idx) => ({
          id: String(t.id || `task_${idx + 1}`),
          text: String(t.text || ''),
          done: Boolean(t.done),
        }))
      : [],
    chords: Array.isArray(lesson.chords) ? lesson.chords : [],
    tabSnippet: lesson.tabSnippet || '',
    complementarySheetIds: [],
    complementarySheetTitles: [],
    additionalLinks: [],
    accessType: 'assinantes',
    allowedPlans: ['pro', 'ultra'],
    status: 'publicada',
    source: 'legacy_static',
  };
}

export function normalizeDbLesson(row: any, idx = 0): LessonRecord {
  const keyPoints = Array.isArray(row?.pontos_chave)
    ? row.pontos_chave.map((p: any) => String(p)).filter(Boolean)
    : [];

  const chords = Array.isArray(row?.cifras)
    ? row.cifras.map((c: any) => String(c)).filter(Boolean)
    : [];

  const rawTasks = Array.isArray(row?.exercicios_praticos) ? row.exercicios_praticos : [];
  const practiceTasks: LessonPracticeTask[] = rawTasks
    .map((task: any, taskIdx: number) => {
      if (typeof task === 'string') {
        return { id: `task_${taskIdx + 1}`, text: task };
      }
      return {
        id: String(task?.id || `task_${taskIdx + 1}`),
        text: String(task?.text || task?.titulo || ''),
        done: Boolean(task?.done),
      };
    })
    .filter((t: LessonPracticeTask) => t.text.trim().length > 0);

  const rawLinks = Array.isArray(row?.links_adicionais) ? row.links_adicionais : [];
  const additionalLinks: LessonResourceLink[] = rawLinks
    .map((item: any) => {
      const safeUrl = sanitizeExternalHttpUrl(item?.url);
      if (!safeUrl) return null;
      return {
        label: String(item?.label || item?.titulo || safeUrl),
        url: safeUrl,
        type: item?.type === 'pdf' || item?.type === 'partitura' ? item.type : 'link',
      } as LessonResourceLink;
    })
    .filter((x: LessonResourceLink | null): x is LessonResourceLink => Boolean(x));

  const rawSpeeds = Array.isArray(row?.velocidades_suportadas) ? row.velocidades_suportadas : [];
  const supportedSpeeds =
    rawSpeeds.length > 0
      ? rawSpeeds.map((n: any) => Number(n)).filter((n: number) => Number.isFinite(n) && n > 0)
      : [...DEFAULT_PLAYBACK_SPEEDS];

  const rawVideoUrl = sanitizeExternalHttpUrl(row?.youtube_url || row?.video_url);
  const isYoutube = rawVideoUrl ? Boolean(extractYouTubeEmbedUrl(rawVideoUrl)) : false;

  return {
    id: String(row.id),
    instrumentId: String(row.instrumento_id || 'sax'),
    instrumentName:
      row.instrumento_nome ||
      INSTRUMENTS.find((i) => i.id === row.instrumento_id)?.name ||
      row.instrumento_id,
    courseId: row.curso_id ? String(row.curso_id) : null,
    title: String(row.titulo || 'Aula sem título'),
    module: String(row.modulo || 'Módulo 1'),
    moduleOrder: Number(row.modulo_ordem ?? 1),
    lessonNumber: Number(row.numero_aula ?? row.ordem ?? idx + 1),
    order: Number(row.ordem ?? idx + 1),
    level: normalizeLessonLevel(row.nivel),
    duration: String(row.duracao || ''),
    teacher: String(row.professor || 'Equipe Tutti'),
    summary: String(row.resumo || ''),
    pedagogicalObjectives: String(row.objetivos_pedagogicos || ''),
    prerequisites: String(row.pre_requisitos || ''),
    keywords: Array.isArray(row.palavras_chave)
      ? row.palavras_chave.map((k: any) => String(k)).filter(Boolean)
      : [],
    youtubeUrl: isYoutube ? rawVideoUrl : sanitizeExternalHttpUrl(row.youtube_url),
    externalVideoUrl: !isYoutube ? rawVideoUrl : sanitizeExternalHttpUrl(row.video_externo_url),
    videoFileUrl: sanitizeExternalHttpUrl(row.video_arquivo_url),
    videoStoragePath: row.video_storage_path || undefined,
    audioDemoUrl: sanitizeExternalHttpUrl(row.audio_demo_url),
    audioStoragePath: row.audio_storage_path || undefined,
    demoMelody: Array.isArray(row.demo_melodia) ? row.demo_melodia : [],
    supportedSpeeds,
    coverImageUrl: sanitizeExternalHttpUrl(row.capa_url),
    videoPoster: row.video_poster || undefined,
    guidanceText: String(row.texto_orientacao || ''),
    keyPoints,
    practiceTasks,
    chords,
    tabSnippet: String(row.tablatura || ''),
    complementarySheetIds: Array.isArray(row.partituras_complementares_ids)
      ? row.partituras_complementares_ids.map((id: any) => String(id))
      : row.partitura_id
      ? [String(row.partitura_id)]
      : [],
    complementarySheetTitles: Array.isArray(row.partituras_complementares_titulos)
      ? row.partituras_complementares_titulos.map((t: any) => String(t))
      : [],
    pdfUrl: sanitizeExternalHttpUrl(row.pdf_url),
    pdfStoragePath: row.pdf_storage_path || undefined,
    additionalLinks,
    accessType: normalizeLessonAccessType(row),
    allowedPlans: Array.isArray(row.planos_permitidos)
      ? row.planos_permitidos.map((p: any) => String(p))
      : ['pro', 'ultra'],
    status: normalizeLessonStatus(row),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: row.created_by || null,
    source: 'supabase',
  };
}

export function getAllLegacyBaselineLessons(): LessonRecord[] {
  const result: LessonRecord[] = [];
  Object.values(LESSONS_DATABASE).forEach((list) => {
    list.forEach((lesson, idx) => {
      result.push(normalizeStaticLesson(lesson, idx));
    });
  });
  return result;
}

export function getLegacyModulesBaseline(): LessonModule[] {
  const seen = new Map<string, LessonModule>();
  getAllLegacyBaselineLessons().forEach((lesson) => {
    const key = `${lesson.instrumentId}::${lesson.level}::${lesson.module}`;
    if (!seen.has(key)) {
      seen.set(key, {
        id: `mod_${lesson.instrumentId}_${seen.size + 1}`,
        instrumentId: lesson.instrumentId,
        title: lesson.module,
        level: lesson.level,
        order: seen.size + 1,
        teacher: lesson.teacher,
        published: true,
      });
    }
  });
  return Array.from(seen.values());
}

/**
 * Merges static INSTRUMENTS catalog with any extra active rows in public.instrumentos (read-only).
 */
export async function fetchExtensibleInstruments(): Promise<Instrument[]> {
  const baseMap = new Map<string, Instrument>();
  INSTRUMENTS.forEach((inst) => baseMap.set(inst.id, inst));

  try {
    const { data, error } = await supabase
      .from('instrumentos')
      .select('id, nome, afinacao, familia, emoji, imagem_url, professor_responsavel, descricao, tecnicas_foco, ordem, ativo')
      .eq('ativo', true)
      .order('ordem', { ascending: true });

    if (!error && Array.isArray(data)) {
      data.forEach((row: any) => {
        if (!row?.id || baseMap.has(row.id)) return;
        baseMap.set(row.id, {
          id: String(row.id),
          name: String(row.nome || row.id),
          emoji: String(row.emoji || '🎵'),
          family: (row.familia as Instrument['family']) || 'Madeiras',
          level: 'Todos os níveis',
          teacher: String(row.professor_responsavel || 'Equipe Tutti'),
          description: String(row.descricao || ''),
          color: 'from-cyan-500 to-violet-600',
          tuning: String(row.afinacao || 'C'),
          techniques: Array.isArray(row.tecnicas_foco) ? row.tecnicas_foco : [],
          image: sanitizeExternalHttpUrl(row.imagem_url),
        });
      });
    }
  } catch {
    // Preserve static catalog gracefully if network/table unavailable
  }

  return Array.from(baseMap.values());
}

const REQUIRED_EXTENDED_AULAS_COLUMNS = [
  'status',
  'publicado',
  'tipo_acesso',
  'planos_permitidos',
  'numero_aula',
  'modulo_ordem',
  'objetivos_pedagogicos',
  'pre_requisitos',
  'palavras_chave',
  'youtube_url',
  'video_externo_url',
  'audio_demo_url',
  'velocidades_suportadas',
  'capa_url',
  'texto_orientacao',
  'partituras_complementares_ids',
  'pdf_url',
  'links_adicionais',
  'updated_at',
] as const;

/**
 * Read-only inspection of public.aulas, public.cursos, and public.instrumentos.
 * Never performs any DDL or writes.
 */
export async function inspectLessonDatabaseSchema(): Promise<LessonSchemaAudit> {
  const checkedAt = new Date().toISOString();
  const audit: LessonSchemaAudit = {
    checkedAt,
    aulasTableReachable: false,
    cursosTableReachable: false,
    instrumentosTableReachable: false,
    aulasCount: 0,
    cursosCount: 0,
    instrumentosCount: 0,
    hasExtendedLessonColumns: false,
    missingColumns: [...REQUIRED_EXTENDED_AULAS_COLUMNS],
  };

  try {
    const [aulasRes, cursosRes, instRes] = await Promise.all([
      supabase.from('aulas').select('*', { count: 'exact' }).limit(5),
      supabase.from('cursos').select('*', { count: 'exact' }).limit(1),
      supabase.from('instrumentos').select('*', { count: 'exact' }).limit(1),
    ]);

    if (!aulasRes.error) {
      audit.aulasTableReachable = true;
      audit.aulasCount = aulasRes.count ?? (aulasRes.data?.length || 0);
      const sample = aulasRes.data?.[0];
      if (sample && typeof sample === 'object') {
        const presentCols = new Set(Object.keys(sample));
        audit.missingColumns = REQUIRED_EXTENDED_AULAS_COLUMNS.filter((c) => !presentCols.has(c));
        audit.hasExtendedLessonColumns = audit.missingColumns.length === 0;
      } else {
        // Table is reachable with 0 rows: probe extended columns explicitly with a limit(0) select
        const probe = await supabase
          .from('aulas')
          .select(REQUIRED_EXTENDED_AULAS_COLUMNS.join(','))
          .limit(0);
        if (!probe.error) {
          audit.missingColumns = [];
          audit.hasExtendedLessonColumns = true;
        }
      }
    } else {
      audit.errorMessage = aulasRes.error.message;
    }

    if (!cursosRes.error) {
      audit.cursosTableReachable = true;
      audit.cursosCount = cursosRes.count ?? (cursosRes.data?.length || 0);
    }

    if (!instRes.error) {
      audit.instrumentosTableReachable = true;
      audit.instrumentosCount = instRes.count ?? (instRes.data?.length || 0);
    }
  } catch (err: any) {
    audit.errorMessage = err?.message || 'Não foi possível auditar as tabelas no momento.';
  }

  return audit;
}

/**
 * Loads lessons for the public/student/teacher AulasPage strictly per instrument.
 * NEVER substitutes another instrument's lessons when an instrument has 0 lessons.
 */
export async function fetchLessonsForInstrument(instrumentId: string): Promise<{
  lessons: LessonRecord[];
  source: 'supabase' | 'legacy_static' | 'empty';
}> {
  try {
    const { data, error } = await supabase
      .from('aulas')
      .select('*')
      .eq('instrumento_id', instrumentId)
      .order('ordem', { ascending: true })
      .order('id', { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0) {
      const normalized = data
        .map((row, idx) => normalizeDbLesson(row, idx))
        .filter((lesson) => lesson.instrumentId === instrumentId && lesson.status === 'publicada');
      return {
        lessons: sortLessons(normalized),
        source: normalized.length > 0 ? 'supabase' : 'empty',
      };
    }

    // Check if the database already contains published lessons for other instruments.
    // If Supabase is already populated, do NOT fall back to legacy static data for missing instruments.
    if (!error) {
      const { count } = await supabase
        .from('aulas')
        .select('id', { count: 'exact', head: true });
      if ((count ?? 0) > 0) {
        return { lessons: [], source: 'empty' };
      }
    }
  } catch {
    // Fall back safely to strict per-instrument baseline below
  }

  const staticForInstrument = LESSONS_DATABASE[instrumentId];
  if (Array.isArray(staticForInstrument) && staticForInstrument.length > 0) {
    return {
      lessons: sortLessons(staticForInstrument.map((l, idx) => normalizeStaticLesson(l, idx))),
      source: 'legacy_static',
    };
  }

  return { lessons: [], source: 'empty' };
}

/**
 * Loads all lessons & modules for DeveloperPanel (read-only in Etapa 1).
 */
export async function fetchAllLessonsForAdmin(): Promise<{
  lessons: LessonRecord[];
  modules: LessonModule[];
  source: 'supabase' | 'legacy_static';
}> {
  try {
    const [aulasRes, cursosRes] = await Promise.all([
      supabase.from('aulas').select('*').order('ordem', { ascending: true }).order('id', { ascending: true }),
      supabase.from('cursos').select('*').order('created_at', { ascending: true }),
    ]);

    if (!aulasRes.error && Array.isArray(aulasRes.data) && aulasRes.data.length > 0) {
      const lessons = sortLessons(aulasRes.data.map((row, idx) => normalizeDbLesson(row, idx)));
      const modules: LessonModule[] = (!cursosRes.error && Array.isArray(cursosRes.data) && cursosRes.data.length > 0)
        ? cursosRes.data.map((c: any, idx: number) => ({
            id: String(c.id),
            instrumentId: String(c.instrumento_id || 'sax'),
            title: String(c.titulo || `Módulo ${idx + 1}`),
            level: normalizeLessonLevel(c.nivel),
            order: Number(c.ordem ?? idx + 1),
            description: c.descricao || '',
            teacher: c.professor || '',
            published: c.publicado !== false,
            createdAt: c.created_at,
          }))
        : deriveModulesFromLessons(lessons);

      return { lessons, modules, source: 'supabase' };
    }
  } catch {
    // Fall back gracefully to static baseline for inspection in Etapa 1
  }

  const baseline = sortLessons(getAllLegacyBaselineLessons());
  return {
    lessons: baseline,
    modules: getLegacyModulesBaseline(),
    source: 'legacy_static',
  };
}

export function deriveModulesFromLessons(lessons: LessonRecord[]): LessonModule[] {
  const map = new Map<string, LessonModule>();
  lessons.forEach((l) => {
    const key = `${l.instrumentId}::${l.level}::${l.module}`;
    if (!map.has(key)) {
      map.set(key, {
        id: l.courseId || `mod_${l.instrumentId}_${map.size + 1}`,
        instrumentId: l.instrumentId,
        title: l.module || 'Módulo 1',
        level: l.level,
        order: l.moduleOrder || map.size + 1,
        teacher: l.teacher,
        published: true,
      });
    }
  });
  return Array.from(map.values()).sort((a, b) => a.order - b.order);
}

export function sortLessons(lessons: LessonRecord[]): LessonRecord[] {
  return [...lessons].sort((a, b) => {
    if (a.instrumentId !== b.instrumentId) {
      return a.instrumentId.localeCompare(b.instrumentId);
    }
    const levelDiff = LESSON_LEVEL_ORDER[a.level] - LESSON_LEVEL_ORDER[b.level];
    if (levelDiff !== 0) return levelDiff;
    if (a.moduleOrder !== b.moduleOrder) return a.moduleOrder - b.moduleOrder;
    if (a.module !== b.module) return a.module.localeCompare(b.module, 'pt-BR');
    if (a.order !== b.order) return a.order - b.order;
    if (a.lessonNumber !== b.lessonNumber) return a.lessonNumber - b.lessonNumber;
    return a.id.localeCompare(b.id, undefined, { numeric: true });
  });
}

export interface LessonHierarchyModuleGroup {
  moduleTitle: string;
  moduleOrder: number;
  lessons: LessonRecord[];
}

export interface LessonHierarchyLevelGroup {
  level: LessonLevel;
  modules: LessonHierarchyModuleGroup[];
}

export interface LessonHierarchyInstrumentGroup {
  instrument: Instrument;
  totalCount: number;
  publishedCount: number;
  levels: LessonHierarchyLevelGroup[];
}

export function groupLessonsHierarchy(
  lessons: LessonRecord[],
  instruments: Instrument[]
): LessonHierarchyInstrumentGroup[] {
  const byInst = new Map<string, LessonRecord[]>();
  lessons.forEach((l) => {
    const list = byInst.get(l.instrumentId) || [];
    list.push(l);
    byInst.set(l.instrumentId, list);
  });

  const groups: LessonHierarchyInstrumentGroup[] = [];
  const handledInstIds = new Set<string>();

  const buildGroup = (instrument: Instrument, instLessons: LessonRecord[]) => {
    const sorted = sortLessons(instLessons);
    const levelMap = new Map<LessonLevel, Map<string, LessonHierarchyModuleGroup>>();

    sorted.forEach((lesson) => {
      if (!levelMap.has(lesson.level)) {
        levelMap.set(lesson.level, new Map());
      }
      const modMap = levelMap.get(lesson.level)!;
      const modKey = lesson.module || 'Módulo 1';
      if (!modMap.has(modKey)) {
        modMap.set(modKey, {
          moduleTitle: modKey,
          moduleOrder: lesson.moduleOrder || modMap.size + 1,
          lessons: [],
        });
      }
      modMap.get(modKey)!.lessons.push(lesson);
    });

    const levels: LessonHierarchyLevelGroup[] = (['Iniciante', 'Intermediário', 'Avançado'] as LessonLevel[])
      .filter((lvl) => levelMap.has(lvl))
      .map((lvl) => ({
        level: lvl,
        modules: Array.from(levelMap.get(lvl)!.values()).sort(
          (a, b) => a.moduleOrder - b.moduleOrder || a.moduleTitle.localeCompare(b.moduleTitle, 'pt-BR')
        ),
      }));

    groups.push({
      instrument,
      totalCount: sorted.length,
      publishedCount: sorted.filter((l) => l.status === 'publicada').length,
      levels,
    });
  };

  instruments.forEach((inst) => {
    handledInstIds.add(inst.id);
    const list = byInst.get(inst.id) || [];
    if (list.length > 0) {
      buildGroup(inst, list);
    }
  });

  byInst.forEach((list, instId) => {
    if (handledInstIds.has(instId)) return;
    buildGroup(
      {
        id: instId,
        name: instId,
        emoji: '🎵',
        family: 'Madeiras',
        level: 'Todos os níveis',
        teacher: 'Equipe Tutti',
        description: '',
        color: 'from-cyan-500 to-violet-600',
        tuning: 'C',
        techniques: [],
      },
      list
    );
  });

  return groups;
}

/**
 * Reorders a lesson within its Instrument + Level + Module scope while strictly preserving every lesson ID
 * so existing rows in public.lesson_progress remain linked.
 */
export function reorderLessonPreservingIds(
  allLessons: LessonRecord[],
  targetLessonId: string,
  direction: 'up' | 'down'
): LessonRecord[] {
  const target = allLessons.find((l) => l.id === targetLessonId);
  if (!target) return allLessons;

  const siblings = sortLessons(
    allLessons.filter(
      (l) =>
        l.instrumentId === target.instrumentId &&
        l.level === target.level &&
        l.module === target.module
    )
  );

  const idx = siblings.findIndex((l) => l.id === targetLessonId);
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return allLessons;

  const reorderedSiblings = [...siblings];
  const [moved] = reorderedSiblings.splice(idx, 1);
  reorderedSiblings.splice(swapIdx, 0, moved);

  const updatedOrderById = new Map<string, { order: number; lessonNumber: number }>();
  reorderedSiblings.forEach((item, index) => {
    updatedOrderById.set(item.id, { order: index + 1, lessonNumber: index + 1 });
  });

  return sortLessons(
    allLessons.map((lesson) => {
      const next = updatedOrderById.get(lesson.id);
      if (!next) return lesson;
      return {
        ...lesson,
        order: next.order,
        lessonNumber: next.lessonNumber,
        updatedAt: new Date().toISOString(),
      };
    })
  );
}
