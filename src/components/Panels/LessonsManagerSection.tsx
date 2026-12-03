import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BookOpen, Plus, Search, Filter, Eye, Edit, Copy, Trash2, ArrowUp, ArrowDown,
  CheckCircle2, Clock, Archive, Lock, Unlock, Youtube, Video, Music, FileText,
  Link as LinkIcon, Sparkles, AlertTriangle, RefreshCw, Layers, Check, X,
  Database, ShieldCheck, ExternalLink, Headphones, Download
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { Instrument, SheetMusic } from '../../data/musicData';
import {
  LessonRecord,
  LessonModule,
  LessonStatus,
  LessonAccessType,
  LessonLevel,
  LessonPreviewRole,
  LessonSchemaAudit,
  LessonResourceLink,
  LessonPracticeTask,
  DEFAULT_PLAYBACK_SPEEDS,
  canManageLessons,
  evaluateLessonAccess,
  extractYouTubeEmbedUrl,
  fetchAllLessonsForAdmin,
  fetchExtensibleInstruments,
  groupLessonsHierarchy,
  inspectLessonDatabaseSchema,
  reorderLessonPreservingIds,
  sanitizeExternalHttpUrl,
  sortLessons,
} from '../../services/lessonsService';

interface LessonsManagerSectionProps {
  availableSheets: SheetMusic[];
  showToast: (msg: string) => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5];

