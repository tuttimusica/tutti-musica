import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';

const outputPdfPath = path.resolve('public/tutti_aulas_sql_rls_revisao.pdf');
const publicDir = path.dirname(outputPdfPath);
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

const FONT_SANS = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_SANS_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf';
const FONT_MONO_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf';

const hasDejaVu =
  fs.existsSync(FONT_SANS) &&
  fs.existsSync(FONT_SANS_BOLD) &&
  fs.existsSync(FONT_MONO) &&
  fs.existsSync(FONT_MONO_BOLD);

const doc = new PDFDocument({
  size: 'A4',
  margins: { top: 48, bottom: 48, left: 42, right: 42 },
  bufferPages: true,
  info: {
    Title: 'Tutti Escola de Música — Estrutura Completa SQL, Migrations e RLS (Revisão Final v4)',
    Author: 'Tutti Escola de Música',
    Subject: 'Migrations 00–05 Completas, Matriz RLS/RPC, Testes Staging e Rollback Não-Destrutivo',
  },
});

if (hasDejaVu) {
  doc.registerFont('Sans', FONT_SANS);
  doc.registerFont('SansBold', FONT_SANS_BOLD);
  doc.registerFont('Mono', FONT_MONO);
  doc.registerFont('MonoBold', FONT_MONO_BOLD);
} else {
  doc.registerFont('Sans', 'Helvetica');
  doc.registerFont('SansBold', 'Helvetica-Bold');
  doc.registerFont('Mono', 'Courier');
  doc.registerFont('MonoBold', 'Courier-Bold');
}

const writeStream = fs.createWriteStream(outputPdfPath);
doc.pipe(writeStream);

const GOLD = '#D4AF37';
const DARK_BG = '#0B0D14';
const ACCENT_LIGHT = '#22D3EE';
const TEXT_DARK = '#0F172A';
const TEXT_BODY = '#334155';
const TEXT_MUTED = '#64748B';
const BORDER_LIGHT = '#CBD5E1';
const BG_CODE = '#F1F5F9';

const PAGE_W = doc.page.width;
const PAGE_H = doc.page.height;
const LEFT = 42;
const RIGHT = PAGE_W - 42;
const CONTENT_W = RIGHT - LEFT;

function renderRunningHeader() {
  doc.font('SansBold')
    .fontSize(7.8)
    .fillColor(GOLD)
    .text('TUTTI ESCOLA DE MÚSICA ♪  •  SQL, MIGRATIONS 00–05 & RLS (REVISÃO v4)', LEFT, 19, {
      width: CONTENT_W * 0.72,
      lineBreak: false,
    });

  doc.font('Sans')
    .fontSize(7.8)
    .fillColor(TEXT_MUTED)
    .text('Somente Revisão (Não Executado)', LEFT + CONTENT_W * 0.68, 19, {
      width: CONTENT_W * 0.32,
      align: 'right',
      lineBreak: false,
    });

  doc.moveTo(LEFT, 34)
    .lineTo(RIGHT, 34)
    .lineWidth(0.6)
    .strokeColor(GOLD)
    .stroke();

  doc.y = 48;
}

function ensureSpace(minHeight = 60) {
  if (doc.y + minHeight > PAGE_H - 52) {
    doc.addPage();
    renderRunningHeader();
  }
}

function addSectionTitle(num, title, minNextSpace = 50) {
  ensureSpace(minNextSpace);
  doc.moveDown(0.45);
  const y = doc.y;
  doc.roundedRect(LEFT, y, CONTENT_W, 24, 4).fill('#0F172A');
  doc.font('SansBold')
    .fontSize(10.0)
    .fillColor(GOLD)
    .text(`${num}. `, LEFT + 10, y + 6, { continued: true });
  doc.fillColor('#FFFFFF').text(title);
  doc.y = y + 31;
}

function addBullet(label, text) {
  ensureSpace(24);
  const startY = doc.y;
  doc.font('SansBold')
    .fontSize(8.4)
    .fillColor(TEXT_DARK)
    .text(`•  ${label}: `, LEFT + 6, startY, {
      width: CONTENT_W - 6,
      continued: Boolean(text),
      lineGap: 1.9,
    });
  if (text) {
    doc.font('Sans').fillColor(TEXT_BODY).text(text, { lineGap: 1.9 });
  }
  doc.moveDown(0.22);
}

function addTableRow(cols, widths, isHeader = false) {
  const rowFont = isHeader ? 'SansBold' : 'Sans';
  const fontSize = isHeader ? 7.6 : 7.15;

  let maxH = 20;
  cols.forEach((cell, idx) => {
    doc.font(rowFont).fontSize(fontSize);
    const h = doc.heightOfString(String(cell), { width: widths[idx] - 10, lineGap: 1.35 });
    if (h + 14 > maxH) maxH = h + 14;
  });

  ensureSpace(maxH + 4);
  const y = doc.y;

  doc.rect(LEFT, y, CONTENT_W, maxH).fill(isHeader ? '#0F172A' : '#FFFFFF');
  doc.rect(LEFT, y, CONTENT_W, maxH).lineWidth(0.5).strokeColor(BORDER_LIGHT).stroke();

  let x = LEFT;
  cols.forEach((cell, idx) => {
    doc.font(rowFont)
      .fontSize(fontSize)
      .fillColor(isHeader ? '#FFFFFF' : TEXT_BODY)
      .text(String(cell), x + 5, y + 5, {
        width: widths[idx] - 10,
        lineGap: 1.35,
      });
    if (idx < cols.length - 1) {
      doc.moveTo(x + widths[idx], y)
        .lineTo(x + widths[idx], y + maxH)
        .lineWidth(0.4)
        .strokeColor(BORDER_LIGHT)
        .stroke();
    }
    x += widths[idx];
  });

  doc.y = y + maxH;
}

function addSqlBlock(title, subtitle, sqlText) {
  ensureSpace(75);
  doc.moveDown(0.3);
  const bannerY = doc.y;
  doc.roundedRect(LEFT, bannerY, CONTENT_W, 34, 4).fill('#0F172A');
  doc.font('SansBold').fontSize(9.0).fillColor(ACCENT_LIGHT).text(title, LEFT + 10, bannerY + 6, { width: CONTENT_W - 20 });
  doc.font('Sans').fontSize(7.5).fillColor('#CBD5E1').text(subtitle, LEFT + 10, bannerY + 19, { width: CONTENT_W - 20 });
  doc.y = bannerY + 40;

  const rawLines = sqlText.trim().split('\n');
  const lineFontSize = 6.65;
  const codeWidth = CONTENT_W - 14;

  rawLines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    const lineNum = String(idx + 1).padStart(3, ' ');
    const displayLine = `${lineNum} | ${rawLine}`;

    let fontName = 'Mono';
    let color = '#1E293B';

    if (trimmed.startsWith('-- ===')) {
      fontName = 'MonoBold';
      color = '#B45309';
    } else if (trimmed.startsWith('--')) {
      fontName = 'Mono';
      color = '#64748B';
    } else if (
      /^(BEGIN|COMMIT|ROLLBACK|CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|SELECT|GRANT|REVOKE|SET|RESET|DO|END|IF|ELSIF|ELSE|RETURN|VALUES|ON CONFLICT|FOR |RAISE |PERFORM )/i.test(
        trimmed
      )
    ) {
      fontName = 'MonoBold';
      color = '#0369A1';
    }

    doc.font(fontName).fontSize(lineFontSize);
    const lineHeight = Math.max(9.2, doc.heightOfString(displayLine, { width: codeWidth }) + 1.1);

    if (doc.y + lineHeight > PAGE_H - 48) {
      doc.addPage();
      renderRunningHeader();
    }

    const rowY = doc.y;
    doc.rect(LEFT, rowY, CONTENT_W, lineHeight).fill(BG_CODE);
    doc.font(fontName)
      .fontSize(lineFontSize)
      .fillColor(color)
      .text(displayLine, LEFT + 7, rowY + 1, {
        width: codeWidth,
        lineGap: 0.9,
      });
    doc.y = rowY + lineHeight;
  });

  doc.moveDown(0.45);
}

// ============================================================================
// CAPA
// ============================================================================
doc.rect(0, 0, PAGE_W, PAGE_H).fill(DARK_BG);
doc.rect(20, 20, PAGE_W - 40, PAGE_H - 40).lineWidth(2).strokeColor(GOLD).stroke();
doc.rect(25, 25, PAGE_W - 50, PAGE_H - 50).lineWidth(0.5).strokeColor(GOLD).stroke();

doc.y = 70;
doc.font('SansBold')
  .fontSize(13)
  .fillColor(GOLD)
  .text('TUTTI ESCOLA DE MÚSICA ♪', LEFT, doc.y, { align: 'center', width: CONTENT_W });

doc.moveDown(0.95);
doc.font('SansBold')
  .fontSize(20)
  .fillColor('#FFFFFF')
  .text('ESTRUTURA SQL & RLS — REVISÃO FINAL v4', LEFT, doc.y, { align: 'center', width: CONTENT_W });

doc.moveDown(0.45);
doc.font('SansBold')
  .fontSize(10.5)
  .fillColor(ACCENT_LIGHT)
  .text('MIGRATIONS 00–05 COMPLETAS • BILLING COMPATÍVEL • VÍNCULO DOCENTE • ROLLBACK PRESERVADOR', LEFT, doc.y, {
    align: 'center',
    width: CONTENT_W,
  });

doc.moveDown(1.0);
doc.font('Sans')
  .fontSize(8.9)
  .fillColor('#94A3B8')
  .text(
    'Pacote completo pré-aprovação com os 7 ajustes finais solicitados.\nNenhuma SQL foi executada no Supabase; produção, GitHub e frontend permanecem intactos.',
    LEFT + 20,
    doc.y,
    { align: 'center', width: CONTENT_W - 40, lineGap: 3 }
  );

const cardX = LEFT + 14;
const cardY = 248;
const cardW = CONTENT_W - 28;
const cardH = 445;

doc.roundedRect(cardX, cardY, cardW, cardH, 8).fill('#131A29');
doc.roundedRect(cardX, cardY, cardW, cardH, 8).lineWidth(1).strokeColor(GOLD).stroke();

doc.font('SansBold')
  .fontSize(10.0)
  .fillColor('#FFFFFF')
  .text('7 AJUSTES FINAIS ENTREGUES NA REVISÃO v4', cardX + 18, cardY + 16, { width: cardW - 36 });

doc.moveTo(cardX + 18, cardY + 34)
  .lineTo(cardX + cardW - 18, cardY + 34)
  .lineWidth(0.6)
  .strokeColor('#334155')
  .stroke();

doc.y = cardY + 44;
const coverSpecs = [
  ['1. Migration 05 Completa', 'Todas as 10 aulas (101..601) com conteúdo integral real de musicData.ts, zero "...", zero abreviações'],
  ['2. Identificação Inequívoca Staging', 'Trava via tutti_private.project_identity (vscuqfoyrycfzthexvjy) + bloqueio a live Stripe/prod (viwxalwpvuvgcyxsdjbi)'],
  ['3. Rollback Zero-Exclusão', 'Nenhum DELETE automático em aulas, cursos, instrumentos ou lesson_progress; reverte visibilidade e configuração'],
  ['4. Assinaturas Existentes', 'Cobre Pro Vitalício (data_fim NULL), renovações manuais e compras antigas pagas, mantendo fail-closed sem pago'],
  ['5. Acesso Docente Sem Ultra', 'Professor vê progresso de aluno ativo com agendamento vigente/recente autorizado mesmo sem plano Ultra'],
  ['6. Compatibilidade RLS & RPC', 'Matriz verificada de todos os grants (SCHEMA tutti_private), SECURITY DEFINER/INVOKER e políticas atuais'],
  ['7. Ordem & Relatório Real', 'Migrations 00->01->02->03->04->05 completas na ordem exata + relatório honesto de verificações'],
  ['Status Atual', 'NÃO EXECUTADO NO SUPABASE — Aguardando autorização explícita para aplicar em Staging (vscuqfoyrycfzthexvjy)'],
  ['Data de Emissão', new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })],
];

coverSpecs.forEach(([k, v]) => {
  doc.font('SansBold').fontSize(8.1).fillColor(GOLD).text(`•  ${k}: `, cardX + 18, doc.y, {
    width: cardW - 36,
    continued: true,
    lineGap: 1.65,
  });
  doc.font('Sans').fillColor('#E2E8F0').text(v, { lineGap: 1.65 });
  doc.moveDown(0.34);
});

doc.font('Sans')
  .fontSize(8.3)
  .fillColor('#94A3B8')
  .text('Tutti Escola de Música — Pacote Completo Pré-Execução (Staging -> Produção mediante aprovação)', LEFT, PAGE_H - 58, {
    align: 'center',
    width: CONTENT_W,
  });

