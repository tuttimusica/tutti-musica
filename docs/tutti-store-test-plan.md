# Tutti Store — Ambiente de testes (04/12/2026 UTC)

## Isolamento
- Supabase **TESTES**: `vscuqfoyrycfzthexvjy`.
- GitHub: branch `feature/tutti-store-sandbox-20261203`, PR #44. NÃO mesclar na `main` enquanto loja física não estiver pronta.
- Vercel: Preview somente, com `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` vinculadas à branch e apontando ao projeto de testes.
- Frontend da loja somente quando `VITE_TUTTI_STORE_STAGING_ENABLED=true`.
- Não há checkout de produtos físicos, compras, emissão de etiquetas ou pagamentos reais habilitados.

## Backend
- Migração `20261204000245_tutti_store_staging_catalog_orders_rls_v1.sql` executada no Supabase de testes.
- Tabelas de categorias, produtos, variantes, endereços, fretes, pedidos, itens, movimentos, envios, eventos, promoções, devoluções.
- RLS: produtos e variantes publicados são públicos; endereços e pedidos são privados; alterações de catálogo exigem desenvolvedor verificado na allowlist. Pagamentos e eventos não são editáveis pelo navegador.
- Bucket `produtos-loja`: imagens públicas, upload restrito ao desenvolvedor.
- Produto demonstrativo: camisa preta/branca com tamanhos P/M/G/GG/G1; **estoque zero** e etiqueta DEMONSTRAÇÃO. O valor R$ 119,90 é fictício.
- Embalagem 600g / 30×25×5cm: APENAS HIPÓTESE para engenharia. Validar fisicamente antes de cobranças.

## Frete
- Edge Function Supabase de testes `store-shipping-quote` (verify_jwt=true), código versionado neste repositório.
- Verifica token de usuário, CEP/quantidade/variante e dimensões cadastradas no banco; só usa `https://sandbox.melhorenvio.com.br`.
- Sem o segredo `TUTTI_MELHOR_ENVIO_SANDBOX_TOKEN` na Edge Function, retorna `shipping_provider_not_connected` e nenhum frete é mostrado. Nunca inventar valores.
- Para testar: abrir https://sandbox.melhorenvio.com.br, criar conta de **Sandbox** (diferente de produção) e entrar no painel **Integrações → Permissões de Acesso → Gerar Novo Token**. Nome sugerido: `Tutti Store Sandbox - Cotação`. Conceder somente as permissões de cotação necessárias (como `shipping-calculate`, conforme opções do painel). Se for obrigatório criar um aplicativo, seguir o fluxo OAuth do fornecedor. **Não compartilhar o token no chat ou no GitHub.**
- Configurar o token somente no dashboard do Supabase de testes: projeto `vscuqfoyrycfzthexvjy` → Edge Functions → Secrets → `TUTTI_MELHOR_ENVIO_SANDBOX_TOKEN`. Caso a UI mude, localizar `Edge Function Secrets` em Project Settings.
- O token de acesso/ OAuth pode expirar; ao receber `carrier_authorization_required`, renovar a autorização diretamente no fornecedor e atualizar o secret.
- A aplicação não envia pedidos ao carrinho do Melhor Envio e não compra etiquetas; somente consulta o endpoint `POST /api/v2/me/shipment/calculate`.
- Conferir que o provedor de teste disponibiliza somente serviços de Correios e Jadlog, quando habilitados, e configurar as agências/serviços no painel se retornarem zero opções.
- Após configurar o secret, utilizar uma conta de usuário criada especificamente no Supabase de testes e cotar CEPs de várias regiões. Os prazos são da transportadora; adicionar **3–5 dias úteis** de preparação da Tutti ao apresentar a estimativa final.
- Quando os testes passarem, a integração comercial exigirá validação de composição e dimensões, revisão fiscal e conexão em produção com credenciais **diferentes**.
- O Sandbox da transportadora não fornece necessariamente valores reais.

## Roteiro de teste
1. Acessar a prévia Vercel na rota /loja.
2. Confirmar produto demonstrativo e dez variantes; testar tamanho, cor e quantidade.
3. Com 4 camisas, conferir desconto de demonstração de 10%. A promoção em DB está inativa para vendas reais.
4. Verificar que o botão de checkout está bloqueado.
5. Criar **uma conta de teste** no projeto Supabase de testes, verificar e-mail, cadastrar endereço e conferir acesso somente ao próprio registro.
6. Configurar token do Melhor Envio Sandbox, pesar/medir embalagem e então testar CEPs diversos (não cobrar frete).
7. Para gerenciar produtos, cadastrar e-mail de teste administrativo **verificado** na allowlist do Supabase de testes, com autorização do responsável.
8. Validar lint/TypeScript, 60 testes de API e build via GitHub Actions.

## Itens para a segunda etapa
- Integração Stripe em modo de teste, pedidos persistentes e webhooks idempotentes.
- Reserva e baixa atômica de estoque; histórico auditável.
- Cadastro definitivo das 100 camisas, produção sob encomenda e prazo específico.
- Etiquetas e rastreamento de transporte, e-mails Resend.
- Revisão jurídica/fiscal antes das vendas físicas nacionais.