export const LessonsManagerSection: React.FC<LessonsManagerSectionProps> = ({
  availableSheets,
  showToast,
}) => {
  const { user, profile } = useAuth();
  const isAuthorizedDeveloper = canManageLessons(profile);

  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [lessons, setLessons] = useState<LessonRecord[]>([]);
  const [modules, setModules] = useState<LessonModule[]>([]);
  const [schemaAudit, setSchemaAudit] = useState<LessonSchemaAudit | null>(null);
  const [dataSource, setDataSource] = useState<'supabase' | 'legacy_static'>('legacy_static');
  const [isLoading, setIsLoading] = useState(true);

  // Filters & UI state
  const [searchTerm, setSearchTerm] = useState('');
  const [instrumentFilter, setInstrumentFilter] = useState<string>('todos');
  const [levelFilter, setLevelFilter] = useState<string>('todos');
  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [accessFilter, setAccessFilter] = useState<string>('todos');
  const [expandedInstruments, setExpandedInstruments] = useState<Record<string, boolean>>({});

  // Preview simulation state (strictly isolated in memory; never mutates auth/profile)
  const [previewRole, setPreviewRole] = useState<LessonPreviewRole>('real');
  const [previewInstrumentId, setPreviewInstrumentId] = useState<string>('sax');
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);

  // Lesson Form Modal State
  const [isLessonModalOpen, setIsLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<LessonRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingLesson, setIsSavingLesson] = useState(false);

  // Section 1: Main info
  const [fTitle, setFTitle] = useState('');
  const [fInstrumentId, setFInstrumentId] = useState('sax');
  const [fModule, setFModule] = useState('Módulo 1: Fundamentos');
  const [fModuleOrder, setFModuleOrder] = useState('1');
  const [fLessonNumber, setFLessonNumber] = useState('1');
  const [fOrder, setFOrder] = useState('1');
  const [fLevel, setFLevel] = useState<LessonLevel>('Iniciante');
  const [fDuration, setFDuration] = useState('');
  const [fTeacher, setFTeacher] = useState('');
  const [fSummary, setFSummary] = useState('');
  const [fObjectives, setFObjectives] = useState('');
  const [fPrerequisites, setFPrerequisites] = useState('');
  const [fKeywords, setFKeywords] = useState('');

  // Section 2: Video & Audio
  const [fYoutubeUrl, setFYoutubeUrl] = useState('');
  const [fExternalVideoUrl, setFExternalVideoUrl] = useState('');
  const [fVideoFileUrl, setFVideoFileUrl] = useState('');
  const [fAudioDemoUrl, setFAudioDemoUrl] = useState('');
  const [fSupportedSpeeds, setFSupportedSpeeds] = useState<number[]>([...DEFAULT_PLAYBACK_SPEEDS]);
  const [fCoverImageUrl, setFCoverImageUrl] = useState('');

  // Section 3: Didactic materials
  const [fGuidanceText, setFGuidanceText] = useState('');
  const [fKeyPointsText, setFKeyPointsText] = useState('');
  const [fPracticeTasks, setFPracticeTasks] = useState<LessonPracticeTask[]>([]);
  const [newTaskText, setNewTaskText] = useState('');
  const [fChordsText, setFChordsText] = useState('');
  const [fTabSnippet, setFTabSnippet] = useState('');
  const [fComplementarySheetIds, setFComplementarySheetIds] = useState<string[]>([]);
  const [fPdfUrl, setFPdfUrl] = useState('');
  const [fAdditionalLinks, setFAdditionalLinks] = useState<LessonResourceLink[]>([]);
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');

  // Section 4: Access & Publishing
  const [fAccessType, setFAccessType] = useState<LessonAccessType>('assinantes');
  const [fAllowedPlans, setFAllowedPlans] = useState<string[]>(['pro', 'ultra']);
  const [fStatus, setFStatus] = useState<LessonStatus>('rascunho');

  // Module Creation Modal State
  const [isModuleModalOpen, setIsModuleModalOpen] = useState(false);
  const [mInstrumentId, setMInstrumentId] = useState('sax');
  const [mLevel, setMLevel] = useState<LessonLevel>('Iniciante');
  const [mTitle, setMTitle] = useState('');
  const [mOrder, setMOrder] = useState('1');
  const [mTeacher, setMTeacher] = useState('');
  const [mDescription, setMDescription] = useState('');
  const [mPublished, setMPublished] = useState(true);

  // Explicit Delete Confirmation Modal State
  const [lessonToDelete, setLessonToDelete] = useState<LessonRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setIsLoading(true);
    try {
      const [instList, adminData, audit] = await Promise.all([
        fetchExtensibleInstruments(),
        fetchAllLessonsForAdmin(),
        inspectLessonDatabaseSchema(),
      ]);
      setInstruments(instList);
      setLessons(adminData.lessons);
      setModules(adminData.modules);
      setDataSource(adminData.source);
      setSchemaAudit(audit);

      setExpandedInstruments((prev) => {
        if (Object.keys(prev).length > 0) return prev;
        const next: Record<string, boolean> = {};
        instList.forEach((inst) => {
          next[inst.id] = true;
        });
        return next;
      });
    } catch (err) {
      console.warn('Erro ao carregar gerenciamento de aulas:', err);
      showToast('Não foi possível consultar o catálogo de aulas no momento.');
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (isAuthorizedDeveloper) {
      void loadWorkspace();
    }
  }, [isAuthorizedDeveloper, loadWorkspace]);

  const dynamicLessonsWriteFlag = import.meta.env.VITE_TUTTI_DYNAMIC_LESSONS_ENABLED === 'true';
  const dbWriteEnabled = dynamicLessonsWriteFlag && Boolean(schemaAudit?.hasExtendedLessonColumns);

  // KPI metrics
  const kpis = useMemo(() => {
    const total = lessons.length;
    const published = lessons.filter((l) => l.status === 'publicada').length;
    const drafts = lessons.filter((l) => l.status === 'rascunho').length;
    const archived = lessons.filter((l) => l.status === 'arquivada').length;
    const freeCount = lessons.filter((l) => l.accessType === 'gratuita').length;
    const coveredInstruments = new Set(
      lessons.filter((l) => l.status === 'publicada').map((l) => l.instrumentId)
    ).size;
    return { total, published, drafts, archived, freeCount, coveredInstruments };
  }, [lessons]);

  const instrumentCounts = useMemo(() => {
    const map = new Map<string, { total: number; published: number }>();
    instruments.forEach((inst) => map.set(inst.id, { total: 0, published: 0 }));
    lessons.forEach((l) => {
      const entry = map.get(l.instrumentId) || { total: 0, published: 0 };
      entry.total += 1;
      if (l.status === 'publicada') entry.published += 1;
      map.set(l.instrumentId, entry);
    });
    return map;
  }, [instruments, lessons]);

  const filteredLessons = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return lessons.filter((lesson) => {
      if (instrumentFilter !== 'todos' && lesson.instrumentId !== instrumentFilter) return false;
      if (levelFilter !== 'todos' && lesson.level !== levelFilter) return false;
      if (statusFilter !== 'todos' && lesson.status !== statusFilter) return false;
      if (accessFilter !== 'todos' && lesson.accessType !== accessFilter) return false;
      if (q) {
        const haystack = [
          lesson.title,
          lesson.module,
          lesson.teacher,
          lesson.summary,
          ...lesson.keywords,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [lessons, instrumentFilter, levelFilter, statusFilter, accessFilter, searchTerm]);

  const hierarchyGroups = useMemo(
    () => groupLessonsHierarchy(filteredLessons, instruments),
    [filteredLessons, instruments]
  );

  const modulesForSelectedFormInstrument = useMemo(() => {
    const fromModules = modules.filter((m) => m.instrumentId === fInstrumentId);
    const titleSet = new Set(fromModules.map((m) => m.title));
    lessons
      .filter((l) => l.instrumentId === fInstrumentId && l.module)
      .forEach((l) => {
        if (!titleSet.has(l.module)) {
          titleSet.add(l.module);
          fromModules.push({
            id: `derived_${l.instrumentId}_${fromModules.length + 1}`,
            instrumentId: l.instrumentId,
            title: l.module,
            level: l.level,
            order: l.moduleOrder || fromModules.length + 1,
            published: true,
          });
        }
      });
    return fromModules.sort((a, b) => a.order - b.order);
  }, [modules, lessons, fInstrumentId]);

  const resetLessonForm = (defaultInstrument = 'sax') => {
    const instObj = instruments.find((i) => i.id === defaultInstrument);
    const nextOrder = lessons.filter((l) => l.instrumentId === defaultInstrument).length + 1;

    setEditingLesson(null);
    setFormError(null);
    setFTitle('');
    setFInstrumentId(defaultInstrument);
    setFModule('Módulo 1: Fundamentos');
    setFModuleOrder('1');
    setFLessonNumber(String(nextOrder));
    setFOrder(String(nextOrder));
    setFLevel('Iniciante');
    setFDuration('');
    setFTeacher(instObj?.teacher || '');
    setFSummary('');
    setFObjectives('');
    setFPrerequisites('');
    setFKeywords('');
    setFYoutubeUrl('');
    setFExternalVideoUrl('');
    setFVideoFileUrl('');
    setFAudioDemoUrl('');
    setFSupportedSpeeds([...DEFAULT_PLAYBACK_SPEEDS]);
    setFCoverImageUrl('');
    setFGuidanceText('');
    setFKeyPointsText('');
    setFPracticeTasks([]);
    setNewTaskText('');
    setFChordsText('');
    setFTabSnippet('');
    setFComplementarySheetIds([]);
    setFPdfUrl('');
    setFAdditionalLinks([]);
    setNewLinkLabel('');
    setNewLinkUrl('');
    setFAccessType('assinantes');
    setFAllowedPlans(['pro', 'ultra']);
    setFStatus('rascunho');
  };

  const openCreateLessonModal = (instrumentId = 'sax') => {
    resetLessonForm(instrumentId);
    setIsLessonModalOpen(true);
  };

  const openEditLessonModal = (lesson: LessonRecord) => {
    setEditingLesson(lesson);
    setFormError(null);
    setFTitle(lesson.title);
    setFInstrumentId(lesson.instrumentId);
    setFModule(lesson.module);
    setFModuleOrder(String(lesson.moduleOrder || 1));
    setFLessonNumber(String(lesson.lessonNumber || 1));
    setFOrder(String(lesson.order || 1));
    setFLevel(lesson.level);
    setFDuration(lesson.duration);
    setFTeacher(lesson.teacher);
    setFSummary(lesson.summary);
    setFObjectives(lesson.pedagogicalObjectives);
    setFPrerequisites(lesson.prerequisites);
    setFKeywords(lesson.keywords.join(', '));
    setFYoutubeUrl(lesson.youtubeUrl || '');
    setFExternalVideoUrl(lesson.externalVideoUrl || '');
    setFVideoFileUrl(lesson.videoFileUrl || '');
    setFAudioDemoUrl(lesson.audioDemoUrl || '');
    setFSupportedSpeeds(
      lesson.supportedSpeeds.length > 0 ? [...lesson.supportedSpeeds] : [...DEFAULT_PLAYBACK_SPEEDS]
    );
    setFCoverImageUrl(lesson.coverImageUrl || '');
    setFGuidanceText(lesson.guidanceText);
    setFKeyPointsText(lesson.keyPoints.join('\n'));
    setFPracticeTasks(lesson.practiceTasks.map((t) => ({ ...t })));
    setNewTaskText('');
    setFChordsText(lesson.chords.join(', '));
    setFTabSnippet(lesson.tabSnippet);
    setFComplementarySheetIds([...lesson.complementarySheetIds]);
    setFPdfUrl(lesson.pdfUrl || '');
    setFAdditionalLinks(lesson.additionalLinks.map((l) => ({ ...l })));
    setNewLinkLabel('');
    setNewLinkUrl('');
    setFAccessType(lesson.accessType);
    setFAllowedPlans(lesson.allowedPlans.length > 0 ? [...lesson.allowedPlans] : ['pro', 'ultra']);
    setFStatus(lesson.status);
    setIsLessonModalOpen(true);
  };

  const handleAddPracticeTask = () => {
    const text = newTaskText.trim();
    if (!text) return;
    setFPracticeTasks((prev) => [
      ...prev,
      { id: `task_${Date.now()}_${prev.length + 1}`, text, done: false },
    ]);
    setNewTaskText('');
  };

  const handleAddResourceLink = () => {
    const label = newLinkLabel.trim();
    const safeUrl = sanitizeExternalHttpUrl(newLinkUrl);
    if (!safeUrl) {
      setFormError('Informe uma URL HTTP/HTTPS válida para o link adicional.');
      return;
    }
    setFormError(null);
    setFAdditionalLinks((prev) => [
      ...prev,
      { label: label || safeUrl, url: safeUrl, type: 'link' },
    ]);
    setNewLinkLabel('');
    setNewLinkUrl('');
  };

  const toggleSpeedOption = (speed: number) => {
    setFSupportedSpeeds((prev) => {
      if (prev.includes(speed)) {
        const next = prev.filter((s) => s !== speed);
        return next.length > 0 ? next : [1];
      }
      return [...prev, speed].sort((a, b) => a - b);
    });
  };

  const toggleAllowedPlan = (planId: string) => {
    setFAllowedPlans((prev) => {
      if (prev.includes(planId)) {
        const next = prev.filter((p) => p !== planId);
        return next.length > 0 ? next : ['pro'];
      }
      return [...prev, planId];
    });
  };

  const buildLessonPayloadForDb = (record: LessonRecord) => ({
    instrumento_id: record.instrumentId,
    titulo: record.title,
    modulo: record.module,
    modulo_ordem: record.moduleOrder,
    numero_aula: record.lessonNumber,
    ordem: record.order,
    nivel: record.level,
    duracao: record.duration || null,
    professor: record.teacher || null,
    resumo: record.summary || null,
    objetivos_pedagogicos: record.pedagogicalObjectives || null,
    pre_requisitos: record.prerequisites || null,
    palavras_chave: record.keywords,
    youtube_url: record.youtubeUrl || null,
    video_externo_url: record.externalVideoUrl || null,
    video_url: record.youtubeUrl || record.externalVideoUrl || record.videoFileUrl || null,
    video_arquivo_url: record.videoFileUrl || null,
    audio_demo_url: record.audioDemoUrl || null,
    velocidades_suportadas: record.supportedSpeeds,
    capa_url: record.coverImageUrl || null,
    texto_orientacao: record.guidanceText || null,
    pontos_chave: record.keyPoints,
    exercicios_praticos: record.practiceTasks,
    cifras: record.chords,
    tablatura: record.tabSnippet || null,
    partituras_complementares_ids: record.complementarySheetIds,
    partituras_complementares_titulos: record.complementarySheetTitles,
    pdf_url: record.pdfUrl || null,
    links_adicionais: record.additionalLinks,
    tipo_acesso: record.accessType,
    planos_permitidos: record.allowedPlans,
    status: record.status,
    publicado: record.status === 'publicada',
    created_by: record.createdBy || user?.id || null,
    updated_at: new Date().toISOString(),
  });

  const handleSaveLesson = async (e: React.FormEvent, overrideStatus?: LessonStatus) => {
    e.preventDefault();
    if (!isAuthorizedDeveloper) {
      showToast('Acesso negado: apenas o desenvolvedor pode gerenciar aulas.');
      return;
    }

    const title = fTitle.trim();
    if (!title) {
      setFormError('Informe o título da aula.');
      return;
    }

    if (fYoutubeUrl.trim() && !extractYouTubeEmbedUrl(fYoutubeUrl)) {
      setFormError('A URL do YouTube informada não é válida. Use um link youtube.com/watch?v=... ou youtu.be/...');
      return;
    }
    if (fExternalVideoUrl.trim() && !sanitizeExternalHttpUrl(fExternalVideoUrl)) {
      setFormError('A URL de vídeo externo deve começar com https:// ou http://.');
      return;
    }
    if (fVideoFileUrl.trim() && !sanitizeExternalHttpUrl(fVideoFileUrl)) {
      setFormError('A URL do arquivo de vídeo deve começar com https:// ou http://.');
      return;
    }
    if (fAudioDemoUrl.trim() && !sanitizeExternalHttpUrl(fAudioDemoUrl)) {
      setFormError('A URL do áudio demonstrativo deve começar com https:// ou http://.');
      return;
    }
    if (fCoverImageUrl.trim() && !sanitizeExternalHttpUrl(fCoverImageUrl)) {
      setFormError('A URL da imagem de capa deve começar com https:// ou http://.');
      return;
    }
    if (fPdfUrl.trim() && !sanitizeExternalHttpUrl(fPdfUrl)) {
      setFormError('A URL do PDF complementar deve começar com https:// ou http://.');
      return;
    }

    setFormError(null);
    setIsSavingLesson(true);

    try {
      const targetStatus = overrideStatus || fStatus;
      const instObj = instruments.find((i) => i.id === fInstrumentId);
      const selectedSheetTitles = availableSheets
        .filter((s) => fComplementarySheetIds.includes(String(s.id)))
        .map((s) => s.title);

      const newRecord: LessonRecord = {
        id: editingLesson?.id || `draft_${Date.now()}`,
        instrumentId: fInstrumentId,
        instrumentName: instObj?.name || fInstrumentId,
        courseId: editingLesson?.courseId || null,
        title,
        module: fModule.trim() || 'Módulo 1: Fundamentos',
        moduleOrder: Math.max(1, Number(fModuleOrder) || 1),
        lessonNumber: Math.max(1, Number(fLessonNumber) || 1),
        order: Math.max(1, Number(fOrder) || 1),
        level: fLevel,
        duration: fDuration.trim(),
        teacher: fTeacher.trim() || instObj?.teacher || 'Equipe Tutti',
        summary: fSummary.trim(),
        pedagogicalObjectives: fObjectives.trim(),
        prerequisites: fPrerequisites.trim(),
        keywords: fKeywords
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
        youtubeUrl: fYoutubeUrl.trim() ? sanitizeExternalHttpUrl(fYoutubeUrl) : undefined,
        externalVideoUrl: fExternalVideoUrl.trim()
          ? sanitizeExternalHttpUrl(fExternalVideoUrl)
          : undefined,
        videoFileUrl: fVideoFileUrl.trim() ? sanitizeExternalHttpUrl(fVideoFileUrl) : undefined,
        audioDemoUrl: fAudioDemoUrl.trim() ? sanitizeExternalHttpUrl(fAudioDemoUrl) : undefined,
        demoMelody: editingLesson?.demoMelody || [],
        supportedSpeeds: fSupportedSpeeds.length > 0 ? fSupportedSpeeds : [1],
        coverImageUrl: fCoverImageUrl.trim() ? sanitizeExternalHttpUrl(fCoverImageUrl) : undefined,
        videoPoster: editingLesson?.videoPoster || instObj?.emoji || '🎵',
        guidanceText: fGuidanceText.trim(),
        keyPoints: fKeyPointsText
          .split('\n')
          .map((p) => p.trim())
          .filter(Boolean),
        practiceTasks: fPracticeTasks,
        chords: fChordsText
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        tabSnippet: fTabSnippet,
        complementarySheetIds: fComplementarySheetIds,
        complementarySheetTitles: selectedSheetTitles,
        pdfUrl: fPdfUrl.trim() ? sanitizeExternalHttpUrl(fPdfUrl) : undefined,
        additionalLinks: fAdditionalLinks,
        accessType: fAccessType,
        allowedPlans: fAccessType === 'gratuita' ? ['free', 'pro', 'ultra'] : fAllowedPlans,
        status: targetStatus,
        createdAt: editingLesson?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: editingLesson?.createdBy || user?.id || null,
        source: dbWriteEnabled ? 'supabase' : (editingLesson?.source || 'legacy_static'),
      };

      if (dbWriteEnabled) {
        const dbPayload = buildLessonPayloadForDb(newRecord);
        if (editingLesson && !editingLesson.id.startsWith('draft_')) {
          const { data: updated, error } = await supabase
            .from('aulas')
            .update(dbPayload)
            .eq('id', editingLesson.id)
            .select()
            .single();
          if (error) throw error;
          if (updated) newRecord.id = String(updated.id);
        } else {
          const { data: inserted, error } = await supabase
            .from('aulas')
            .insert(dbPayload)
            .select()
            .single();
          if (error) throw error;
          if (inserted) newRecord.id = String(inserted.id);
        }
        await loadWorkspace();
        showToast(
          targetStatus === 'publicada'
            ? `Aula "${newRecord.title}" publicada no Supabase!`
            : `Aula "${newRecord.title}" salva como ${targetStatus}.`
        );
      } else {
        // Etapa 1 safe preview state (no Supabase writes until Etapa 2 migration is approved)
        setLessons((prev) =>
          sortLessons(
            editingLesson
              ? prev.map((l) => (l.id === editingLesson.id ? newRecord : l))
              : [...prev, newRecord]
          )
        );
        showToast(
          `Etapa 1 (pré-visualização): "${newRecord.title}" atualizada no painel. Persistência definitiva no Supabase será ativada na Etapa 2.`
        );
      }

      setIsLessonModalOpen(false);
      setEditingLesson(null);
    } catch (err: any) {
      setFormError(err?.message || 'Não foi possível salvar a aula.');
    } finally {
      setIsSavingLesson(false);
    }
  };

  const handleChangeLessonStatus = async (lesson: LessonRecord, nextStatus: LessonStatus) => {
    if (!isAuthorizedDeveloper) return;
    if (dbWriteEnabled && !lesson.id.startsWith('draft_')) {
      const { error } = await supabase
        .from('aulas')
        .update({
          status: nextStatus,
          publicado: nextStatus === 'publicada',
          updated_at: new Date().toISOString(),
        })
        .eq('id', lesson.id);
      if (error) {
        showToast(`Erro ao atualizar status no Supabase: ${error.message}`);
        return;
      }
      await loadWorkspace();
    } else {
      setLessons((prev) =>
        prev.map((l) =>
          l.id === lesson.id ? { ...l, status: nextStatus, updatedAt: new Date().toISOString() } : l
        )
      );
    }
    showToast(
      nextStatus === 'publicada'
        ? `Aula "${lesson.title}" publicada!`
        : nextStatus === 'arquivada'
        ? `Aula "${lesson.title}" arquivada.`
        : `Aula "${lesson.title}" movida para rascunho.`
    );
  };

  const handleDuplicateLesson = async (lesson: LessonRecord) => {
    if (!isAuthorizedDeveloper) return;
    const siblingCount = lessons.filter(
      (l) =>
        l.instrumentId === lesson.instrumentId &&
        l.level === lesson.level &&
        l.module === lesson.module
    ).length;

    const copy: LessonRecord = {
      ...lesson,
      id: `draft_copy_${Date.now()}`,
      title: `${lesson.title} (Cópia)`,
      order: siblingCount + 1,
      lessonNumber: siblingCount + 1,
      status: 'rascunho',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: user?.id || null,
    };

    if (dbWriteEnabled) {
      const { error } = await supabase.from('aulas').insert(buildLessonPayloadForDb(copy));
      if (error) {
        showToast(`Erro ao duplicar aula: ${error.message}`);
        return;
      }
      await loadWorkspace();
    } else {
      setLessons((prev) => sortLessons([...prev, copy]));
    }
    showToast(`Cópia criada em rascunho: "${copy.title}".`);
  };

  const handleReorderLesson = async (lessonId: string, direction: 'up' | 'down') => {
    if (!isAuthorizedDeveloper) return;
    const updated = reorderLessonPreservingIds(lessons, lessonId, direction);
    setLessons(updated);

    if (dbWriteEnabled) {
      const target = updated.find((l) => l.id === lessonId);
      if (target) {
        const siblings = updated.filter(
          (l) =>
            l.instrumentId === target.instrumentId &&
            l.level === target.level &&
            l.module === target.module &&
            !l.id.startsWith('draft_')
        );
        await Promise.all(
          siblings.map((item) =>
            supabase
              .from('aulas')
              .update({
                ordem: item.order,
                numero_aula: item.lessonNumber,
                updated_at: new Date().toISOString(),
              })
              .eq('id', item.id)
          )
        );
      }
    }
    showToast('Ordem das aulas atualizada preservando IDs e progresso dos alunos.');
  };

  const handleConfirmDeleteLesson = async () => {
    if (!isAuthorizedDeveloper || !lessonToDelete) return;
    setIsDeleting(true);
    try {
      if (dbWriteEnabled && !lessonToDelete.id.startsWith('draft_')) {
        const { error } = await supabase.from('aulas').delete().eq('id', lessonToDelete.id);
        if (error) throw error;
        await loadWorkspace();
      } else {
        setLessons((prev) => prev.filter((l) => l.id !== lessonToDelete.id));
      }
      showToast(`Aula "${lessonToDelete.title}" removida.`);
      setLessonToDelete(null);
    } catch (err: any) {
      showToast(`Erro ao excluir aula: ${err?.message || 'verifique permissões.'}`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorizedDeveloper) return;
    const cleanTitle = mTitle.trim();
    if (!cleanTitle) return;

    const newMod: LessonModule = {
      id: `mod_${mInstrumentId}_${Date.now()}`,
      instrumentId: mInstrumentId,
      title: cleanTitle,
      level: mLevel,
      order: Math.max(1, Number(mOrder) || 1),
      teacher: mTeacher.trim(),
      description: mDescription.trim(),
      published: mPublished,
      createdAt: new Date().toISOString(),
    };

    if (dbWriteEnabled) {
      const { error } = await supabase.from('cursos').insert({
        id: newMod.id,
        instrumento_id: newMod.instrumentId,
        titulo: newMod.title,
        nivel: newMod.level,
        ordem: newMod.order,
        professor: newMod.teacher || null,
        descricao: newMod.description || null,
        publicado: newMod.published,
      });
      if (error) {
        showToast(`Erro ao criar módulo no Supabase: ${error.message}`);
        return;
      }
      await loadWorkspace();
    } else {
      setModules((prev) => [...prev, newMod]);
    }

    showToast(`Módulo "${newMod.title}" adicionado à trilha de ${mInstrumentId}.`);
    setMTitle('');
    setMDescription('');
    setIsModuleModalOpen(false);
  };

  // Preview evaluation for "Visualizar como"
  const previewLessonsForSelectedInstrument = useMemo(() => {
    return sortLessons(
      lessons.filter((lesson) => {
        if (lesson.instrumentId !== previewInstrumentId) return false;
        const ev = evaluateLessonAccess({
          lesson,
          userRole: profile?.role,
          approvalStatus: profile?.approvalStatus,
          previewMode: previewRole,
        });
        return ev.canViewInCatalog;
      })
    );
  }, [lessons, previewInstrumentId, previewRole, profile?.role, profile?.approvalStatus]);

  if (!isAuthorizedDeveloper) {
    return (
      <div className="p-8 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-center space-y-2">
        <ShieldCheck className="mx-auto text-rose-400" size={28} />
        <h3 className="font-syne font-bold text-white text-base">Acesso Exclusivo do Desenvolvedor</h3>
        <p className="text-xs text-slate-300">
          Somente o desenvolvedor autorizado pode criar, editar, publicar ou excluir aulas do catálogo Tutti.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-white/10 pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 text-xs font-bold border border-cyan-500/30 mb-2">
            <BookOpen size={14} /> Gestão Pedagógica Exclusiva do Desenvolvedor
          </div>
          <h2 className="text-xl sm:text-2xl font-syne font-black text-white">
            Gerenciamento de Aulas
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Administre aulas, módulos, vídeos, áudios, partituras complementares, exercícios e regras de acesso de todos os instrumentos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            <span>Atualizar</span>
          </button>
          <button
            type="button"
            onClick={() => setIsPreviewModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 text-violet-300 border border-violet-500/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Eye size={14} />
            <span>Visualizar como</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMInstrumentId(instrumentFilter !== 'todos' ? instrumentFilter : 'sax');
              setIsModuleModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Layers size={14} />
            <span>Novo Módulo</span>
          </button>
          <button
            type="button"
            onClick={() => openCreateLessonModal(instrumentFilter !== 'todos' ? instrumentFilter : 'sax')}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 via-cyan-400 to-violet-500 text-black font-syne font-black text-xs flex items-center gap-1.5 shadow-lg hover:opacity-95 cursor-pointer"
          >
            <Plus size={15} />
            <span>Nova Aula</span>
          </button>
        </div>
      </div>

      {/* Stage 1 Read-Only Audit Status Banner */}
      <div
        className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
          dbWriteEnabled
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
            : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
        }`}
      >
        <div className="flex items-start gap-3">
          <Database size={18} className={dbWriteEnabled ? 'text-emerald-400 shrink-0 mt-0.5' : 'text-amber-400 shrink-0 mt-0.5'} />
          <div className="space-y-1">
            <div className="font-bold text-white">
              {dbWriteEnabled
                ? 'Base Supabase sincronizada para CRUD completo de Aulas e Módulos'
                : 'Etapa 1 (Auditoria & Preparação Frontend) — Banco de dados preservado sem alterações'}
            </div>
            <p className="text-[11px] opacity-90 leading-relaxed">
              {dbWriteEnabled
                ? `Tabelas detectadas: ${schemaAudit?.aulasCount ?? 0} aula(s), ${schemaAudit?.cursosCount ?? 0} módulo(s), ${schemaAudit?.instrumentosCount ?? 0} instrumento(s).`
                : `Leitura segura ativa (fonte atual: ${dataSource === 'supabase' ? 'Supabase' : 'Catálogo base do projeto'}; ${schemaAudit?.aulasCount ?? 0} registro(s) em public.aulas; ${
                    !dynamicLessonsWriteFlag
                      ? 'escrita bloqueada por flag (VITE_TUTTI_DYNAMIC_LESSONS_ENABLED=false)'
                      : `${schemaAudit?.missingColumns.length ?? 0} coluna(s) pendente(s) para Etapa 2`
                  }). Alterações feitas agora funcionam como pré-visualização segura neste painel até você autorizar a estrutura, as permissões e ativar o backend.`}
            </p>
          </div>
        </div>
        <a
          href="/tutti_aulas_sql_rls_revisao.pdf"
          download="tutti_aulas_sql_rls_revisao.pdf"
          className="shrink-0 px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
        >
          <Download size={14} />
          <span>Baixar Revisão SQL & RLS (PDF)</span>
        </a>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-[#0b0d14] p-4 rounded-2xl border border-white/10">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Total Cadastradas</div>
          <div className="text-2xl font-syne font-black text-white mt-1">{kpis.total}</div>
        </div>
        <div className="bg-[#0b0d14] p-4 rounded-2xl border border-emerald-500/20">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Publicadas</div>
          <div className="text-2xl font-syne font-black text-emerald-400 mt-1">{kpis.published}</div>
        </div>
        <div className="bg-[#0b0d14] p-4 rounded-2xl border border-amber-500/20">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Rascunhos</div>
          <div className="text-2xl font-syne font-black text-amber-400 mt-1">{kpis.drafts}</div>
        </div>
        <div className="bg-[#0b0d14] p-4 rounded-2xl border border-white/10">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Arquivadas</div>
          <div className="text-2xl font-syne font-black text-slate-300 mt-1">{kpis.archived}</div>
        </div>
        <div className="bg-[#0b0d14] p-4 rounded-2xl border border-cyan-500/20">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Aulas Gratuitas</div>
          <div className="text-2xl font-syne font-black text-cyan-400 mt-1">{kpis.freeCount}</div>
        </div>
        <div className="bg-[#0b0d14] p-4 rounded-2xl border border-violet-500/20">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Instrumentos Ativos</div>
          <div className="text-2xl font-syne font-black text-violet-400 mt-1">
            {kpis.coveredInstruments}/{instruments.length}
          </div>
        </div>
      </div>

      {/* Instrument Overview Pills */}
      <div className="bg-[#0b0d14] p-4 rounded-2xl border border-white/10 space-y-2.5">
        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
          <span>Cobertura por Instrumento (Publicadas / Cadastradas)</span>
          <span className="text-[10px] text-slate-500">Clique para filtrar</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setInstrumentFilter('todos')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              instrumentFilter === 'todos'
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                : 'bg-[#131722] border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            Todos ({lessons.length})
          </button>
          {instruments.map((inst) => {
            const counts = instrumentCounts.get(inst.id) || { total: 0, published: 0 };
            const isSelected = instrumentFilter === inst.id;
            return (
              <button
                key={inst.id}
                type="button"
                onClick={() => setInstrumentFilter(inst.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                    : counts.published === 0
                    ? 'bg-[#131722] border-amber-500/20 text-slate-400 hover:border-amber-500/40'
                    : 'bg-[#131722] border-white/10 text-slate-200 hover:border-white/25'
                }`}
              >
                <span>{inst.emoji}</span>
                <span>{inst.name}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                    counts.published > 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-400'
                  }`}
                >
                  {counts.published}/{counts.total}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search & Filters Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-[#0b0d14] p-4 rounded-2xl border border-white/10">
        <div className="lg:col-span-2 relative">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por título, módulo, instrutor ou palavra-chave..."
            className="w-full bg-[#131722] text-white border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs outline-none focus:border-cyan-400"
          />
        </div>

        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          className="bg-[#131722] text-white border border-white/10 rounded-xl px-3 py-2 text-xs outline-none focus:border-cyan-400"
        >
          <option value="todos">Todos os Níveis</option>
          <option value="Iniciante">Iniciante</option>
          <option value="Intermediário">Intermediário</option>
          <option value="Avançado">Avançado</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-[#131722] text-white border border-white/10 rounded-xl px-3 py-2 text-xs outline-none focus:border-cyan-400"
        >
          <option value="todos">Todos os Status</option>
          <option value="publicada">Publicadas</option>
          <option value="rascunho">Rascunhos</option>
          <option value="arquivada">Arquivadas</option>
        </select>

        <select
          value={accessFilter}
          onChange={(e) => setAccessFilter(e.target.value)}
          className="bg-[#131722] text-white border border-white/10 rounded-xl px-3 py-2 text-xs outline-none focus:border-cyan-400"
        >
          <option value="todos">Todos os Acessos</option>
          <option value="gratuita">Gratuitas</option>
          <option value="assinantes">Assinantes</option>
        </select>
      </div>

      {/* Hierarchical Catalog: Instrumento -> Nível -> Módulo -> Aula */}
      {isLoading ? (
        <div className="p-12 text-center rounded-2xl bg-[#0b0d14] border border-white/10 text-xs text-slate-400">
          Carregando estrutura de aulas e módulos...
        </div>
      ) : hierarchyGroups.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-[#0b0d14] border border-white/10 space-y-3">
          <BookOpen size={32} className="mx-auto text-slate-500" />
          <h3 className="font-syne font-bold text-white text-base">
            Nenhuma aula encontrada para este filtro
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {instrumentFilter !== 'todos'
              ? 'Este instrumento ainda não possui aulas cadastradas para os filtros selecionados. Clique em "Nova Aula" para iniciar a trilha.'
              : 'Ajuste os filtros ou cadastre uma nova aula.'}
          </p>
          <button
            type="button"
            onClick={() => openCreateLessonModal(instrumentFilter !== 'todos' ? instrumentFilter : 'sax')}
            className="px-4 py-2 rounded-xl bg-cyan-500 text-black font-bold text-xs cursor-pointer"
          >
            + Cadastrar Aula Neste Instrumento
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {hierarchyGroups.map((group) => {
            const isExpanded = expandedInstruments[group.instrument.id] !== false;
            return (
              <div
                key={group.instrument.id}
                className="bg-[#0b0d14] border border-white/10 rounded-2xl overflow-hidden"
              >
                {/* Instrument Header */}
                <div className="p-4 bg-[#131722] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedInstruments((prev) => ({
                        ...prev,
                        [group.instrument.id]: !isExpanded,
                      }))
                    }
                    className="flex items-center gap-3 text-left cursor-pointer"
                  >
                    <span className="text-2xl">{group.instrument.emoji}</span>
                    <div>
                      <h3 className="font-syne font-black text-base text-white">
                        {group.instrument.name}
                      </h3>
                      <div className="text-[11px] text-slate-400">
                        {group.publishedCount} publicada(s) • {group.totalCount} cadastrada(s) •{' '}
                        {group.levels.length} nível(is)
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => openCreateLessonModal(group.instrument.id)}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>+ Aula em {group.instrument.name}</span>
                  </button>
                </div>

                {/* Levels -> Modules -> Lessons */}
                {isExpanded && (
                  <div className="p-4 space-y-5">
                    {group.levels.map((lvlGroup) => (
                      <div key={lvlGroup.level} className="space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-violet-500/20 text-violet-300 border border-violet-500/30">
                            Nível: {lvlGroup.level}
                          </span>
                        </div>

                        {lvlGroup.modules.map((modGroup) => (
                          <div
                            key={`${lvlGroup.level}_${modGroup.moduleTitle}`}
                            className="rounded-xl border border-white/10 bg-[#131722]/60 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between border-b border-white/5 pb-2">
                              <div className="font-syne font-bold text-sm text-white flex items-center gap-2">
                                <Layers size={14} className="text-amber-400" />
                                <span>{modGroup.moduleTitle}</span>
                              </div>
                              <span className="text-[11px] text-slate-400 font-mono">
                                {modGroup.lessons.length} aula(s)
                              </span>
                            </div>

                            <div className="space-y-2">
                              {modGroup.lessons.map((lesson, idx) => (
                                <div
                                  key={lesson.id}
                                  className="p-3 rounded-xl bg-[#0b0d14] border border-white/10 hover:border-cyan-500/30 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                                >
                                  <div className="space-y-1.5 flex-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-200 font-mono text-[10px] font-bold">
                                        #{lesson.order}
                                      </span>
                                      <span className="font-bold text-sm text-white truncate">
                                        {lesson.title}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                          lesson.status === 'publicada'
                                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                            : lesson.status === 'arquivada'
                                            ? 'bg-slate-500/20 text-slate-300 border border-slate-500/30'
                                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                        }`}
                                      >
                                        {lesson.status === 'publicada'
                                          ? 'Publicada'
                                          : lesson.status === 'arquivada'
                                          ? 'Arquivada'
                                          : 'Rascunho'}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                                          lesson.accessType === 'gratuita'
                                            ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                                            : 'bg-violet-500/15 text-violet-300 border border-violet-500/30'
                                        }`}
                                      >
                                        {lesson.accessType === 'gratuita' ? (
                                          <Unlock size={10} />
                                        ) : (
                                          <Lock size={10} />
                                        )}
                                        {lesson.accessType === 'gratuita' ? 'Gratuita' : 'Assinantes'}
                                      </span>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                                      <span>Instrutor: {lesson.teacher || 'Não informado'}</span>
                                      {lesson.duration && (
                                        <span className="flex items-center gap-1">
                                          <Clock size={11} /> {lesson.duration}
                                        </span>
                                      )}
                                      {lesson.youtubeUrl && (
                                        <span className="text-rose-400 flex items-center gap-1">
                                          <Youtube size={11} /> YouTube
                                        </span>
                                      )}
                                      {(lesson.externalVideoUrl || lesson.videoFileUrl) && (
                                        <span className="text-cyan-400 flex items-center gap-1">
                                          <Video size={11} /> Vídeo
                                        </span>
                                      )}
                                      {(lesson.audioDemoUrl || lesson.demoMelody.length > 0) && (
                                        <span className="text-emerald-400 flex items-center gap-1">
                                          <Headphones size={11} /> Áudio
                                        </span>
                                      )}
                                      {lesson.complementarySheetIds.length > 0 && (
                                        <span className="text-amber-300 flex items-center gap-1">
                                          <Music size={11} /> {lesson.complementarySheetIds.length} partitura(s)
                                        </span>
                                      )}
                                      {lesson.pdfUrl && (
                                        <span className="text-violet-300 flex items-center gap-1">
                                          <FileText size={11} /> PDF
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Row Actions */}
                                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => void handleReorderLesson(lesson.id, 'up')}
                                      title="Mover para cima (preserva ID e progresso)"
                                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 disabled:opacity-30 cursor-pointer"
                                    >
                                      <ArrowUp size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === modGroup.lessons.length - 1}
                                      onClick={() => void handleReorderLesson(lesson.id, 'down')}
                                      title="Mover para baixo (preserva ID e progresso)"
                                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 disabled:opacity-30 cursor-pointer"
                                    >
                                      <ArrowDown size={13} />
                                    </button>

                                    {lesson.status !== 'publicada' ? (
                                      <button
                                        type="button"
                                        onClick={() => void handleChangeLessonStatus(lesson, 'publicada')}
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-black text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                      >
                                        <CheckCircle2 size={12} />
                                        <span>Publicar</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => void handleChangeLessonStatus(lesson, 'rascunho')}
                                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 text-[11px] font-bold cursor-pointer"
                                      >
                                        Ocultar
                                      </button>
                                    )}

                                    {lesson.status !== 'arquivada' && (
                                      <button
                                        type="button"
                                        onClick={() => void handleChangeLessonStatus(lesson, 'arquivada')}
                                        title="Arquivar aula"
                                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
                                      >
                                        <Archive size={13} />
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() => openEditLessonModal(lesson)}
                                      title="Editar aula"
                                      className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500 text-cyan-300 hover:text-black text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                    >
                                      <Edit size={12} />
                                      <span>Editar</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => void handleDuplicateLesson(lesson)}
                                      title="Duplicar aula"
                                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
                                    >
                                      <Copy size={13} />
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => setLessonToDelete(lesson)}
                                      title="Excluir aula"
                                      className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 cursor-pointer"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL A: CRIAR / EDITAR AULA COMPLETA */}
      {isLessonModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="bg-[#131722] border-2 border-cyan-500/40 rounded-3xl p-6 sm:p-8 max-w-3xl w-full shadow-2xl space-y-6 relative my-auto max-h-[92vh] overflow-y-auto modal-dark">
            <button
              type="button"
              onClick={() => setIsLessonModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 cursor-pointer"
            >
              <X size={20} />
            </button>

            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 text-xs font-bold border border-cyan-500/30 mb-2">
                <BookOpen size={13} /> {editingLesson ? 'Editar Aula' : 'Nova Aula Pedagógica'}
              </div>
              <h3 className="text-2xl font-syne font-black text-white">
                {editingLesson ? `Editar: ${editingLesson.title}` : 'Cadastrar Nova Aula'}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Apenas os campos principais são obrigatórios. Preencha os recursos multimídia e didáticos aplicáveis a esta aula.
              </p>
            </div>

            {formError && (
              <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2.5">
                <AlertTriangle size={16} className="text-rose-400 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleSaveLesson(e)} className="space-y-6 text-xs">
              {/* SEÇÃO 1: INFORMAÇÕES PRINCIPAIS */}
              <section className="p-4 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-4">
                <h4 className="font-syne font-bold text-sm text-cyan-300 border-b border-white/10 pb-2">
                  1. Informações Principais
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Título da Aula *
                    </label>
                    <input
                      type="text"
                      required
                      value={fTitle}
                      onChange={(e) => setFTitle(e.target.value)}
                      placeholder="Ex: Aula 1: Anatomia do Instrumento e Primeira Nota"
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-cyan-400"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Instrumento *
                    </label>
                    <select
                      value={fInstrumentId}
                      onChange={(e) => setFInstrumentId(e.target.value)}
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-cyan-400"
                    >
                      {instruments.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.emoji} {inst.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Nível
                    </label>
                    <select
                      value={fLevel}
                      onChange={(e) => setFLevel(e.target.value as LessonLevel)}
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-cyan-400"
                    >
                      <option value="Iniciante">Iniciante</option>
                      <option value="Intermediário">Intermediário</option>
                      <option value="Avançado">Avançado</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Módulo / Trilha *
                    </label>
                    <input
                      type="text"
                      required
                      list="tutti-lesson-modules"
                      value={fModule}
                      onChange={(e) => setFModule(e.target.value)}
                      placeholder="Ex: Módulo 1: Fundamentos"
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-cyan-400"
                    />
                    <datalist id="tutti-lesson-modules">
                      {modulesForSelectedFormInstrument.map((m) => (
                        <option key={m.id} value={m.title} />
                      ))}
                    </datalist>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                        Nº Módulo
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={fModuleOrder}
                        onChange={(e) => setFModuleOrder(e.target.value)}
                        className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3 py-2.5"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                        Nº Aula
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={fLessonNumber}
                        onChange={(e) => setFLessonNumber(e.target.value)}
                        className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3 py-2.5"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                        Ordem
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={fOrder}
                        onChange={(e) => setFOrder(e.target.value)}
                        className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3 py-2.5"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Duração Estimada (Opcional)
                    </label>
                    <input
                      type="text"
                      value={fDuration}
                      onChange={(e) => setFDuration(e.target.value)}
                      placeholder="Ex: 15 min"
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Professor / Instrutor
                    </label>
                    <input
                      type="text"
                      value={fTeacher}
                      onChange={(e) => setFTeacher(e.target.value)}
                      placeholder="Ex: Prof. Henrique Prado"
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Descrição / Resumo
                    </label>
                    <textarea
                      rows={2}
                      value={fSummary}
                      onChange={(e) => setFSummary(e.target.value)}
                      placeholder="Resumo claro do que o aluno aprenderá nesta aula..."
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl p-3"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Objetivos Pedagógicos (Opcional)
                    </label>
                    <textarea
                      rows={2}
                      value={fObjectives}
                      onChange={(e) => setFObjectives(e.target.value)}
                      placeholder="Competências musicais desenvolvidas..."
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl p-3"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Pré-requisitos (Opcional)
                    </label>
                    <textarea
                      rows={2}
                      value={fPrerequisites}
                      onChange={(e) => setFPrerequisites(e.target.value)}
                      placeholder="Ex: Conhecer postura básica e escala de Sol..."
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl p-3"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Palavras-chave (separadas por vírgula)
                    </label>
                    <input
                      type="text"
                      value={fKeywords}
                      onChange={(e) => setFKeywords(e.target.value)}
                      placeholder="embocadura, respiração, escala pentatônica"
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                    />
                  </div>
                </div>
              </section>

              {/* SEÇÃO 2: VÍDEO E ÁUDIO */}
              <section className="p-4 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-4">
                <h4 className="font-syne font-bold text-sm text-emerald-300 border-b border-white/10 pb-2">
                  2. Vídeo e Áudio (Opcional — sem simulações artificiais)
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      URL do YouTube
                    </label>
                    <input
                      type="url"
                      value={fYoutubeUrl}
                      onChange={(e) => setFYoutubeUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      URL de Vídeo Externo Autorizado (MP4/HLS)
                    </label>
                    <input
                      type="url"
                      value={fExternalVideoUrl}
                      onChange={(e) => setFExternalVideoUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      URL de Arquivo de Vídeo (CDN / Storage)
                    </label>
                    <input
                      type="url"
                      value={fVideoFileUrl}
                      onChange={(e) => setFVideoFileUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Áudio Demonstrativo (MP3/WAV URL)
                    </label>
                    <input
                      type="url"
                      value={fAudioDemoUrl}
                      onChange={(e) => setFAudioDemoUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Imagem de Capa (URL)
                    </label>
                    <input
                      type="url"
                      value={fCoverImageUrl}
                      onChange={(e) => setFCoverImageUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Velocidades de Reprodução Suportadas
                    </label>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {SPEED_OPTIONS.map((spd) => {
                        const active = fSupportedSpeeds.includes(spd);
                        return (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => toggleSpeedOption(spd)}
                            className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold border cursor-pointer ${
                              active
                                ? 'bg-cyan-500 text-black border-cyan-400'
                                : 'bg-[#131722] text-slate-400 border-white/10'
                            }`}
                          >
                            {spd}x
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              {/* SEÇÃO 3: MATERIAIS DIDÁTICOS */}
              <section className="p-4 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-4">
                <h4 className="font-syne font-bold text-sm text-amber-300 border-b border-white/10 pb-2">
                  3. Materiais Didáticos (Todos opcionais)
                </h4>

                <div className="space-y-3">
                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Texto de Orientação Pedagógica
                    </label>
                    <textarea
                      rows={2}
                      value={fGuidanceText}
                      onChange={(e) => setFGuidanceText(e.target.value)}
                      placeholder="Orientações detalhadas passo a passo para o estudo..."
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl p-3"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                        Pontos-chave (1 por linha)
                      </label>
                      <textarea
                        rows={4}
                        value={fKeyPointsText}
                        onChange={(e) => setFKeyPointsText(e.target.value)}
                        placeholder={'Postura relaxada dos ombros\nColuna de ar contínua\nAtaque suave de língua'}
                        className="w-full bg-[#131722] text-white border border-white/10 rounded-xl p-3"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                        Tablatura / Digitação (Monospace)
                      </label>
                      <textarea
                        rows={4}
                        value={fTabSnippet}
                        onChange={(e) => setFTabSnippet(e.target.value)}
                        placeholder={'G4 -> A4 -> B4 -> D5 -> E5'}
                        className="w-full bg-[#131722] text-cyan-300 font-mono border border-white/10 rounded-xl p-3"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                        Cifras / Acordes (separados por vírgula)
                      </label>
                      <input
                        type="text"
                        value={fChordsText}
                        onChange={(e) => setFChordsText(e.target.value)}
                        placeholder="Fmaj7, G7, Gm7, C7"
                        className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                        PDF Complementar (URL)
                      </label>
                      <input
                        type="url"
                        value={fPdfUrl}
                        onChange={(e) => setFPdfUrl(e.target.value)}
                        placeholder="https://.../guia-da-aula.pdf"
                        className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                      />
                    </div>
                  </div>

                  {/* Exercícios Práticos */}
                  <div className="space-y-2 pt-1">
                    <label className="block text-slate-300 font-bold uppercase text-[10px]">
                      Exercícios Práticos ({fPracticeTasks.length})
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newTaskText}
                        onChange={(e) => setNewTaskText(e.target.value)}
                        placeholder="Ex: Tocar a escala pentatônica a 70 BPM por 2 minutos..."
                        className="flex-1 bg-[#131722] text-white border border-white/10 rounded-xl px-3 py-2"
                      />
                      <button
                        type="button"
                        onClick={handleAddPracticeTask}
                        className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500 text-cyan-300 hover:text-black font-bold cursor-pointer"
                      >
                        + Adicionar
                      </button>
                    </div>
                    {fPracticeTasks.length > 0 && (
                      <div className="space-y-1.5">
                        {fPracticeTasks.map((task, idx) => (
                          <div
                            key={task.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#131722] border border-white/10"
                          >
                            <span className="text-slate-200">
                              {idx + 1}. {task.text}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setFPracticeTasks((prev) => prev.filter((t) => t.id !== task.id))
                              }
                              className="text-rose-400 hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Partituras Complementares */}
                  {availableSheets.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <label className="block text-slate-300 font-bold uppercase text-[10px]">
                        Partituras Complementares Vinculadas ({fComplementarySheetIds.length})
                      </label>
                      <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 rounded-xl bg-[#131722] border border-white/10">
                        {availableSheets.slice(0, 40).map((sheet) => {
                          const sheetIdStr = String(sheet.id);
                          const checked = fComplementarySheetIds.includes(sheetIdStr);
                          return (
                            <label
                              key={sheetIdStr}
                              className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white/5 cursor-pointer text-[11px]"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setFComplementarySheetIds((prev) => [...prev, sheetIdStr]);
                                  } else {
                                    setFComplementarySheetIds((prev) =>
                                      prev.filter((id) => id !== sheetIdStr)
                                    );
                                  }
                                }}
                              />
                              <span className="text-slate-200 truncate">{sheet.title}</span>
                              <span className="text-slate-500 text-[10px] ml-auto shrink-0">
                                {sheet.instrument}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Links de Materiais Adicionais */}
                  <div className="space-y-2 pt-1">
                    <label className="block text-slate-300 font-bold uppercase text-[10px]">
                      Links de Materiais Adicionais ({fAdditionalLinks.length})
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                      <input
                        type="text"
                        value={newLinkLabel}
                        onChange={(e) => setNewLinkLabel(e.target.value)}
                        placeholder="Nome do material"
                        className="sm:col-span-2 bg-[#131722] text-white border border-white/10 rounded-xl px-3 py-2"
                      />
                      <input
                        type="url"
                        value={newLinkUrl}
                        onChange={(e) => setNewLinkUrl(e.target.value)}
                        placeholder="https://..."
                        className="sm:col-span-2 bg-[#131722] text-white border border-white/10 rounded-xl px-3 py-2"
                      />
                      <button
                        type="button"
                        onClick={handleAddResourceLink}
                        className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                      >
                        + Link
                      </button>
                    </div>
                    {fAdditionalLinks.length > 0 && (
                      <div className="space-y-1">
                        {fAdditionalLinks.map((lnk, idx) => (
                          <div
                            key={`${lnk.url}_${idx}`}
                            className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#131722] border border-white/10"
                          >
                            <span className="flex items-center gap-1.5 text-cyan-300 truncate">
                              <LinkIcon size={12} /> {lnk.label}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setFAdditionalLinks((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-rose-400 cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* SEÇÃO 4: CONTROLE DE ACESSO E PUBLICAÇÃO */}
              <section className="p-4 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-4">
                <h4 className="font-syne font-bold text-sm text-violet-300 border-b border-white/10 pb-2">
                  4. Controle de Acesso & Publicação
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Tipo de Acesso
                    </label>
                    <select
                      value={fAccessType}
                      onChange={(e) => setFAccessType(e.target.value as LessonAccessType)}
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                    >
                      <option value="gratuita">Aula Gratuita (aberta a todos)</option>
                      <option value="assinantes">Exclusiva para Assinantes / Professores Aprovados</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                      Status de Publicação
                    </label>
                    <select
                      value={fStatus}
                      onChange={(e) => setFStatus(e.target.value as LessonStatus)}
                      className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                    >
                      <option value="rascunho">Rascunho (visível apenas ao Desenvolvedor)</option>
                      <option value="publicada">Publicada (visível conforme permissão)</option>
                      <option value="arquivada">Arquivada (oculta do catálogo)</option>
                    </select>
                  </div>
                </div>

                {fAccessType === 'assinantes' && (
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <span className="text-[11px] font-bold text-slate-400">Planos liberados:</span>
                    {[
                      { id: 'pro', label: 'Tutti Pro (Vitalício)' },
                      { id: 'ultra', label: 'Tutti Ultra (Mensal / Trimestral / Semestral)' },
                    ].map((plan) => (
                      <label key={plan.id} className="flex items-center gap-2 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fAllowedPlans.includes(plan.id)}
                          onChange={() => toggleAllowedPlan(plan.id)}
                        />
                        <span>{plan.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </section>

              {/* Form Footer Actions */}
              <div className="flex flex-wrap justify-end gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsLessonModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isSavingLesson}
                  onClick={(e) => void handleSaveLesson(e, 'rascunho')}
                  className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-bold cursor-pointer"
                >
                  Salvar como Rascunho
                </button>
                <button
                  type="submit"
                  disabled={isSavingLesson}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 via-cyan-400 to-violet-500 text-black font-syne font-black flex items-center gap-2 shadow-lg hover:opacity-95 cursor-pointer"
                >
                  <Check size={15} />
                  <span>
                    {isSavingLesson
                      ? 'Salvando...'
                      : fStatus === 'publicada'
                      ? 'Salvar e Publicar'
                      : 'Salvar Aula'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL B: NOVO MÓDULO / TRILHA */}
      {isModuleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="bg-[#131722] border-2 border-amber-500/40 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5 relative modal-dark">
            <button
              type="button"
              onClick={() => setIsModuleModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 cursor-pointer"
            >
              <X size={20} />
            </button>

            <div>
              <h3 className="text-xl font-syne font-black text-white">Criar Módulo / Trilha</h3>
              <p className="text-xs text-slate-400 mt-1">
                Organize aulas em módulos progressivos dentro de cada instrumento e nível.
              </p>
            </div>

            <form onSubmit={(e) => void handleCreateModule(e)} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                  Instrumento *
                </label>
                <select
                  value={mInstrumentId}
                  onChange={(e) => setMInstrumentId(e.target.value)}
                  className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                >
                  {instruments.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.emoji} {inst.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                    Nível
                  </label>
                  <select
                    value={mLevel}
                    onChange={(e) => setMLevel(e.target.value as LessonLevel)}
                    className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                  >
                    <option value="Iniciante">Iniciante</option>
                    <option value="Intermediário">Intermediário</option>
                    <option value="Avançado">Avançado</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                    Ordem
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={mOrder}
                    onChange={(e) => setMOrder(e.target.value)}
                    className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                  Nome do Módulo *
                </label>
                <input
                  type="text"
                  required
                  value={mTitle}
                  onChange={(e) => setMTitle(e.target.value)}
                  placeholder="Ex: Módulo 3: Improvisação no Choro"
                  className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                  Professor Responsável (Opcional)
                </label>
                <input
                  type="text"
                  value={mTeacher}
                  onChange={(e) => setMTeacher(e.target.value)}
                  className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-xl px-3.5 py-2.5"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold uppercase text-[10px] mb-1">
                  Descrição (Opcional)
                </label>
                <textarea
                  rows={2}
                  value={mDescription}
                  onChange={(e) => setMDescription(e.target.value)}
                  className="w-full bg-[#0b0d14] text-white border border-white/10 rounded-xl p-3"
                />
              </div>

              <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mPublished}
                  onChange={(e) => setMPublished(e.target.checked)}
                />
                <span>Módulo ativo na trilha</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsModuleModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-slate-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-black font-syne font-black cursor-pointer"
                >
                  Criar Módulo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL C: VISUALIZAR COMO (SIMULAÇÃO SOMENTE VISUAL) */}
      {isPreviewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="bg-[#131722] border-2 border-violet-500/40 rounded-3xl p-6 sm:p-8 max-w-3xl w-full shadow-2xl space-y-5 relative my-auto max-h-[90vh] overflow-y-auto modal-dark">
            <button
              type="button"
              onClick={() => setIsPreviewModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 cursor-pointer"
            >
              <X size={20} />
            </button>

            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/20 text-violet-300 text-xs font-bold border border-violet-500/30 mb-2">
                <Eye size={13} /> Simulação Isolada de Visualização (Não altera permissões reais)
              </div>
              <h3 className="text-xl font-syne font-black text-white">
                Pré-visualizar Catálogo por Perfil
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#0b0d14] p-4 rounded-2xl border border-white/10 text-xs">
              <div>
                <label className="block text-slate-400 font-bold uppercase text-[10px] mb-1">
                  Simular Perfil
                </label>
                <select
                  value={previewRole}
                  onChange={(e) => setPreviewRole(e.target.value as LessonPreviewRole)}
                  className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3 py-2"
                >
                  <option value="real">Desenvolvedor (visão completa)</option>
                  <option value="aluno_free">Aluno Gratuito (Plano Grátis)</option>
                  <option value="aluno_pro">Aluno Assinante (Tutti Pro / Ultra)</option>
                  <option value="professor">Professor Aprovado</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 font-bold uppercase text-[10px] mb-1">
                  Instrumento
                </label>
                <select
                  value={previewInstrumentId}
                  onChange={(e) => setPreviewInstrumentId(e.target.value)}
                  className="w-full bg-[#131722] text-white border border-white/10 rounded-xl px-3 py-2"
                >
                  {instruments.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.emoji} {inst.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {previewLessonsForSelectedInstrument.length === 0 ? (
              <div className="p-10 text-center rounded-2xl bg-[#0b0d14] border border-white/10 space-y-2">
                <BookOpen size={28} className="mx-auto text-slate-500" />
                <p className="text-sm font-bold text-white">
                  Nenhuma aula publicada para este instrumento no momento.
                </p>
                <p className="text-xs text-slate-400">
                  Este é o texto oficial exibido ao usuário quando o instrumento não possui aulas publicadas.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {previewLessonsForSelectedInstrument.map((lesson) => {
                  const access = evaluateLessonAccess({
                    lesson,
                    userRole: profile?.role,
                    approvalStatus: profile?.approvalStatus,
                    previewMode: previewRole,
                  });
                  return (
                    <div
                      key={lesson.id}
                      className="p-4 rounded-2xl bg-[#0b0d14] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-[10px] text-cyan-400 font-bold uppercase">
                          {lesson.level} • {lesson.module}
                        </div>
                        <div className="font-syne font-bold text-white text-sm">{lesson.title}</div>
                        <div className="text-xs text-slate-400">
                          {lesson.teacher} {lesson.duration ? `• ${lesson.duration}` : ''}
                        </div>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 self-start sm:self-center ${
                          access.unlocked
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {access.unlocked ? <Unlock size={12} /> : <Lock size={12} />}
                        <span>{access.unlocked ? 'Liberada' : `Bloqueada (${access.requiredPlansLabel})`}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL D: CONFIRMAÇÃO EXPLÍCITA DE EXCLUSÃO */}
      {lessonToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="bg-[#131722] border-2 border-rose-500/40 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 modal-dark">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle size={24} />
              <h3 className="font-syne font-black text-lg text-white">Confirmar Exclusão da Aula</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Você está prestes a excluir permanentemente a aula <strong>"{lessonToDelete.title}"</strong>.
              Caso alunos já tenham registrado histórico de conclusão (<code>lesson_progress</code>), recomenda-se{' '}
              <strong>Arquivar</strong> a aula em vez de excluí-la.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLessonToDelete(null)}
                className="px-4 py-2 rounded-xl bg-white/5 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = lessonToDelete;
                  setLessonToDelete(null);
                  void handleChangeLessonStatus(target, 'arquivada');
                }}
                className="px-4 py-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-bold cursor-pointer"
              >
                Arquivar em vez de excluir
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDeleteLesson()}
                className="px-4 py-2 rounded-xl bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                {isDeleting ? 'Excluindo...' : 'Excluir Definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