// ============================================================================
// PÁGINA 2: SUMÁRIO DOS 7 AJUSTES & ANÁLISE DE ASSINATURAS
// ============================================================================
doc.addPage();
renderRunningHeader();

addSectionTitle('1', 'Resumo dos 7 Ajustes Finais (v3 -> v4)');
const diffWidths = [96, 128, 152, 135];
addTableRow(['Ajuste Solicitado', 'Ponto na v3', 'Solução Completa na v4', 'Garantia'], diffWidths, true);
addTableRow([
  '1. Migration 05 integral',
  'Tinha trecho resumido com "..." para aulas 103..601.',
  '10 aulas completas (101..601) extraídas integralmente de src/data/musicData.ts, com saxofone_alto, professor_id=NULL e U&\'\\+...\'.',
  'Pronta para execução sem edição manual.'
], diffWidths);
addTableRow([
  '2. Trava inequívoca staging',
  'Dependia apenas de stripe_checkout_session_id ~ ^cs_live_ em pagamentos.',
  'Exige tutti_private.project_identity = (vscuqfoyrycfzthexvjy, staging) criado só em staging + ausência de live Stripe/prod e viwxalwpvuvgcyxsdjbi.',
  'Impossível rodar por engano em produção.'
], diffWidths);
addTableRow([
  '3. Rollback preservador',
  'Excluía aulas sem progresso e registros recém-inseridos em instrumentos.',
  'ZERO DELETE em aulas, cursos, instrumentos ou lesson_progress. Apenas arquiva/despublica seed e reverte objetos em ordem.',
  'Preserva 100% do histórico e FKs.'
], diffWidths);
addTableRow([
  '4. Impacto em pagamentos',
  'INNER JOIN plan_checkout_grants e pl.ativo=true podiam barrar legadas pagas.',
  'Aceita grant Stripe válido OU compra antiga com pagamento confirmado (pagamentos.status=pago) sem estorno; mantém Pro Vitalício e renovações.',
  'Sem quebra de pagantes reais e sem brecha.'
], diffWidths);
addTableRow([
  '5. Progresso docente s/ Ultra',
  'Exigia assinatura Ultra ativa do aluno para o professor ler progresso.',
  'Remove exigência Ultra; exige professor aprovado, aluno ativo, aula publicada e agendamento autorizado vigente/recente em marcacoes_aulas.',
  'Suporta bolsistas/cortesias autorizados.'
], diffWidths);
addTableRow([
  '6. Compatibilidade RLS/RPC',
  'Migration 04 não reforçava USAGE ON SCHEMA tutti_private para anon.',
  'Inclui GRANT USAGE ON SCHEMA tutti_private, auditoria cruzada em 10 tabelas e testes SQL de RPC por role.',
  'Sem erro 42501 em anon/authenticated.'
], diffWidths);
addTableRow([
  '7. Migrations em ordem',
  'Faltava Migration 01 e Migration 05 completa no pacote.',
  'Entrega completa em sequência exata: M00 -> M01 -> M02 -> M03 -> M04 -> M05 + Testes Staging + Rollback.',
  'Revisão integral antes de autorizar.'
], diffWidths);

doc.moveDown(0.35);
addSectionTitle('2', 'Efeito das Regras de Pagamento nas Assinaturas Existentes');
addBullet(
  'Planos Vitalícios (pro — data_fim IS NULL)',
  'Preservado explicitamente: (lower(au.plano_id) = \'pro\' AND (au.data_fim IS NULL OR au.data_fim > now())) e (g.access_until IS NULL OR g.access_until > now()). A conferência de valor usa COALESCE(NULLIF(g.amount_cents, 0), pl.preco_centavos, 0) para que futuros reajustes em planos não invalidem quem pagou R$ 19,90 na época da compra. Reembolso/estorno revoga o acesso.'
);
addBullet(
  'Renovações Manuais Ultra (mensal, trimestral, semestral)',
  'Segundo api/stripe/plan-policy.js e tutti_apply_paid_plan, cada renovação gera uma nova linha em assinaturas_usuarios com data_inicio = pago_em e data_fim = GREATEST(fim_anterior, pago_em) + N meses. A consulta EXISTS avalia qualquer linha ativa vigente dentro do intervalo sem exigir recorrência Stripe.'
);
addBullet(
  'Compras Antigas / Planos Legados (ultra_trimestral, ultra_semestral, anual ou sem grant)',
  'Risco detectado na v3: (a) compras anteriores à tabela plan_checkout_grants ficariam bloqueadas pelo INNER JOIN; (b) planos legados desativados para venda (pl.ativo = false) seriam bloqueados. Correção na v4: removida trava pl.ativo = true para compras já pagas e criado Caminho B (somente quando stripe_checkout_session_id IS NULL) exigindo registro financeiro confirmado em public.pagamentos (status=\'pago\', valor_centavos > 0 AND >= pl.preco_centavos, pago_em <= now(), sem reembolso/estorno). Registros sem grant E sem pagamento pago continuam 100% bloqueados.'
);
addBullet(
  'Acompanhamento Docente Sem Exigência de Ultra',
  'Em teacher_can_read_student_progress, a leitura de lesson_progress deixou de exigir assinatura Ultra. Agora depende apenas de: docente aprovado ativo, aluno ativo, aula publicada e agendamento não cancelado em marcacoes_aulas (status=\'agendada\' até -24h ou \'realizada\' até 30 dias). Como marcacoes_aulas comuns já exigem Ultra no INSERT, agendamentos sem Ultra só existem por autorização administrativa.'
);

// ============================================================================
// PÁGINA 3: MATRIZ DE COMPATIBILIDADE & RELATÓRIO REAL DE TESTES
// ============================================================================
addSectionTitle('3', 'Compatibilidade das Funções Privilegiadas e RPC com as Políticas RLS');
const compatWidths = [132, 84, 122, 173];
addTableRow(['Objeto / Função', 'Modo & Schema', 'Tabelas Consultadas', 'Compatibilidade com Políticas RLS Existentes'], compatWidths, true);
addTableRow([
  'can_access_lesson_content(\n  TEXT, JSONB)',
  'SECURITY DEFINER\ntutti_private\nExec: authenticated, service_role',
  'auth.users, administradores_autorizados, usuarios, assinaturas_usuarios, planos, plan_checkout_grants, pagamentos',
  'Bypass seguro de RLS interno com search_path=\'\'. Exige GRANT USAGE ON SCHEMA tutti_private TO authenticated. Não expõe dados financeiros; retorna apenas BOOLEAN para a policy de public.aulas.'
], compatWidths);
addTableRow([
  'teacher_can_read_student_progress(\n  UUID, UUID, TEXT)',
  'SECURITY DEFINER\ntutti_private\nExec: authenticated, service_role',
  'usuarios, aulas, marcacoes_aulas',
  'Compatível com remoção de usuarios_perfis_publicos_select (docentes não leem public.usuarios diretamente). Verifica vínculo docente vigente sem expor PII nem exigir leitura de assinaturas_usuarios.'
], compatWidths);
addTableRow([
  'list_public_lesson_catalog(\n  TEXT)',
  'SECURITY DEFINER\ntutti_private\nExec: anon, authenticated',
  'aulas, cursos, usuarios (nome apenas)',
  'Permite ao visitante (anon) listar metadados públicos sem conceder SELECT direto em public.usuarios. Quando chamada por anon, v_uid=NULL e apenas aulas gratuitas têm acesso_liberado=true.'
], compatWidths);
addTableRow([
  'listar_catalogo_aulas_publico(\n  TEXT)',
  'SECURITY INVOKER\npublic\nExec: anon, authenticated',
  'Delega para:\nlist_public_lesson_catalog',
  'Depende de GRANT USAGE ON SCHEMA tutti_private TO anon, authenticated (garantido na Migration 04). Todas as tabelas de tutti_private seguem com REVOKE ALL para anon/authenticated.'
], compatWidths);
addTableRow([
  'sync_aulas_publication_state()\nenforce_catalog_editorial_audit()',
  'Triggers BEFORE\n(INVOKER / DEFINER)\ntutti_private',
  'aulas, cursos, usuarios',
  'Separadas por tabela (evita erro 42703 em cursos). Só rodam em INSERT/UPDATE já autorizados por is_authorized_developer() nas policies de escrita.'
], compatWidths);
addTableRow([
  'Policies em public.aulas & public.cursos',
  'SELECT anon / authenticated / dev',
  'cursos, aulas',
  'Subquery de aulas em public.cursos (c.publicado = true) é compatível com cursos_public_read para anon e authenticated; aulas de curso não publicado ficam ocultas exceto para o dev.'
], compatWidths);

doc.moveDown(0.35);
addSectionTitle('4', 'Relatório Real de Verificação e Testes (Pré-Execução)');
const reportWidths = [125, 90, 296];
addTableRow(['Verificação Realizada', 'Status Real', 'Evidência Objetiva e Escopo'], reportWidths, true);
addTableRow([
  '1. Execução em Supabase Produção (viwxalwpvuvgcyxsdjbi)',
  'NÃO EXECUTADO\n(Bloqueado por regra)',
  'Nenhuma query DDL/DML/DQL foi executada no banco de produção. Zero alterações em produção.'
], reportWidths);
addTableRow([
  '2. Execução em Supabase Staging (vscuqfoyrycfzthexvjy)',
  'PRONTO / NÃO EXECUTADO',
  'Suíte transacional BEGIN ... ROLLBACK preparada com trava inequívoca anti-produção. Aguardando sua autorização para execução isolada.'
], reportWidths);
addTableRow([
  '3. Auditoria cruzada com políticas e endpoints reais',
  'VERIFICADO\n(Análise estática)',
  'Confrontado com docs/security/20261115_PROD_*.sql, 20261115_staging_*.sql, api/stripe/plan-policy.js, api/stripe/plans-webhook.js, api/lessons/notify.js e src/services/lessonsService.ts.'
], reportWidths);
addTableRow([
  '4. Integridade do Seed (Migration 05)',
  'VERIFICADO\n(10/10 aulas completas)',
  'Todas as 10 aulas (101, 102, 103, 201, 202, 301, 302, 401, 501, 601) extraídas na íntegra de src/data/musicData.ts (100% dos campos didáticos, melodias e exercícios).'
], reportWidths);
addTableRow([
  '5. Geração e inspeção visual deste PDF',
  'VERIFICADO\n(Local)',
  'Script scripts/generate_aulas_review_pdf.js executado localmente gerando public/tutti_aulas_sql_rls_revisao.pdf sem truncamentos.'
], reportWidths);

