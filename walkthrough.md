# Walkthrough — Auditoria Final e Correção Integral (Tutti Escola de Música)

## Security Summary

### Causas-raiz identificadas e corrigidas
1. **Erro `partitura_id_invalido` em cadeia (Frontend + Express + Vercel API):**
   - **Frontend (`src/App.tsx`):** `mapDbPartituraToSheetMusic` convertia o UUID oficial do Supabase com `Number.parseInt(item.id.replace(/-/g,'').slice(0,12),16)`, corrompendo o identificador antes de qualquer abertura/reuso no visualizador. Corrigido para `id: String(item.id)`.
   - **Backend Local (`server.ts`):** `POST /api/partituras/signed-url` fazia `Number(req.body?.partitura_id)`, rejeitando todos os UUIDs reais com HTTP `400`, além de usar chave administrativa e nomes legados de buckets. Agora delega diretamente para o handler canônico `api/partituras/signed-url.js`.
   - **API Serverless (`api/partituras/signed-url.js`):** Incorporado o parser resiliente da PR #43 (`readPartituraId(req)` para JSON já parseado, texto JSON, `Buffer`/`Uint8Array` e stream com limite de 4.096 bytes + validação estrita de UUID) e fallback seguro para `VITE_SUPABASE_PUBLISHABLE_KEY || VITE_SUPABASE_ANON_KEY`, mantendo a autorização via RLS por usuário (`auth.getUser`, verificação de `publicado`, bucket `tutti-partituras`, bloqueio para não assinantes em partituras pagas e zero fallback com chave privilegiada).

2. **Segurança no Visualizador de PDFs (`PdfScoreViewer.tsx`, `SheetViewerModal.tsx`):**
   - `pdfjs-dist` atualizado de `3.11.174` (vulnerável a execução arbitrária via PDFs maliciosos) para `4.10.38` com worker `.mjs`, `isEvalSupported: false` e destruição explícita de instâncias anteriores (`doc.destroy()`) ao trocar ou fechar partituras.
   - URLs assinadas temporárias não são registradas em logs nem expostas pelo botão de compartilhamento, e partituras pagas mantêm bloqueio de download, impressão, abertura em nova aba e menu de contexto.
   - Adicionada recuperação controlada para links expirados (`400`/`401`/`403`) com botão **"Recarregar link do PDF"** (`onRefreshUrl`).

3. **Isolamento de Contas, Agendamentos e Fluxos Comerciais:**
   - **Links do Google Meet (`src/components/Panels/StudentPanel.tsx`):** Removidos os 3 fallbacks inseguros para `https://meet.google.com/new`; agora apenas links válidos no formato `https://meet.google.com/xxx-xxxx-xxx` são exibidos ao aluno (caso contrário, exibe *"Aguardando link do professor"*).
   - **Permissões de Desenvolvedor (`server.ts`):** Removido o e-mail legado `desenvolvedor@tutti.mus.br` de `DEVELOPER_EMAILS`, alinhando com `AuthContext.tsx` (`eliandrolucas.el@gmail.com`).
   - **Modelo Tutti Pro Vitalício (`server.ts`, `StudentPanel.tsx`, `TeacherPanel.tsx`):** Alinhamento de `/api/stripe/create-sheet-checkout` (`410 individual_pdf_sales_closed`) e dos botões de partituras exclusivas para o plano **Tutti Pro Vitalício** sem rotas mortas de checkout avulso.
   - **Exposição Estática Evitada:** Removido `public/tutti-musica-consolidado-2026-11-29.zip` para que arquivos de código-fonte não sejam publicados no diretório público `dist/`.
   - **Ambiente e CI:** Atualizado `.env.example` com todas as variáveis de cliente e servidor sem segredos reais e restaurado `.github/workflows/frontend-quality.yml`.

4. **Vulnerabilidades de Dependências:**
   - Resolvidas todas as vulnerabilidades de dependências diretas (`pdfjs-dist` e `express`) na auditoria; `bun audit` reduziu de **33** para **10** avisos exclusivamente transitivos em dependências externas (`firebase` e `@google/genai > ws`).

---

## PoC Verification

- **Testes automatizados (`npm run test:api`):** `55/55` testes aprovados (`tests/api-security.test.mjs`, `tests/partitura-pdf-request-body.test.mjs`, `tests/commerce-readiness.test.mjs`, `tests/dispute-payment.test.mjs`, `tests/plan-policy.test.mjs`, `tests/pro-readiness.test.mjs`, `tests/readiness-stripe.test.mjs`, `tests/stripe-pilot.test.mjs`).
- **Typecheck e Build:** `npx tsc --noEmit` (`lint_applet`) concluído com 0 erros e `vite build` (`compile_applet`) concluído com sucesso.
- **API ao vivo em `http://localhost:3000`:**
  - `POST /api/partituras/signed-url` com `{"partitura_id":"1234"}` retornou `400 {"error":"partitura_id_invalido"}`.
  - `POST /api/partituras/signed-url` com UUID real do catálogo (`05f1274c-aa73-4fca-953c-073ed73ba88c`) retornou `200` com URL assinada do bucket `tutti-partituras`.
- **Verificação em navegador real (Chromium via Playwright):**
  - Fluxo completo em `/partituras` enviando `partitura_id` em UUID real para `/api/partituras/signed-url` (`200`), renderização nítida em `<canvas>` verificada em `1920x1080`, `1366x768`, `768x1024`, `390x844` e `375x812` sem overflow horizontal (`scrollWidth <= innerWidth`), sem erros de página e com recuperação funcional via botão **"Recarregar link do PDF"** após simulação de HTTP `403`.
- **Pacote consolidado higienizado:** `/tmp/tutti-musica-consolidado-auditado.zip` (`228` arquivos, `0` arquivos `.env`/secretos incluídos).
- **Itens pendentes (dependem de credenciais externas/GitHub/Vercel):** Push para branch de revisão, criação de Pull Request no GitHub, deploy em Vercel Preview e pagamento piloto controlado na Stripe permanecem como **Pendente**.