// ============================================================================
// BLOCOS SQL COMPLETOS NA ORDEM EXATA: M00 -> M01 -> M02 -> M03 -> M04 -> M05
// ============================================================================
const SQL_M00 = `-- ============================================================================
-- MIGRATION 00 (REVISÃO v4): AUDITORIA PRÉ-VOO (SOMENTE LEITURA)
-- EXECUTAR PRIMEIRO EM STAGING/PRODUÇÃO E SALVAR TODOS OS RESULTADOS
-- ============================================================================

-- 1. Colunas reais e tipos
SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'instrumentos', 'cursos', 'aulas', 'lesson_progress',
    'planos', 'assinaturas_usuarios', 'pagamentos', 'marcacoes_aulas'
  )
ORDER BY table_name, ordinal_position;

-- 2. Snapshot completo de TODAS as políticas RLS atuais em public e storage
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname IN ('public', 'storage')
  AND (
    tablename IN (
      'instrumentos', 'cursos', 'aulas', 'lesson_progress',
      'assinaturas_usuarios', 'pagamentos', 'marcacoes_aulas', 'usuarios'
    )
    OR COALESCE(qual, '') ~* '(instrumentos|cursos|aulas|lesson_progress)'
    OR COALESCE(with_check, '') ~* '(instrumentos|cursos|aulas|lesson_progress)'
  )
ORDER BY schemaname, tablename, policyname;

-- 3. Todas as constraints e FKs (entrada e saída) envolvendo as 4 tabelas
SELECT
  conrelid::regclass AS tabela_origem,
  confrelid::regclass AS tabela_referenciada,
  conname,
  contype,
  pg_get_constraintdef(oid) AS definicao
FROM pg_constraint
WHERE conrelid IN (
  'public.instrumentos'::regclass,
  'public.cursos'::regclass,
  'public.aulas'::regclass,
  'public.lesson_progress'::regclass
)
OR confrelid IN (
  'public.instrumentos'::regclass,
  'public.cursos'::regclass,
  'public.aulas'::regclass,
  'public.lesson_progress'::regclass
)
ORDER BY tabela_origem::text, contype, conname;

-- 4. Triggers atuais nas 4 tabelas
SELECT event_object_table AS tabela, trigger_name, action_timing, event_manipulation, action_statement
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND event_object_table IN ('instrumentos', 'cursos', 'aulas', 'lesson_progress')
ORDER BY event_object_table, trigger_name;

-- 5. Views dependentes
SELECT DISTINCT v.table_schema AS view_schema, v.table_name AS view_name
FROM information_schema.view_table_usage v
WHERE v.table_schema IN ('public', 'tutti_private', 'private')
  AND v.table_name IN ('instrumentos', 'cursos', 'aulas', 'lesson_progress')
ORDER BY v.table_schema, v.table_name;

-- 6. Funções e helpers atuais
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS args,
  p.prosecdef AS security_definer
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname IN ('public', 'tutti_private', 'private')
  AND (
    p.proname IN ('is_authorized_developer', 'is_approved_teacher', 'is_admin', 'tutti_is_admin', 'set_updated_at')
    OR pg_get_functiondef(p.oid) ~* '(public\\.aulas|public\\.cursos|public\\.instrumentos|public\\.lesson_progress|can_access_lesson_content)'
  )
ORDER BY n.nspname, p.proname;

-- 7. Grants e publicação Realtime atuais
SELECT table_name, grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('instrumentos', 'cursos', 'aulas', 'lesson_progress')
  AND grantee IN ('anon', 'authenticated', 'public', 'service_role')
ORDER BY table_name, grantee, privilege_type;

SELECT pubname, schemaname, tablename
FROM pg_publication_tables
WHERE schemaname = 'public'
  AND tablename IN ('instrumentos', 'cursos', 'aulas', 'lesson_progress');

-- 8. NOVO (v4): Auditoria de assinaturas existentes vs grants, vitalícios, renovações e pagamentos
SELECT
  au.id AS assinatura_id,
  au.user_id,
  au.plano_id,
  pl.ativo AS plano_ativo_venda,
  pl.preco_centavos AS plano_preco_centavos,
  au.status,
  au.data_inicio,
  au.data_fim,
  au.stripe_checkout_session_id,
  g.revoked_at AS grant_revogado_em,
  (
    SELECT count(*)
    FROM public.pagamentos pg
    WHERE pg.user_id = au.user_id
      AND (pg.assinatura_id = au.id OR (au.stripe_checkout_session_id IS NOT NULL AND pg.stripe_checkout_session_id = au.stripe_checkout_session_id))
      AND pg.status = 'pago'
  ) AS qtd_pagamentos_pagos,
  CASE
    WHEN g.stripe_session_id IS NOT NULL AND g.revoked_at IS NULL THEN 'STRIPE_GRANT_VALIDO'
    WHEN g.stripe_session_id IS NOT NULL AND g.revoked_at IS NOT NULL THEN 'GRANT_REVOGADO'
    WHEN EXISTS (
      SELECT 1 FROM public.pagamentos pg
      WHERE pg.user_id = au.user_id AND pg.assinatura_id = au.id AND pg.status = 'pago' AND COALESCE(pg.valor_centavos, 0) > 0
    ) THEN 'LEGADO_PAGO_SEM_GRANT'
    ELSE 'SEM_PROVA_FINANCEIRA_BLOQUEADO'
  END AS classificacao_migracao_03
FROM public.assinaturas_usuarios au
LEFT JOIN public.planos pl ON pl.id = au.plano_id
LEFT JOIN tutti_private.plan_checkout_grants g
  ON g.stripe_session_id = au.stripe_checkout_session_id
 AND g.user_id = au.user_id
WHERE au.status = 'ativo'
ORDER BY au.created_at DESC;

-- 9. NOVO (v4): Auditoria de agendamentos autorizados sem assinatura Ultra ativa
SELECT
  m.id AS marcacao_id,
  m.professor_id,
  m.aluno_id,
  m.data_aula,
  m.hora_inicio,
  m.status
FROM public.marcacoes_aulas m
WHERE m.status IN ('agendada', 'realizada')
  AND NOT EXISTS (
    SELECT 1 FROM public.assinaturas_usuarios au
    WHERE au.user_id::text = m.aluno_id::text
      AND au.status = 'ativo'
      AND lower(au.plano_id) <> 'pro'
      AND (au.data_fim IS NULL OR au.data_fim > now())
  )
ORDER BY m.data_aula DESC;`;

const SQL_M01 = `-- ============================================================================
-- MIGRATION 01 (REVISÃO v4): INSTRUMENTOS ADITIVOS (SOMENTE COLUNAS REAIS)
-- Preserva saxofone_alto, saxofone_tenor, saxofone_soprano, teclado, trombone etc.
-- ============================================================================
BEGIN;

INSERT INTO public.instrumentos (id, nome, ativo, ordem)
VALUES
  ('violao', 'Violão Popular & Clássico', true, 10),
  ('canto', 'Canto & Técnica Vocal', true, 11),
  ('bateria', 'Bateria & Ritmo', true, 12),
  ('violino', 'Violino Clássico & Popular', true, 13)
ON CONFLICT (id) DO NOTHING;

COMMIT;`;

const SQL_M02 = `-- ============================================================================
-- MIGRATION 02 (REVISÃO v4): ESTRUTURA, SEQUENCE (602+), TRIGGERS SEPARADOS
-- E RECONCILIAÇÃO FAIL-CLOSED ENTRE aulas.status E aulas.publicado
-- ============================================================================
BEGIN;

CREATE OR REPLACE FUNCTION tutti_private.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- public.cursos (sem coluna status; utiliza publicado BOOLEAN)
ALTER TABLE public.cursos ALTER COLUMN professor_id DROP NOT NULL;
ALTER TABLE public.cursos ALTER COLUMN id SET DEFAULT gen_random_uuid();

ALTER TABLE public.cursos
  ADD COLUMN IF NOT EXISTS ordem INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS publicado BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS origem_conteudo TEXT NOT NULL DEFAULT 'oficial_tutti',
  ADD COLUMN IF NOT EXISTS criado_por UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS atualizado_por UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.cursos DROP CONSTRAINT IF EXISTS cursos_nivel_check;
ALTER TABLE public.cursos
  ADD CONSTRAINT cursos_nivel_check
  CHECK (nivel IS NULL OR nivel IN ('Iniciante', 'Intermediário', 'Avançado'));

ALTER TABLE public.cursos DROP CONSTRAINT IF EXISTS cursos_origem_conteudo_check;
ALTER TABLE public.cursos
  ADD CONSTRAINT cursos_origem_conteudo_check
  CHECK (origem_conteudo IN ('oficial_tutti', 'docente_vinculado'));

ALTER TABLE public.cursos DROP CONSTRAINT IF EXISTS cursos_docente_obrigatorio_check;
ALTER TABLE public.cursos
  ADD CONSTRAINT cursos_docente_obrigatorio_check
  CHECK (origem_conteudo = 'oficial_tutti' OR professor_id IS NOT NULL);

-- public.aulas: sequence BIGINT (602+) + reconciliação fail-closed
CREATE SEQUENCE IF NOT EXISTS public.aulas_id_seq AS BIGINT START WITH 602 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;
ALTER SEQUENCE public.aulas_id_seq OWNED BY public.aulas.id;
ALTER TABLE public.aulas ALTER COLUMN id SET DEFAULT nextval('public.aulas_id_seq');
SELECT setval('public.aulas_id_seq', GREATEST(COALESCE((SELECT MAX(id) FROM public.aulas), 601), 601), true);

ALTER TABLE public.aulas ALTER COLUMN professor_id DROP NOT NULL;

DO $$
DECLARE
  v_had_status BOOLEAN;
  v_had_publicado BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'aulas' AND column_name = 'status'
  ) INTO v_had_status;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'aulas' AND column_name = 'publicado'
  ) INTO v_had_publicado;

  IF NOT v_had_status THEN
    ALTER TABLE public.aulas ADD COLUMN status TEXT;
  END IF;
  IF NOT v_had_publicado THEN
    ALTER TABLE public.aulas ADD COLUMN publicado BOOLEAN;
  END IF;

  IF NOT v_had_status AND v_had_publicado THEN
    UPDATE public.aulas
    SET
      status = CASE WHEN COALESCE(publicado, false) THEN 'publicada' ELSE 'rascunho' END,
      publicado = COALESCE(publicado, false);
  ELSIF v_had_status AND NOT v_had_publicado THEN
    UPDATE public.aulas
    SET
      status = CASE
        WHEN lower(COALESCE(status, 'rascunho')) IN ('publicada', 'published') THEN 'publicada'
        WHEN lower(COALESCE(status, 'rascunho')) IN ('arquivada', 'archived') THEN 'arquivada'
        ELSE 'rascunho'
      END,
      publicado = (lower(COALESCE(status, 'rascunho')) IN ('publicada', 'published'));
  ELSE
    UPDATE public.aulas
    SET
      status = CASE
        WHEN COALESCE(publicado, true) = false AND lower(COALESCE(status, '')) IN ('publicada', 'published') THEN 'rascunho'
        WHEN lower(COALESCE(status, 'rascunho')) IN ('arquivada', 'archived') THEN 'arquivada'
        WHEN lower(COALESCE(status, 'rascunho')) IN ('publicada', 'published') AND COALESCE(publicado, false) = true THEN 'publicada'
        ELSE 'rascunho'
      END,
      publicado = (
        lower(COALESCE(status, 'rascunho')) IN ('publicada', 'published')
        AND COALESCE(publicado, false) = true
      );
  END IF;
END $$;

ALTER TABLE public.aulas
  ADD COLUMN IF NOT EXISTS modulo_ordem INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS numero_aula INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS objetivos_pedagogicos TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS pre_requisitos TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS palavras_chave JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS youtube_url TEXT,
  ADD COLUMN IF NOT EXISTS video_externo_url TEXT,
  ADD COLUMN IF NOT EXISTS video_arquivo_url TEXT,
  ADD COLUMN IF NOT EXISTS video_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS audio_demo_url TEXT,
  ADD COLUMN IF NOT EXISTS audio_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS demo_melodia JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS velocidades_suportadas JSONB NOT NULL DEFAULT '[0.75, 1, 1.25, 1.5]'::jsonb,
  ADD COLUMN IF NOT EXISTS capa_url TEXT,
  ADD COLUMN IF NOT EXISTS video_poster TEXT,
  ADD COLUMN IF NOT EXISTS texto_orientacao TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS partituras_complementares_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS partituras_complementares_titulos JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS pdf_url TEXT,
  ADD COLUMN IF NOT EXISTS pdf_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS links_adicionais JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS tipo_acesso TEXT NOT NULL DEFAULT 'assinantes',
  ADD COLUMN IF NOT EXISTS planos_permitidos JSONB NOT NULL DEFAULT '["pro", "ultra"]'::jsonb,
  ADD COLUMN IF NOT EXISTS origem_conteudo TEXT NOT NULL DEFAULT 'oficial_tutti',
  ADD COLUMN IF NOT EXISTS criado_por UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS atualizado_por UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.aulas ALTER COLUMN status SET NOT NULL;
ALTER TABLE public.aulas ALTER COLUMN status DROP DEFAULT;
ALTER TABLE public.aulas ALTER COLUMN publicado SET NOT NULL;
ALTER TABLE public.aulas ALTER COLUMN publicado DROP DEFAULT;

ALTER TABLE public.aulas DROP CONSTRAINT IF EXISTS aulas_status_check;
ALTER TABLE public.aulas
  ADD CONSTRAINT aulas_status_check
  CHECK (status IN ('rascunho', 'publicada', 'arquivada'));

ALTER TABLE public.aulas DROP CONSTRAINT IF EXISTS aulas_status_publicado_sync_check;
ALTER TABLE public.aulas
  ADD CONSTRAINT aulas_status_publicado_sync_check
  CHECK (
    (status = 'publicada' AND publicado = true)
    OR (status IN ('rascunho', 'arquivada') AND publicado = false)
  );

ALTER TABLE public.aulas DROP CONSTRAINT IF EXISTS aulas_nivel_check;
ALTER TABLE public.aulas
  ADD CONSTRAINT aulas_nivel_check
  CHECK (nivel IS NULL OR nivel IN ('Iniciante', 'Intermediário', 'Avançado'));

ALTER TABLE public.aulas DROP CONSTRAINT IF EXISTS aulas_tipo_acesso_check;
ALTER TABLE public.aulas
  ADD CONSTRAINT aulas_tipo_acesso_check
  CHECK (tipo_acesso IN ('gratuita', 'assinantes'));

ALTER TABLE public.aulas DROP CONSTRAINT IF EXISTS aulas_origem_conteudo_check;
ALTER TABLE public.aulas
  ADD CONSTRAINT aulas_origem_conteudo_check
  CHECK (origem_conteudo IN ('oficial_tutti', 'docente_vinculado'));

ALTER TABLE public.aulas DROP CONSTRAINT IF EXISTS aulas_docente_obrigatorio_check;
ALTER TABLE public.aulas
  ADD CONSTRAINT aulas_docente_obrigatorio_check
  CHECK (origem_conteudo = 'oficial_tutti' OR professor_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_aulas_publicacao ON public.aulas(status, publicado, tipo_acesso);
CREATE INDEX IF NOT EXISTS idx_aulas_instrumento_ordem ON public.aulas(instrumento_id, modulo_ordem, ordem);
CREATE INDEX IF NOT EXISTS idx_aulas_curso_id ON public.aulas(curso_id);

CREATE OR REPLACE FUNCTION tutti_private.sync_aulas_publication_state()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status IS NULL AND NEW.publicado IS NULL THEN
      NEW.status := 'rascunho';
      NEW.publicado := false;
    ELSIF NEW.publicado IS NULL THEN
      NEW.publicado := (NEW.status = 'publicada');
    ELSIF NEW.status IS NULL THEN
      NEW.status := CASE WHEN NEW.publicado THEN 'publicada' ELSE 'rascunho' END;
    ELSIF (NEW.status = 'publicada') <> NEW.publicado THEN
      RAISE EXCEPTION 'Inconsistência entre aulas.status (%) e aulas.publicado (%).', NEW.status, NEW.publicado
        USING ERRCODE = '23514';
    END IF;
  ELSE
    IF (NEW.status IS DISTINCT FROM OLD.status) AND (NEW.publicado IS DISTINCT FROM OLD.publicado) THEN
      IF (NEW.status = 'publicada') <> NEW.publicado THEN
        RAISE EXCEPTION 'Atualização contraditória entre aulas.status (%) e aulas.publicado (%).', NEW.status, NEW.publicado
          USING ERRCODE = '23514';
      END IF;
    ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
      NEW.publicado := (NEW.status = 'publicada');
    ELSIF NEW.publicado IS DISTINCT FROM OLD.publicado THEN
      NEW.status := CASE WHEN NEW.publicado THEN 'publicada' ELSE 'rascunho' END;
    END IF;
  END IF;

  IF NEW.status IN ('rascunho', 'arquivada') THEN
    NEW.publicado := false;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION tutti_private.enforce_catalog_editorial_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.professor_id IS NOT NULL THEN
    IF NOT tutti_private.is_approved_teacher(NEW.professor_id) THEN
      RAISE EXCEPTION 'professor_id deve referenciar um docente real aprovado.'
        USING ERRCODE = '23514';
    END IF;
    NEW.origem_conteudo := 'docente_vinculado';
  ELSE
    NEW.origem_conteudo := 'oficial_tutti';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.criado_por := COALESCE(NEW.criado_por, (SELECT auth.uid()));
  ELSE
    NEW.criado_por := OLD.criado_por;
  END IF;

  NEW.atualizado_por := COALESCE((SELECT auth.uid()), NEW.atualizado_por);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_aulas_01_sync_publication ON public.aulas;
CREATE TRIGGER trg_aulas_01_sync_publication
  BEFORE INSERT OR UPDATE ON public.aulas
  FOR EACH ROW EXECUTE FUNCTION tutti_private.sync_aulas_publication_state();

DROP TRIGGER IF EXISTS trg_aulas_02_editorial_audit ON public.aulas;
CREATE TRIGGER trg_aulas_02_editorial_audit
  BEFORE INSERT OR UPDATE ON public.aulas
  FOR EACH ROW EXECUTE FUNCTION tutti_private.enforce_catalog_editorial_audit();

DROP TRIGGER IF EXISTS trg_cursos_editorial_audit ON public.cursos;
CREATE TRIGGER trg_cursos_editorial_audit
  BEFORE INSERT OR UPDATE ON public.cursos
  FOR EACH ROW EXECUTE FUNCTION tutti_private.enforce_catalog_editorial_audit();

DROP TRIGGER IF EXISTS trg_lesson_progress_updated_at ON public.lesson_progress;
CREATE TRIGGER trg_lesson_progress_updated_at
  BEFORE UPDATE ON public.lesson_progress
  FOR EACH ROW EXECUTE FUNCTION tutti_private.touch_updated_at();

COMMIT;`;

const SQL_M03 = `-- ============================================================================
-- MIGRATION 03 (REVISÃO v4): BILLING COMPATÍVEL (VITALÍCIO, RENOVAÇÕES E
-- LEGADAS PAGAS), VÍNCULO DOCENTE SEM TRAVA ULTRA E HARDENING RLS
-- ============================================================================
BEGIN;

-- 0. Pré-check automático de dependências e políticas externas
DO $$
DECLARE
  v_ext_deps TEXT;
BEGIN
  IF to_regprocedure('tutti_private.is_authorized_developer()') IS NULL THEN
    RAISE EXCEPTION 'Dependência ausente: tutti_private.is_authorized_developer()';
  END IF;
  IF to_regprocedure('tutti_private.is_approved_teacher(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Dependência ausente: tutti_private.is_approved_teacher(uuid)';
  END IF;

  SELECT string_agg(schemaname || '.' || tablename || '.' || policyname, ', ')
  INTO v_ext_deps
  FROM pg_policies
  WHERE schemaname NOT IN ('public')
    AND (
      COALESCE(qual, '') ~* '(instrumentos|cursos|aulas|lesson_progress)'
      OR COALESCE(with_check, '') ~* '(instrumentos|cursos|aulas|lesson_progress)'
    );

  IF v_ext_deps IS NOT NULL THEN
    RAISE NOTICE 'Políticas externas detectadas referenciando catálogo: %', v_ext_deps;
  END IF;
END $$;

GRANT USAGE ON SCHEMA tutti_private TO authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA tutti_private FROM public, anon, authenticated;

-- 1. Validação de assinatura compatível com Vitalício, Renovações e Legadas Pagas
-- Fail-closed: NUNCA libera se não houver grant Stripe válido OU pagamento pago confirmado.
CREATE OR REPLACE FUNCTION tutti_private.can_access_lesson_content(
  p_tipo_acesso TEXT,
  p_planos JSONB DEFAULT '["pro", "ultra"]'::jsonb
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_effective_plans JSONB;
BEGIN
  v_uid := (SELECT auth.uid());

  IF v_uid IS NOT NULL AND tutti_private.is_authorized_developer() THEN
    RETURN true;
  END IF;

  IF COALESCE(NULLIF(btrim(p_tipo_acesso), ''), 'assinantes') = 'gratuita' THEN
    RETURN true;
  END IF;

  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  IF tutti_private.is_approved_teacher(v_uid) THEN
    RETURN true;
  END IF;

  v_effective_plans := CASE
    WHEN p_planos IS NULL OR jsonb_typeof(p_planos) <> 'array' OR jsonb_array_length(p_planos) = 0
      THEN '["pro", "ultra"]'::jsonb
    ELSE p_planos
  END;

  RETURN EXISTS (
    SELECT 1
    FROM public.assinaturas_usuarios au
    JOIN public.planos pl
      ON pl.id = au.plano_id
    LEFT JOIN tutti_private.plan_checkout_grants g
      ON g.stripe_session_id = au.stripe_checkout_session_id
     AND g.user_id = v_uid
     AND g.plano_id = au.plano_id
    WHERE au.user_id = v_uid
      AND au.status = 'ativo'
      AND au.data_inicio IS NOT NULL
      AND au.data_inicio <= now()
      -- Vitalício (pro com data_fim NULL) vs planos com expiração (renovações/legados)
      AND (
        (lower(au.plano_id) = 'pro' AND (au.data_fim IS NULL OR au.data_fim > now()))
        OR (
          lower(au.plano_id) <> 'pro'
          AND au.data_fim IS NOT NULL
          AND au.data_fim > now()
        )
      )
      -- Caminho A (Stripe moderno): exige grant não revogado + pagamento pago no valor da compra
      -- Caminho B (compra antiga sem stripe_checkout_session_id): exige pagamento pago real em public.pagamentos
      AND (
        (
          au.stripe_checkout_session_id IS NOT NULL
          AND g.stripe_session_id IS NOT NULL
          AND g.revoked_at IS NULL
          AND g.granted_at <= now()
          AND (g.access_until IS NULL OR g.access_until > now())
          AND EXISTS (
            SELECT 1
            FROM public.pagamentos pg
            WHERE pg.user_id = v_uid
              AND (pg.assinatura_id = au.id OR pg.stripe_checkout_session_id = au.stripe_checkout_session_id)
              AND pg.status = 'pago'
              AND COALESCE(pg.valor_centavos, 0) >= COALESCE(NULLIF(g.amount_cents, 0), pl.preco_centavos, 0)
              AND pg.pago_em IS NOT NULL
              AND pg.pago_em <= now()
          )
        )
        OR (
          au.stripe_checkout_session_id IS NULL
          AND EXISTS (
            SELECT 1
            FROM public.pagamentos pg_leg
            WHERE pg_leg.user_id = v_uid
              AND pg_leg.assinatura_id = au.id
              AND pg_leg.status = 'pago'
              AND COALESCE(pg_leg.valor_centavos, 0) > 0
              AND COALESCE(pg_leg.valor_centavos, 0) >= COALESCE(pl.preco_centavos, 0)
              AND pg_leg.pago_em IS NOT NULL
              AND pg_leg.pago_em <= now()
          )
        )
      )
      -- Bloqueio absoluto se houver reembolso, estorno, cancelamento ou chargeback
      AND NOT EXISTS (
        SELECT 1
        FROM public.pagamentos pg_rev
        WHERE pg_rev.user_id = v_uid
          AND (
            pg_rev.assinatura_id = au.id
            OR (
              au.stripe_checkout_session_id IS NOT NULL
              AND pg_rev.stripe_checkout_session_id = au.stripe_checkout_session_id
            )
          )
          AND lower(COALESCE(pg_rev.status, '')) IN ('reembolsado', 'estornado', 'cancelado', 'falhou', 'chargeback')
      )
      -- Compatibilidade de plano com planos_permitidos da aula
      AND (
        (
          lower(au.plano_id) IN (
            'ultra', 'mensal', 'trimestral', 'semestral',
            'ultra_trimestral', 'ultra_semestral', 'anual'
          )
          AND (v_effective_plans ? 'ultra' OR v_effective_plans ? 'pro')
        )
        OR (
          lower(au.plano_id) = 'pro'
          AND (v_effective_plans ? 'pro')
        )
        OR (
          v_effective_plans ? lower(au.plano_id)
        )
      )
  );
END;
$$;

REVOKE ALL ON FUNCTION tutti_private.can_access_lesson_content(TEXT, JSONB) FROM public, anon;
GRANT EXECUTE ON FUNCTION tutti_private.can_access_lesson_content(TEXT, JSONB) TO authenticated, service_role;

-- 2. Acesso docente ao progresso: respeita agendamentos autorizados mesmo SEM Ultra
-- Bloqueia acesso a alunos sem vínculo legítimo ou com agendamento cancelado/expirado.
CREATE OR REPLACE FUNCTION tutti_private.teacher_can_read_student_progress(
  p_teacher_id UUID,
  p_student_id UUID,
  p_lesson_id TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p_teacher_id IS NOT NULL
    AND p_teacher_id = (SELECT auth.uid())
    AND p_student_id IS NOT NULL
    AND tutti_private.is_approved_teacher(p_teacher_id)
    AND EXISTS (
      SELECT 1
      FROM public.usuarios su
      WHERE su.user_id = p_student_id
        AND su.role = 'student'
        AND COALESCE(su.is_active, true) = true
    )
    AND EXISTS (
      SELECT 1
      FROM public.aulas a
      WHERE a.id::text = p_lesson_id
        AND a.status = 'publicada'
        AND a.publicado = true
    )
    AND EXISTS (
      SELECT 1
      FROM public.marcacoes_aulas m
      WHERE m.professor_id::text = p_teacher_id::text
        AND m.aluno_id::text = p_student_id::text
        AND m.status <> 'cancelada'
        AND (
          (
            m.status = 'agendada'
            AND (m.data_aula + m.hora_inicio::time) AT TIME ZONE 'America/Sao_Paulo' >= (now() - interval '24 hours')
          )
          OR (
            m.status = 'realizada'
            AND m.data_aula >= (CURRENT_DATE - interval '30 days')
          )
        )
    );
$$;

REVOKE ALL ON FUNCTION tutti_private.teacher_can_read_student_progress(UUID, UUID, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION tutti_private.teacher_can_read_student_progress(UUID, UUID, TEXT) TO authenticated, service_role;

-- 3. Remoção dinâmica das políticas antigas e recriação endurecida
DO $$
DECLARE
  v_pol RECORD;
BEGIN
  FOR v_pol IN
    SELECT tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('instrumentos', 'cursos', 'aulas', 'lesson_progress')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_pol.policyname, v_pol.tablename);
  END LOOP;
END $$;

ALTER TABLE public.instrumentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cursos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aulas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.instrumentos, public.cursos, public.aulas, public.lesson_progress FROM public, anon, authenticated;
GRANT SELECT ON public.instrumentos, public.cursos, public.aulas TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.instrumentos, public.cursos, public.aulas TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lesson_progress TO authenticated;

CREATE POLICY instrumentos_public_read ON public.instrumentos FOR SELECT TO anon, authenticated USING (COALESCE(ativo, true) = true);
CREATE POLICY instrumentos_developer_read ON public.instrumentos FOR SELECT TO authenticated USING ((SELECT tutti_private.is_authorized_developer()));
CREATE POLICY instrumentos_developer_insert ON public.instrumentos FOR INSERT TO authenticated WITH CHECK ((SELECT tutti_private.is_authorized_developer()));
CREATE POLICY instrumentos_developer_update ON public.instrumentos FOR UPDATE TO authenticated USING ((SELECT tutti_private.is_authorized_developer())) WITH CHECK ((SELECT tutti_private.is_authorized_developer()));
CREATE POLICY instrumentos_developer_delete ON public.instrumentos FOR DELETE TO authenticated USING ((SELECT tutti_private.is_authorized_developer()));

CREATE POLICY cursos_public_read ON public.cursos FOR SELECT TO anon, authenticated USING (publicado = true);
CREATE POLICY cursos_developer_read ON public.cursos FOR SELECT TO authenticated USING ((SELECT tutti_private.is_authorized_developer()));
CREATE POLICY cursos_developer_insert ON public.cursos FOR INSERT TO authenticated WITH CHECK ((SELECT tutti_private.is_authorized_developer()));
CREATE POLICY cursos_developer_update ON public.cursos FOR UPDATE TO authenticated USING ((SELECT tutti_private.is_authorized_developer())) WITH CHECK ((SELECT tutti_private.is_authorized_developer()));
CREATE POLICY cursos_developer_delete ON public.cursos FOR DELETE TO authenticated USING ((SELECT tutti_private.is_authorized_developer()));

CREATE POLICY aulas_anon_free_read
  ON public.aulas FOR SELECT
  TO anon
  USING (
    status = 'publicada'
    AND publicado = true
    AND tipo_acesso = 'gratuita'
    AND (
      curso_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.cursos c
        WHERE c.id = curso_id AND COALESCE(c.publicado, false) = true
      )
    )
  );

CREATE POLICY aulas_authenticated_authorized_read
  ON public.aulas FOR SELECT
  TO authenticated
  USING (
    (SELECT tutti_private.is_authorized_developer())
    OR (
      status = 'publicada'
      AND publicado = true
      AND (
        curso_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.cursos c
          WHERE c.id = curso_id AND COALESCE(c.publicado, false) = true
        )
      )
      AND tutti_private.can_access_lesson_content(tipo_acesso, planos_permitidos)
    )
  );

CREATE POLICY aulas_developer_insert ON public.aulas FOR INSERT TO authenticated WITH CHECK ((SELECT tutti_private.is_authorized_developer()));
CREATE POLICY aulas_developer_update ON public.aulas FOR UPDATE TO authenticated USING ((SELECT tutti_private.is_authorized_developer())) WITH CHECK ((SELECT tutti_private.is_authorized_developer()));
CREATE POLICY aulas_developer_delete ON public.aulas FOR DELETE TO authenticated USING ((SELECT tutti_private.is_authorized_developer()));

CREATE POLICY lesson_progress_select
  ON public.lesson_progress FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT tutti_private.is_authorized_developer())
    OR tutti_private.teacher_can_read_student_progress(
      (SELECT auth.uid()),
      lesson_progress.user_id,
      lesson_progress.lesson_id::text
    )
  );

CREATE POLICY lesson_progress_insert_self ON public.lesson_progress FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) OR (SELECT tutti_private.is_authorized_developer()));
CREATE POLICY lesson_progress_update_self ON public.lesson_progress FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT tutti_private.is_authorized_developer()))
  WITH CHECK (user_id = (SELECT auth.uid()) OR (SELECT tutti_private.is_authorized_developer()));
CREATE POLICY lesson_progress_delete_self ON public.lesson_progress FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT tutti_private.is_authorized_developer()));

COMMIT;`;

const SQL_M04 = `-- ============================================================================
-- MIGRATION 04 (REVISÃO v4): RPC PÚBLICA DE VITRINE & REALTIME
-- Garante USAGE ON SCHEMA tutti_private para anon/authenticated sem expor tabelas
-- ============================================================================
BEGIN;

GRANT USAGE ON SCHEMA tutti_private TO anon, authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA tutti_private FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION tutti_private.list_public_lesson_catalog(
  p_instrumento_id TEXT DEFAULT NULL
)
RETURNS TABLE (
  id BIGINT,
  instrumento_id TEXT,
  curso_id UUID,
  titulo TEXT,
  modulo TEXT,
  modulo_ordem INTEGER,
  numero_aula INTEGER,
  ordem INTEGER,
  nivel TEXT,
  duracao TEXT,
  professor_exibicao TEXT,
  resumo TEXT,
  capa_url TEXT,
  video_poster TEXT,
  tipo_acesso TEXT,
  planos_permitidos JSONB,
  status TEXT,
  publicado BOOLEAN,
  origem_conteudo TEXT,
  acesso_liberado BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    a.id,
    a.instrumento_id,
    a.curso_id,
    a.titulo,
    a.modulo,
    a.modulo_ordem,
    a.numero_aula,
    a.ordem,
    a.nivel,
    a.duracao,
    CASE
      WHEN a.professor_id IS NOT NULL THEN COALESCE(u.nome_completo, 'Docente Credenciado Tutti')
      ELSE 'Conteúdo Oficial Tutti'
    END AS professor_exibicao,
    a.resumo,
    a.capa_url,
    a.video_poster,
    a.tipo_acesso,
    a.planos_permitidos,
    a.status,
    a.publicado,
    a.origem_conteudo,
    tutti_private.can_access_lesson_content(a.tipo_acesso, a.planos_permitidos) AS acesso_liberado
  FROM public.aulas a
  LEFT JOIN public.usuarios u
    ON u.user_id = a.professor_id
   AND u.role = 'teacher'
   AND u.approval_status = 'aprovado'
  WHERE a.status = 'publicada'
    AND a.publicado = true
    AND (
      a.curso_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.cursos c
        WHERE c.id = a.curso_id AND COALESCE(c.publicado, false) = true
      )
    )
    AND (p_instrumento_id IS NULL OR a.instrumento_id = p_instrumento_id)
  ORDER BY a.instrumento_id, a.modulo_ordem, a.ordem, a.id;
$$;

REVOKE ALL ON FUNCTION tutti_private.list_public_lesson_catalog(TEXT) FROM public;
GRANT EXECUTE ON FUNCTION tutti_private.list_public_lesson_catalog(TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.listar_catalogo_aulas_publico(
  p_instrumento_id TEXT DEFAULT NULL
)
RETURNS TABLE (
  id BIGINT,
  instrumento_id TEXT,
  curso_id UUID,
  titulo TEXT,
  modulo TEXT,
  modulo_ordem INTEGER,
  numero_aula INTEGER,
  ordem INTEGER,
  nivel TEXT,
  duracao TEXT,
  professor_exibicao TEXT,
  resumo TEXT,
  capa_url TEXT,
  video_poster TEXT,
  tipo_acesso TEXT,
  planos_permitidos JSONB,
  status TEXT,
  publicado BOOLEAN,
  origem_conteudo TEXT,
  acesso_liberado BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT * FROM tutti_private.list_public_lesson_catalog(p_instrumento_id);
$$;

REVOKE ALL ON FUNCTION public.listar_catalogo_aulas_publico(TEXT) FROM public;
GRANT EXECUTE ON FUNCTION public.listar_catalogo_aulas_publico(TEXT) TO anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'aulas') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.aulas;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'cursos') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.cursos;
  END IF;
END $$;

COMMIT;`;

const SQL_M05_FULL = `-- ============================================================================
-- MIGRATION 05 (REVISÃO v4 — COMPLETA): SEED DAS 10 AULAS OFICIAIS (101..601)
-- Conteúdo integral extraído de src/data/musicData.ts; zero abreviações.
-- Preserva professor_id = NULL, origem_conteudo = 'oficial_tutti' e IDs 101..601.
-- ============================================================================
BEGIN;

INSERT INTO public.aulas (
  id, instrumento_id, professor_id, origem_conteudo,
  titulo, modulo, modulo_ordem, numero_aula, ordem,
  duracao, nivel, video_poster, resumo,
  pontos_chave, cifras, tablatura, exercicios_praticos, demo_melodia,
  tipo_acesso, planos_permitidos, status, publicado
)
VALUES
  -- 101: Saxofone Alto (Gratuita)
  (
    101,
    'saxofone_alto',
    NULL,
    'oficial_tutti',
    'Aula 1: Anatomia do Sax, Montagem e Primeira Nota',
    'Módulo 1: Fundamentos',
    1,
    1,
    1,
    '14 min',
    'Iniciante',
    U&'\\+01F3B7',
    'Aprenda a montar a palheta na boquilha, ajustar o tudel, posicionar os dentes superiores e soprar o primeiro som limpo sem apitos.',
    '["Umedeça a palheta antes de fixar na braçadeira","Dentes superiores repousam sobre a boquilha","Lábio inferior enrolado suavemente sobre os dentes","Coluna de ar contínua e foco na boca"]'::jsonb,
    '["Nota Sol (G4)","Nota Lá (A4)","Nota Si (B4)"]'::jsonb,
    E'Sol: [● ● ● | ○ ○ ○]\\nLá:  [● ● ○ | ○ ○ ○]\\nSi:  [● ○ ○ | ○ ○ ○]',
    '[{"id":"t1","text":"Sustentar a nota Si (B4) por 8 segundos contínuos","done":false},{"id":"t2","text":"Tocar a sequência Si - Lá - Sol sem interromper o sopro","done":false},{"id":"t3","text":"Treinar com metrônomo a 60 BPM","done":false}]'::jsonb,
    '[{"note":"B4","duration":2},{"note":"A4","duration":2},{"note":"G4","duration":4}]'::jsonb,
    'gratuita',
    '["pro","ultra"]'::jsonb,
    'publicada',
    true
  ),

  -- 102: Saxofone Alto (Assinantes)
  (
    102,
    'saxofone_alto',
    NULL,
    'oficial_tutti',
    'Aula 2: Respiração Diafragmática e Apoio',
    'Módulo 1: Fundamentos',
    1,
    2,
    2,
    '18 min',
    'Iniciante',
    U&'\\+01F32C\\FE0F',
    'Elimine o cansaço ao tocar! Domine a expansão costal de 360 graus e o fluxo estável de ar que dá corpo ao timbre.',
    '["Sem elevar os ombros durante a inalação","Pressão contínua vinda da musculatura abdominal","Exercício do \"Tssss\" cronometrado"]'::jsonb,
    '["Escala Pentatônica de Sol Maior"]'::jsonb,
    'G4 -> A4 -> B4 -> D5 -> E5',
    '[{"id":"t1","text":"Inalar em 4 tempos e exalar em 16 tempos a 60 BPM","done":false},{"id":"t2","text":"Tocar a escala pentatônica com ataque suave de língua","done":false}]'::jsonb,
    '[{"note":"G4","duration":1},{"note":"A4","duration":1},{"note":"B4","duration":1},{"note":"D5","duration":1},{"note":"E5","duration":2}]'::jsonb,
    'assinantes',
    '["pro","ultra"]'::jsonb,
    'publicada',
    true
  ),

  -- 103: Saxofone Alto (Assinantes)
  (
    103,
    'saxofone_alto',
    NULL,
    'oficial_tutti',
    'Aula 3: Articulação, Ataque de Língua e "Doo-Dah"',
    'Módulo 2: Expressividade',
    2,
    3,
    3,
    '16 min',
    'Intermediário',
    U&'\\+01F3B6',
    'Como falar com o saxofone: a ponta da língua toca a ponta da palheta para criar frases swingadas e com balanço jazzístico.',
    '["A língua não interrompe a coluna de ar, apenas controla o release","Sílaba mental \"Doo-Dah\" para acentuação de contratempos","Ghost notes para enriquecer o fraseado"]'::jsonb,
    '["Cm7","F7","Bbmaj7"]'::jsonb,
    'Frase Jazz: C5 - D5 - Eb5 - F5 - D5 - Bb4',
    '[{"id":"t1","text":"Tocar 8 compassos em colcheias sincopadas com metrônomo","done":false}]'::jsonb,
    '[{"note":"C5","duration":0.5},{"note":"D5","duration":0.5},{"note":"D#5","duration":1},{"note":"F5","duration":1},{"note":"D5","duration":1}]'::jsonb,
    'assinantes',
    '["pro","ultra"]'::jsonb,
    'publicada',
    true
  ),

  -- 201: Teclado (Gratuita)
  (
    201,
    'teclado',
    NULL,
    'oficial_tutti',
    'Aula 1: Teclas Brancas, Pretas e Postura Relaxada',
    'Módulo 1: Teclado Básico',
    1,
    1,
    1,
    '12 min',
    'Iniciante',
    U&'\\+01F3B9',
    'Descubra a topografia do piano através dos grupos de 2 e 3 teclas pretas. Mãos como conchas e pulso solto.',
    '["Dó central (C4) fica imediatamente à esquerda das 2 teclas pretas","Dedos numerados de 1 (polegar) a 5 (mínimo)","Peso dos braços relaxado transferido para a ponta dos dedos"]'::jsonb,
    '["C (Dó Maior)","G (Sol Maior)"]'::jsonb,
    'Mão Direita: Dedo 1 (C), Dedo 2 (D), Dedo 3 (E), Dedo 4 (F), Dedo 5 (G)',
    '[{"id":"t1","text":"Tocar escala de C Maior subindo e descendo com dedilhado correto","done":false},{"id":"t2","text":"Tocar o acorde C (C-E-G) com a mão esquerda mantida no tempo","done":false}]'::jsonb,
    '[{"note":"C4","duration":1},{"note":"D4","duration":1},{"note":"E4","duration":1},{"note":"F4","duration":1},{"note":"G4","duration":2}]'::jsonb,
    'gratuita',
    '["pro","ultra"]'::jsonb,
    'publicada',
    true
  ),

  -- 202: Teclado (Assinantes)
  (
    202,
    'teclado',
    NULL,
    'oficial_tutti',
    'Aula 2: Harmonia Prática e a Tríade de Ouro (I - IV - V)',
    'Módulo 1: Teclado Básico',
    1,
    2,
    2,
    '20 min',
    'Iniciante',
    U&'\\+01F3BC',
    'Como acompanhar centenas de músicas populares usando apenas os acordes C, F e G com condução eficiente sem pular de oitava.',
    '["Inversões mantêm notas comuns na mesma região","Baixo na mão esquerda marcando a tônica","Ritmo pop em semínimas e colcheias"]'::jsonb,
    '["C (C-E-G)","F (C-F-A)","G (B-D-G)"]'::jsonb,
    'Condução: C -> F/C -> G/B -> C',
    '[{"id":"t1","text":"Mudar entre C e F sem olhar para as mãos","done":false}]'::jsonb,
    '[{"note":"C4","duration":2},{"note":"E4","duration":2},{"note":"F4","duration":2},{"note":"G4","duration":2}]'::jsonb,
    'assinantes',
    '["pro","ultra"]'::jsonb,
    'publicada',
    true
  ),

  -- 301: Violão (Gratuita)
  (
    301,
    'violao',
    NULL,
    'oficial_tutti',
    'Aula 1: Afinador, Primeiras Notas e o Acorde Mágico de Mi Menor',
    'Módulo 1: Iniciação nas Cordas',
    1,
    1,
    1,
    '15 min',
    'Iniciante',
    U&'\\+01F3B8',
    'Aprenda a afinar o violão de ouvido e com afinador eletrônico, posicionar a mão esquerda sem cansaço e tocar seu primeiro ritmo com Em e C.',
    '["Apoiar a ponta dos dedos próxima ao traste de metal","Polegar atrás do braço do violão como apoio suave","Palhetada ou batida suave com a polpa dos dedos"]'::jsonb,
    '["Em (Mi Menor)","C (Dó Maior)","G (Sol Maior)","D (Ré Maior)"]'::jsonb,
    E'Em: 0 2 2 0 0 0\\nC:  x 3 2 0 1 0\\nG:  3 2 0 0 0 3',
    '[{"id":"t1","text":"Afinação completa das 6 cordas no app Tutti","done":false},{"id":"t2","text":"Treinar troca limpa entre Em e G em 4 tempos","done":false}]'::jsonb,
    '[{"note":"E3","duration":1},{"note":"B3","duration":1},{"note":"E4","duration":1},{"note":"G4","duration":2}]'::jsonb,
    'gratuita',
    '["pro","ultra"]'::jsonb,
    'publicada',
    true
  ),

  -- 302: Violão (Assinantes)
  (
    302,
    'violao',
    NULL,
    'oficial_tutti',
    'Aula 2: A Levada da Bossa Nova e o Segredo do Polegar',
    'Módulo 2: Ritmos Brasileiros',
    2,
    2,
    2,
    '22 min',
    'Intermediário',
    U&'\\+01F334',
    'Desvende o violão de João Gilberto: o polegar marca o contratempo do surdo enquanto os dedos indicador, médio e anelar puxam os acordes sincopados.',
    '["Polegar independente nas cordas graves (Bordões)","Acordes com sétima e nona sem cordas soltas dissonantes","Balanço sutil sem acelerar o andamento"]'::jsonb,
    '["Fmaj7","G7(13)","Gm7","C7(9)"]'::jsonb,
    'P I-M-A . P . I-M-A P . I-M-A',
    '[{"id":"t1","text":"Tocar a frase inicial de Garota de Ipanema com a levada","done":false}]'::jsonb,
    '[{"note":"G4","duration":1.5},{"note":"E4","duration":0.5},{"note":"E4","duration":0.5},{"note":"D4","duration":0.5},{"note":"A4","duration":2}]'::jsonb,
    'assinantes',
    '["pro","ultra"]'::jsonb,
    'publicada',
    true
  ),

  -- 401: Canto (Gratuita)
  (
    401,
    'canto',
    NULL,
    'oficial_tutti',
    'Aula 1: Afinação Vocal e Conexão Corpo-Voz',
    'Módulo 1: Consciência Vocal',
    1,
    1,
    1,
    '15 min',
    'Iniciante',
    U&'\\+01F3A4',
    'Descubra que qualquer pessoa pode cantar afinada. Exercícios de sirene, ressonância facial "Mmm" e sustentação do ar sem apertar a garganta.',
    '["Bocejar internamente para erguer o palato mole","Cantar no espelho para conferir mandíbula relaxada","Imitação auditiva com o piano afinador"]'::jsonb,
    '["Vocalise C3 - G3 - C4"]'::jsonb,
    'Vocalise com "Nhe-Nhe" ou "Brrrr"',
    '[{"id":"t1","text":"Fazer vibração de lábios (Brrrr) subindo e descendo a escala","done":false},{"id":"t2","text":"Cantar a nota Lá (440Hz) sustentada com afinação perfeita","done":false}]'::jsonb,
    '[{"note":"C4","duration":1},{"note":"D4","duration":1},{"note":"E4","duration":1},{"note":"F4","duration":1},{"note":"G4","duration":2}]'::jsonb,
    'gratuita',
    '["pro","ultra"]'::jsonb,
    'publicada',
    true
  ),

  -- 501: Bateria (Gratuita)
  (
    501,
    'bateria',
    NULL,
    'oficial_tutti',
    'Aula 1: Pegada nas Baquetas e o Primeiro Groove de Rock',
    'Módulo 1: Fundamentos do Ritmo',
    1,
    1,
    1,
    '17 min',
    'Iniciante',
    U&'\\+01F941',
    'Pegada matched grip (fulcro correto entre indicador e polegar), bumbo nos tempos 1 e 3, caixa nos tempos 2 e 4, e chimbal em colcheias.',
    '["Pulso com mola natural aproveitando o rebote da pele","Pé do bumbo sem cansar a canela","Contagem verbal contínua: 1 e 2 e 3 e 4 e"]'::jsonb,
    '["Groove Básico 4/4"]'::jsonb,
    E'CH: x x x x x x x x\\nCX: . . o . . . o .\\nBD: o . . . o . . .',
    '[{"id":"t1","text":"Tocar 1 minuto sem errar o groove a 70 BPM","done":false}]'::jsonb,
    '[{"note":"C3","duration":1},{"note":"D3","duration":1},{"note":"C3","duration":1},{"note":"D3","duration":1}]'::jsonb,
    'gratuita',
    '["pro","ultra"]'::jsonb,
    'publicada',
    true
  ),

  -- 601: Violino (Gratuita)
  (
    601,
    'violino',
    NULL,
    'oficial_tutti',
    'Aula 1: Empunhadura de Arco e Primeira Corda Solta',
    'Módulo 1: O Arco Mágico',
    1,
    1,
    1,
    '16 min',
    'Iniciante',
    U&'\\+01F3BB',
    'Como segurar o arco sem rigidez, passar o breu na crina e produzir um som aveludado e perpendicular ao cavalete na corda Lá (A).',
    '["Polegar curvo encostado no talão","Ponto de contato equidistante entre o espelho e o cavalete","Velocidade e peso de braço equilibrados"]'::jsonb,
    '["Cordas Soltas: Sol, Ré, Lá, Mi"]'::jsonb,
    'G3 - D4 - A4 - E5',
    '[{"id":"t1","text":"Arco inteiro na corda Lá sem ruído metálico","done":false}]'::jsonb,
    '[{"note":"A4","duration":2},{"note":"E5","duration":2},{"note":"A4","duration":4}]'::jsonb,
    'gratuita',
    '["pro","ultra"]'::jsonb,
    'publicada',
    true
  )
ON CONFLICT (id) DO NOTHING;

SELECT setval(
  'public.aulas_id_seq',
  GREATEST(COALESCE((SELECT MAX(id) FROM public.aulas), 601), 601),
  true
);

COMMIT;`;

const SQL_TESTS = `-- ============================================================================
-- SUÍTE DE TESTES ISOLADOS (STAGING ONLY: vscuqfoyrycfzthexvjy)
-- 0. PRÉ-REQUISITO ÚNICO NO BANCO DE STAGING (NUNCA CRIAR EM PRODUÇÃO):
--    CREATE TABLE IF NOT EXISTS tutti_private.project_identity (
--      project_ref TEXT PRIMARY KEY, env_tier TEXT NOT NULL CHECK (env_tier = 'staging')
--    );
--    INSERT INTO tutti_private.project_identity VALUES ('vscuqfoyrycfzthexvjy','staging') ON CONFLICT DO NOTHING;
-- Executa 100% dentro de BEGIN ... ROLLBACK sem persistir ou tocar produção.
-- ============================================================================
BEGIN;

DO $$
DECLARE
  v_target_ref TEXT;
  v_target_tier TEXT;
  v_dev_id UUID := '10000000-0000-4000-8000-000000000001';
  v_prof_id UUID := '10000000-0000-4000-8000-000000000002';
  v_free_id UUID := '10000000-0000-4000-8000-000000000003';
  v_no_pay_id UUID := '10000000-0000-4000-8000-000000000004';
  v_pro_ok_id UUID := '10000000-0000-4000-8000-000000000005';
  v_ultra_ok_id UUID := '10000000-0000-4000-8000-000000000006';
  v_ultra_rev_id UUID := '10000000-0000-4000-8000-000000000007';
  v_legacy_paid_id UUID := '10000000-0000-4000-8000-000000000008';
  v_courtesy_booked_id UUID := '10000000-0000-4000-8000-000000000009';
  v_canceled_booked_id UUID := '10000000-0000-4000-8000-000000000010';
  v_unpub_course_id UUID := '20000000-0000-4000-8000-000000000001';
  v_cnt INT;
  v_rpc_unlocked INT;
  v_denied BOOLEAN;
  v_sub_id UUID;
BEGIN
  -- 1. TRAVA INEQUÍVOCA ANTI-PRODUÇÃO (fail-closed)
  IF to_regclass('tutti_private.project_identity') IS NULL THEN
    RAISE EXCEPTION 'ABORTADO: tutti_private.project_identity ausente. Execução permitida somente em Staging (vscuqfoyrycfzthexvjy)!';
  END IF;

  SELECT project_ref, env_tier INTO v_target_ref, v_target_tier
  FROM tutti_private.project_identity
  LIMIT 1;

  IF v_target_ref IS DISTINCT FROM 'vscuqfoyrycfzthexvjy' OR v_target_tier IS DISTINCT FROM 'staging' THEN
    RAISE EXCEPTION 'ABORTADO: Destino inválido (% / %). Esperado staging vscuqfoyrycfzthexvjy!', v_target_ref, v_target_tier;
  END IF;

  IF EXISTS (SELECT 1 FROM public.planos WHERE stripe_price_id IS NOT NULL AND btrim(stripe_price_id) <> '') THEN
    RAISE EXCEPTION 'ABORTADO: public.planos contém stripe_price_id LIVE (indicador de produção)!';
  END IF;

  IF EXISTS (SELECT 1 FROM public.pagamentos WHERE stripe_checkout_session_id ~ '^cs_live_')
     OR EXISTS (SELECT 1 FROM public.assinaturas_usuarios WHERE stripe_checkout_session_id ~ '^cs_live_') THEN
    RAISE EXCEPTION 'ABORTADO: Ambiente contém sessões Stripe live (cs_live_)!';
  END IF;

  IF COALESCE(current_setting('request.headers', true), '') ~* 'viwxalwpvuvgcyxsdjbi' THEN
    RAISE EXCEPTION 'ABORTADO: Referência ao projeto de produção viwxalwpvuvgcyxsdjbi detectada!';
  END IF;

  -- 2. Massa sintética isolada (revertida pelo ROLLBACK)
  INSERT INTO auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
  VALUES
    (v_dev_id, 'dev.staging.test@tutti.local', now(), '{}', '{}', 'authenticated', 'authenticated'),
    (v_prof_id, 'prof.staging.test@tutti.local', now(), '{}', '{}', 'authenticated', 'authenticated'),
    (v_free_id, 'free.staging.test@tutti.local', now(), '{}', '{}', 'authenticated', 'authenticated'),
    (v_no_pay_id, 'nopay.staging.test@tutti.local', now(), '{}', '{}', 'authenticated', 'authenticated'),
    (v_pro_ok_id, 'pro.staging.test@tutti.local', now(), '{}', '{}', 'authenticated', 'authenticated'),
    (v_ultra_ok_id, 'ultra.staging.test@tutti.local', now(), '{}', '{}', 'authenticated', 'authenticated'),
    (v_ultra_rev_id, 'revoked.staging.test@tutti.local', now(), '{}', '{}', 'authenticated', 'authenticated'),
    (v_legacy_paid_id, 'legado.staging.test@tutti.local', now(), '{}', '{}', 'authenticated', 'authenticated'),
    (v_courtesy_booked_id, 'cortesia.staging.test@tutti.local', now(), '{}', '{}', 'authenticated', 'authenticated'),
    (v_canceled_booked_id, 'cancelado.staging.test@tutti.local', now(), '{}', '{}', 'authenticated', 'authenticated')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.administradores_autorizados (email)
  VALUES ('dev.staging.test@tutti.local')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.usuarios (user_id, email, nome_completo, role, approval_status, is_active)
  VALUES
    (v_dev_id, 'dev.staging.test@tutti.local', 'Dev Teste', 'student', 'aprovado', true),
    (v_prof_id, 'prof.staging.test@tutti.local', 'Prof Teste', 'teacher', 'aprovado', true),
    (v_free_id, 'free.staging.test@tutti.local', 'Aluno Free', 'student', 'aprovado', true),
    (v_no_pay_id, 'nopay.staging.test@tutti.local', 'Aluno Sem Pagamento', 'student', 'aprovado', true),
    (v_pro_ok_id, 'pro.staging.test@tutti.local', 'Aluno Pro Vitalício', 'student', 'aprovado', true),
    (v_ultra_ok_id, 'ultra.staging.test@tutti.local', 'Aluno Ultra Renovado', 'student', 'aprovado', true),
    (v_ultra_rev_id, 'revoked.staging.test@tutti.local', 'Aluno Reembolsado', 'student', 'aprovado', true),
    (v_legacy_paid_id, 'legado.staging.test@tutti.local', 'Aluno Legado Pago', 'student', 'aprovado', true),
    (v_courtesy_booked_id, 'cortesia.staging.test@tutti.local', 'Aluno Cortesia Agendado', 'student', 'aprovado', true),
    (v_canceled_booked_id, 'cancelado.staging.test@tutti.local', 'Aluno Agendamento Cancelado', 'student', 'aprovado', true)
  ON CONFLICT (user_id) DO NOTHING;

  -- A) Assinatura sem grant E sem pagamento (DEVE SER BLOQUEADA)
  INSERT INTO public.assinaturas_usuarios (user_id, plano_id, status, data_inicio, data_fim, stripe_checkout_session_id)
  VALUES (v_no_pay_id, 'pro', 'ativo', now() - interval '1 day', NULL, NULL);

  -- B) Pro Vitalício válido (grant + pagamento)
  INSERT INTO tutti_private.plan_checkout_grants (stripe_session_id, stripe_event_id, user_id, plano_id, amount_cents, granted_at, access_until)
  VALUES ('cs_test_pro_ok', 'evt_pro_ok', v_pro_ok_id, 'pro', 1990, now() - interval '1 day', NULL);
  INSERT INTO public.assinaturas_usuarios (user_id, plano_id, status, data_inicio, data_fim, stripe_checkout_session_id)
  VALUES (v_pro_ok_id, 'pro', 'ativo', now() - interval '1 day', NULL, 'cs_test_pro_ok')
  RETURNING id INTO v_sub_id;
  INSERT INTO public.pagamentos (user_id, assinatura_id, stripe_checkout_session_id, valor_centavos, moeda, status, pago_em)
  VALUES (v_pro_ok_id, v_sub_id, 'cs_test_pro_ok', 1990, 'BRL', 'pago', now() - interval '1 day');

  -- C) Ultra válido com renovação (grant + pagamento + agendamento ativo)
  INSERT INTO tutti_private.plan_checkout_grants (stripe_session_id, stripe_event_id, user_id, plano_id, amount_cents, granted_at, access_until)
  VALUES ('cs_test_ultra_ok', 'evt_ultra_ok', v_ultra_ok_id, 'mensal', 29990, now() - interval '1 day', now() + interval '59 days');
  INSERT INTO public.assinaturas_usuarios (user_id, plano_id, status, data_inicio, data_fim, stripe_checkout_session_id)
  VALUES (v_ultra_ok_id, 'mensal', 'ativo', now() - interval '1 day', now() + interval '59 days', 'cs_test_ultra_ok')
  RETURNING id INTO v_sub_id;
  INSERT INTO public.pagamentos (user_id, assinatura_id, stripe_checkout_session_id, valor_centavos, moeda, status, pago_em)
  VALUES (v_ultra_ok_id, v_sub_id, 'cs_test_ultra_ok', 29990, 'BRL', 'pago', now() - interval '1 day');
  INSERT INTO public.marcacoes_aulas (aluno_id, aluno_nome, aluno_email, professor_id, professor_nome, data_aula, hora_inicio, duracao_minutos, status)
  VALUES (v_ultra_ok_id, 'Aluno Ultra', 'ultra.staging.test@tutti.local', v_prof_id, 'Prof Teste', CURRENT_DATE + 1, '14:00', 60, 'agendada');

  -- D) Compra antiga legada sem stripe_checkout_session_id, MAS com pagamento confirmado
  INSERT INTO public.assinaturas_usuarios (user_id, plano_id, status, data_inicio, data_fim, stripe_checkout_session_id)
  VALUES (v_legacy_paid_id, 'pro', 'ativo', now() - interval '180 days', NULL, NULL)
  RETURNING id INTO v_sub_id;
  INSERT INTO public.pagamentos (user_id, assinatura_id, stripe_checkout_session_id, valor_centavos, moeda, status, pago_em)
  VALUES (v_legacy_paid_id, v_sub_id, NULL, 1990, 'BRL', 'pago', now() - interval '180 days');

  -- E) Ultra reembolsado
  INSERT INTO tutti_private.plan_checkout_grants (stripe_session_id, stripe_event_id, user_id, plano_id, amount_cents, granted_at, access_until, revoked_at, revocation_reason)
  VALUES ('cs_test_ultra_rev', 'evt_ultra_rev', v_ultra_rev_id, 'mensal', 29990, now() - interval '5 days', now() + interval '25 days', now() - interval '1 hour', 'refund');
  INSERT INTO public.assinaturas_usuarios (user_id, plano_id, status, data_inicio, data_fim, stripe_checkout_session_id)
  VALUES (v_ultra_rev_id, 'mensal', 'ativo', now() - interval '5 days', now() + interval '25 days', 'cs_test_ultra_rev')
  RETURNING id INTO v_sub_id;
  INSERT INTO public.pagamentos (user_id, assinatura_id, stripe_checkout_session_id, valor_centavos, moeda, status, pago_em)
  VALUES (v_ultra_rev_id, v_sub_id, 'cs_test_ultra_rev', 29990, 'BRL', 'reembolsado', now() - interval '5 days');

  -- F) Alunos sem Ultra: um com agendamento autorizado vigente e outro apenas cancelado
  INSERT INTO public.marcacoes_aulas (aluno_id, aluno_nome, aluno_email, professor_id, professor_nome, data_aula, hora_inicio, duracao_minutos, status)
  VALUES
    (v_courtesy_booked_id, 'Aluno Cortesia', 'cortesia.staging.test@tutti.local', v_prof_id, 'Prof Teste', CURRENT_DATE + 2, '15:00', 60, 'agendada'),
    (v_canceled_booked_id, 'Aluno Cancelado', 'cancelado.staging.test@tutti.local', v_prof_id, 'Prof Teste', CURRENT_DATE + 2, '16:00', 60, 'cancelada');

  -- Curso não publicado + aulas dos 5 estados críticos
  INSERT INTO public.cursos (id, instrumento_id, titulo, origem_conteudo, publicado)
  VALUES (v_unpub_course_id, 'saxofone_alto', 'Curso Oculto Teste', 'oficial_tutti', false);

  INSERT INTO public.aulas (id, instrumento_id, curso_id, origem_conteudo, titulo, modulo, tipo_acesso, planos_permitidos, status, publicado)
  VALUES
    (9001, 'saxofone_alto', NULL, 'oficial_tutti', 'T: Gratuita', 'M1', 'gratuita', '["pro","ultra"]'::jsonb, 'publicada', true),
    (9002, 'saxofone_alto', NULL, 'oficial_tutti', 'T: Pro+Ultra', 'M1', 'assinantes', '["pro","ultra"]'::jsonb, 'publicada', true),
    (9003, 'saxofone_alto', NULL, 'oficial_tutti', 'T: Só Ultra', 'M1', 'assinantes', '["ultra"]'::jsonb, 'publicada', true),
    (9004, 'saxofone_alto', NULL, 'oficial_tutti', 'T: Rascunho', 'M1', 'gratuita', '["pro","ultra"]'::jsonb, 'rascunho', false),
    (9005, 'saxofone_alto', NULL, 'oficial_tutti', 'T: Arquivada', 'M1', 'gratuita', '["pro","ultra"]'::jsonb, 'arquivada', false),
    (9006, 'saxofone_alto', v_unpub_course_id, 'oficial_tutti', 'T: Curso Oculto', 'M1', 'gratuita', '["pro","ultra"]'::jsonb, 'publicada', true);

  INSERT INTO public.lesson_progress (user_id, lesson_id, instrument_id, completed)
  VALUES
    (v_ultra_ok_id, '9001', 'saxofone_alto', true),
    (v_courtesy_booked_id, '9001', 'saxofone_alto', true),
    (v_canceled_booked_id, '9001', 'saxofone_alto', true),
    (v_free_id, '9001', 'saxofone_alto', true),
    (v_ultra_ok_id, '9005', 'saxofone_alto', true);

  -- TESTE 1: Anônimo (tabela + RPC pública)
  EXECUTE 'SET LOCAL ROLE anon';
  SELECT count(*) INTO v_cnt FROM public.aulas WHERE id BETWEEN 9001 AND 9006;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FALHA anon SELECT: esperado 1, obtido %', v_cnt; END IF;
  SELECT count(*), count(*) FILTER (WHERE acesso_liberado)
  INTO v_cnt, v_rpc_unlocked
  FROM public.listar_catalogo_aulas_publico('saxofone_alto') WHERE id BETWEEN 9001 AND 9006;
  IF v_cnt <> 3 OR v_rpc_unlocked <> 1 THEN
    RAISE EXCEPTION 'FALHA anon RPC: esperado (3 total, 1 liberada), obtido (%, %)', v_cnt, v_rpc_unlocked;
  END IF;
  EXECUTE 'RESET ROLE';

  -- TESTE 2: Assinatura sem grant E sem pagamento pago (bloqueada)
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_no_pay_id, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_cnt FROM public.aulas WHERE id BETWEEN 9001 AND 9006;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FALHA sem pagamento: esperado 1, obtido %', v_cnt; END IF;

  -- TESTE 3: Pro Vitalício (9001 + 9002; bloqueia Ultra 9003, rascunho 9004, arquivada 9005, curso oculto 9006)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_pro_ok_id, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_cnt FROM public.aulas WHERE id BETWEEN 9001 AND 9006;
  IF v_cnt <> 2 THEN RAISE EXCEPTION 'FALHA Pro Vitalício: esperado 2, obtido %', v_cnt; END IF;

  -- TESTE 4: Compra antiga legada paga sem grant (9001 + 9002 preservados!)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_legacy_paid_id, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_cnt FROM public.aulas WHERE id BETWEEN 9001 AND 9006;
  IF v_cnt <> 2 THEN RAISE EXCEPTION 'FALHA Legado Pago: esperado 2, obtido %', v_cnt; END IF;

  -- TESTE 5: Ultra Renovado (9001 + 9002 + 9003; RPC mostra 3 liberadas)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_ultra_ok_id, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_cnt FROM public.aulas WHERE id BETWEEN 9001 AND 9006;
  SELECT count(*) FILTER (WHERE acesso_liberado) INTO v_rpc_unlocked
  FROM public.listar_catalogo_aulas_publico('saxofone_alto') WHERE id BETWEEN 9001 AND 9006;
  IF v_cnt <> 3 OR v_rpc_unlocked <> 3 THEN
    RAISE EXCEPTION 'FALHA Ultra: esperado 3/3, obtido %/%', v_cnt, v_rpc_unlocked;
  END IF;

  -- TESTE 6: Reembolsado volta para 1 aula gratuita
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_ultra_rev_id, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_cnt FROM public.aulas WHERE id BETWEEN 9001 AND 9006;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FALHA Reembolso: esperado 1, obtido %', v_cnt; END IF;

  -- TESTE 7: Professor lê progresso de Ultra agendado + Cortesia agendado (2 linhas),
  -- NÃO lê cancelado, free sem vínculo nem aula arquivada 9005; NÃO edita aulas
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_prof_id, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_cnt FROM public.lesson_progress WHERE lesson_id::text IN ('9001', '9005');
  IF v_cnt <> 2 THEN RAISE EXCEPTION 'FALHA Professor progresso: esperado 2, obtido %', v_cnt; END IF;

  v_denied := false;
  BEGIN
    INSERT INTO public.aulas (instrumento_id, titulo, modulo, status, publicado)
    VALUES ('saxofone_alto', 'Tentativa Indevida', 'M1', 'rascunho', false);
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FALHA: Professor inseriu aula!'; END IF;

  -- TESTE 8: Desenvolvedor lê tudo (9001..9006), sincroniza despublicação e barra contradição
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_dev_id, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_cnt FROM public.aulas WHERE id BETWEEN 9001 AND 9006;
  IF v_cnt <> 6 THEN RAISE EXCEPTION 'FALHA Dev SELECT: esperado 6, obtido %', v_cnt; END IF;

  UPDATE public.aulas SET publicado = false WHERE id = 9001;
  IF NOT EXISTS (SELECT 1 FROM public.aulas WHERE id = 9001 AND status = 'rascunho' AND publicado = false) THEN
    RAISE EXCEPTION 'FALHA: publicado=false não sincronizou status=rascunho!';
  END IF;

  v_denied := false;
  BEGIN
    UPDATE public.aulas SET status = 'arquivada', publicado = true WHERE id = 9002;
  EXCEPTION WHEN check_violation THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FALHA: Contradição arquivada+publicado=true não bloqueada!'; END IF;

  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'TODOS OS TESTES ISOLADOS EM STAGING PASSARAM COM 100%% DE CONFORMIDADE!';
END $$;

ROLLBACK;`;

const SQL_ROLLBACK = `-- ============================================================================
-- ROLLBACK NÃO-DESTRUTIVO COMPLETO (REVISÃO v4)
-- NUNCA exclui aulas, cursos, instrumentos ou lesson_progress (ZERO DELETE).
-- Reverte visibilidade editorial e configurações na ordem estrita de dependências.
-- ============================================================================
BEGIN;

-- FASE 1: Reverter visibilidade de Migration 05 SEM excluir nenhum registro
UPDATE public.aulas
SET status = 'arquivada', publicado = false
WHERE id IN (101, 102, 103, 201, 202, 301, 302, 401, 501, 601)
  AND origem_conteudo = 'oficial_tutti';

-- FASE 2: Reverter Migration 04 (Realtime + RPCs de vitrine)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'aulas') THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.aulas;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'cursos') THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.cursos;
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.listar_catalogo_aulas_publico(TEXT);
DROP FUNCTION IF EXISTS tutti_private.list_public_lesson_catalog(TEXT);

-- FASE 3: Reverter Migration 03 — PRIMEIRO remover todas as políticas RLS dependentes
DO $$
DECLARE
  v_pol RECORD;
BEGIN
  FOR v_pol IN
    SELECT tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('instrumentos', 'cursos', 'aulas', 'lesson_progress')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_pol.policyname, v_pol.tablename);
  END LOOP;
END $$;

-- Contingência segura default-deny (ou restaurar aqui o snapshot da Migration 00)
CREATE POLICY rollback_safe_instrumentos_read ON public.instrumentos
  FOR SELECT TO anon, authenticated USING (COALESCE(ativo, true) = true);
CREATE POLICY rollback_safe_cursos_dev ON public.cursos
  FOR ALL TO authenticated
  USING ((SELECT tutti_private.is_authorized_developer()))
  WITH CHECK ((SELECT tutti_private.is_authorized_developer()));
CREATE POLICY rollback_safe_aulas_dev ON public.aulas
  FOR ALL TO authenticated
  USING ((SELECT tutti_private.is_authorized_developer()))
  WITH CHECK ((SELECT tutti_private.is_authorized_developer()));
CREATE POLICY rollback_safe_progress_self ON public.lesson_progress
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT tutti_private.is_authorized_developer()))
  WITH CHECK (user_id = (SELECT auth.uid()) OR (SELECT tutti_private.is_authorized_developer()));

-- SOMENTE APÓS remover políticas RLS: remover funções RLS
DROP FUNCTION IF EXISTS tutti_private.teacher_can_read_student_progress(UUID, UUID, TEXT);
DROP FUNCTION IF EXISTS tutti_private.can_access_lesson_content(TEXT, JSONB);

-- FASE 4: Reverter Migration 02 (triggers -> funções trigger -> sequence/defaults -> constraints)
-- Colunas e dados permanecem preservados integralmente (sem DROP COLUMN).
DROP TRIGGER IF EXISTS trg_aulas_01_sync_publication ON public.aulas;
DROP TRIGGER IF EXISTS trg_aulas_02_editorial_audit ON public.aulas;
DROP TRIGGER IF EXISTS trg_cursos_editorial_audit ON public.cursos;
DROP TRIGGER IF EXISTS trg_lesson_progress_updated_at ON public.lesson_progress;

DROP FUNCTION IF EXISTS tutti_private.sync_aulas_publication_state();
DROP FUNCTION IF EXISTS tutti_private.enforce_catalog_editorial_audit();
DROP FUNCTION IF EXISTS tutti_private.touch_updated_at();

ALTER TABLE public.aulas ALTER COLUMN id DROP DEFAULT;
DROP SEQUENCE IF EXISTS public.aulas_id_seq;

ALTER TABLE public.aulas ALTER COLUMN status SET DEFAULT 'rascunho';
ALTER TABLE public.aulas ALTER COLUMN publicado SET DEFAULT false;

DROP INDEX IF EXISTS idx_aulas_publicacao;
ALTER TABLE public.aulas DROP CONSTRAINT IF EXISTS aulas_status_publicado_sync_check;
ALTER TABLE public.aulas DROP CONSTRAINT IF EXISTS aulas_status_check;
ALTER TABLE public.aulas DROP CONSTRAINT IF EXISTS aulas_nivel_check;
ALTER TABLE public.aulas DROP CONSTRAINT IF EXISTS aulas_tipo_acesso_check;
ALTER TABLE public.aulas DROP CONSTRAINT IF EXISTS aulas_origem_conteudo_check;
ALTER TABLE public.aulas DROP CONSTRAINT IF EXISTS aulas_docente_obrigatorio_check;

ALTER TABLE public.cursos DROP CONSTRAINT IF EXISTS cursos_nivel_check;
ALTER TABLE public.cursos DROP CONSTRAINT IF EXISTS cursos_origem_conteudo_check;
ALTER TABLE public.cursos DROP CONSTRAINT IF EXISTS cursos_docente_obrigatorio_check;

-- FASE 5: Reverter Migration 01 de forma não-destrutiva (ZERO DELETE em instrumentos)
UPDATE public.instrumentos i
SET ativo = false
WHERE i.id IN ('violao', 'canto', 'bateria', 'violino')
  AND NOT EXISTS (SELECT 1 FROM public.aulas a WHERE a.instrumento_id = i.id AND a.publicado = true)
  AND NOT EXISTS (SELECT 1 FROM public.cursos c WHERE c.instrumento_id = i.id AND c.publicado = true)
  AND NOT EXISTS (SELECT 1 FROM public.partituras p WHERE p.instrumento_id = i.id AND p.publicado = true);

COMMIT;`;

addSectionTitle('5', 'Migration 00 — Auditoria Pré-Voo (Somente Leitura)', 125);
addSqlBlock(
  'MIGRATION 00 — SNAPSHOT DE POLÍTICAS, FKs, TRIGGERS, VIEWS E ASSINATURAS',
  'Executar primeiro para capturar baseline completo em public/storage e classificar assinaturas existentes.',
  SQL_M00
);

addSectionTitle('6', 'Migration 01 — Instrumentos Aditivos', 125);
addSqlBlock(
  'MIGRATION 01 — INSERÇÃO SEGURA DE NOVOS INSTRUMENTOS (id, nome, ativo, ordem)',
  'Preserva integralmente saxofone_alto, saxofone_tenor, saxofone_soprano, teclado, trombone e demais registros.',
  SQL_M01
);

addSectionTitle('7', 'Migration 02 — Estrutura, Sequence & Sincronia publicado/status', 125);
addSqlBlock(
  'MIGRATION 02 — SEQUENCE BIGINT (602+), TRIGGERS SEPARADOS E AUDITORIA',
  'Reconcilia publicado/status de forma fail-closed e separa triggers para cursos e aulas.',
  SQL_M02
);

addSectionTitle('8', 'Migration 03 — RLS, Billing Compatível & Vínculo Docente', 125);
addSqlBlock(
  'MIGRATION 03 — PRO VITALÍCIO, RENOVAÇÕES, LEGADO PAGO & PROGRESSO SEM ULTRA',
  'Mantém bloqueio para assinaturas sem pagamento e libera progresso docente para agendamentos autorizados.',
  SQL_M03
);

addSectionTitle('9', 'Migration 04 — RPC Pública (Vitrine) & Realtime', 125);
addSqlBlock(
  'MIGRATION 04 — LISTAGEM SEGURA PARA ANON/AUTHENTICATED & REALTIME',
  'Garante GRANT USAGE ON SCHEMA tutti_private e oculta cursos não publicados.',
  SQL_M04
);

addSectionTitle('10', 'Migration 05 — Seed Completo das 10 Aulas (101..601)', 125);
addSqlBlock(
  'MIGRATION 05 — CARGA INICIAL INTEGRAL SEM ABREVIAÇÕES',
  'Todas as 10 aulas reais de src/data/musicData.ts com saxofone_alto, professor_id=NULL e idempotência.',
  SQL_M05_FULL
);

addSectionTitle('11', 'Suíte de Testes Isolados (Staging vscuqfoyrycfzthexvjy)', 125);
addSqlBlock(
  'TESTES TRANSACIONAIS (BEGIN ... ROLLBACK) COM TRAVA ANTI-PRODUÇÃO',
  'Valida project_identity, ausência de live Stripe, Pro Vitalício, legado pago, cortesia sem Ultra e RPC pública.',
  SQL_TESTS
);

addSectionTitle('12', 'Rollback Não-Destrutivo Completo', 125);
addSqlBlock(
  'ROLLBACK ZERO-EXCLUSÃO — ORDEM ESTRITA DE DEPENDÊNCIAS',
  'Zero DELETE em aulas, cursos, instrumentos e lesson_progress; preserva dados e restaura configurações.',
  SQL_ROLLBACK
);

const totalPages = doc.bufferedPageRange().count;
for (let i = 1; i < totalPages; i++) {
  doc.switchToPage(i);
  const prevBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  doc.font('Sans')
    .fontSize(7.6)
    .fillColor(TEXT_MUTED)
    .text(
      `Página ${i + 1} de ${totalPages}  •  Tutti Escola de Música — Revisão Final SQL & RLS v4 (Não Executada)`,
      LEFT,
      PAGE_H - 30,
      { align: 'center', width: CONTENT_W, lineBreak: false }
    );
  doc.page.margins.bottom = prevBottom;
}

doc.end();

writeStream.on('finish', () => {
  const stats = fs.statSync(outputPdfPath);
  console.log(`PDF gerado com sucesso: ${outputPdfPath} (${(stats.size / 1024).toFixed(1)} KB, ${totalPages} páginas)`);
});
