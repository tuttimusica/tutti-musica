# Tutti Store — preparação Stripe de produção (DESATIVADO)

Data: 2026-12-04. Esta é uma especificação de implantação para revisão. **NÃO representa a autorização para iniciar cobranças reais.**

## Situação e isolamento
- O site `https://tutti-musica.vercel.app` permanece na versão de produção existente (Tutti Pro e serviços digitais).
- A conta Stripe disponível nesta conversa mostrou apenas contexto `livemode=false`; a conta **ao vivo** e suas permissões ainda precisam ser verificadas antes de publicar a loja.
- O Supabase comercial é `viwxalwpvuvgcyxsdjbi`. Na inspeção de 04/12, as tabelas `produtos_loja` e `loja_pedidos` NÃO existiam.
- A migração proposta foi copiada para `docs/production-store-migration-review.sql`, **FORA** do diretório `supabase/migrations` para impedir aplicação automática. Não foi executada na produção.
- `supabase/functions/store-live-checkout/index.ts` e `supabase/functions/store-live-webhook/index.ts` são rascunhos de código live bloqueados e **NÃO foram implantados** no Supabase de produção.
- Nenhuma configuração do Tutti Pro, Stripe Checkout existente, webhook de assinaturas ou e-mail comercial será reutilizada automaticamente.

## Bloqueios independentes (todos exigidos, padrão desligado)
1. `TUTTI_STORE_LIVE_ENABLED=true`
2. `TUTTI_STORE_FISCAL_READY=true`
3. `TUTTI_STORE_LOGISTICS_READY=true`
4. `TUTTI_STORE_FINAL_RELEASE_APPROVED=true`
5. `TUTTI_STORE_LIVE_ACCOUNT_ID` deve corresponder ao identificador da conta real validada.
6. `TUTTI_STORE_LIVE_SECRET_KEY` é chave exclusiva `sk_live_...`; nunca usar `sk_test_` ou a credencial existente do Tutti Pro sem revisão.
7. `TUTTI_STORE_LIVE_WEBHOOK_SECRET` é `whsec_...` do **endpoint da loja** registrado no Stripe produção.
8. `TUTTI_MELHOR_ENVIO_LIVE_TOKEN` é o token de logística **de produção**, distinto do Sandbox.
9. Service role deve ser do **Supabase de produção**.
10. A função também exige domínio Supabase exato, origem do site oficial, sessão válida, endereço pertencente ao comprador, frete recotado e estoque existente.

Somente após aprovação explícita de lançamento os bloqueios poderão ser ligados; verificar que foram desligados em todos os demais ambientes.

## Fluxo proposto
- Checkout: autenticação confirmada, seleção da camisa, endereço cadastrado, recotação do frete de origem 26115-490, reserva transacional via `loja_reservar_pedido_live`, Checkout Stripe BRL, gravação da sessão Stripe no pedido.
- Webhook separado: `https://viwxalwpvuvgcyxsdjbi.supabase.co/functions/v1/store-live-webhook` **não cadastrar/ativar ainda**. Validar assinatura Stripe da requisição bruta, permitir apenas eventos da loja com metadata de projeto, status `paid`, valor exato, session ID e evento `livemode=true`.
- Sessões Pix podem ser assíncronas. Não aprovar/expedir produtos apenas pelo retorno do navegador ou por `checkout.session.completed` ainda não pago.
- Falha/expiração deve liberar reservas via operação interna; eventos pagos tardiamente ou na fronteira da expiração exigem reconciliação e, se necessário, reembolso.
- E-mails, nota fiscal, etiqueta, rastreamento, cancelamento e reembolso precisam de fluxos auditados antes de vender.

## Bloqueios de negócio ainda abertos
- Ausência de CNPJ/documentação fiscal e de política operacional validada para remessas comerciais; obter orientação fiscal.
- Peso e medidas da embalagem 0,6 kg e 30×25×5 cm são **estimativas**; medir o pacote real.
- Definir estoque real de cada uma das 10 variantes; a loja de testes possui 0 e a base comercial não possui dados.
- Produtos sob encomenda precisam de prazo de fabricação e estratégia de reserva próprios. Rascunho atual só permite estoque físico, sem overselling.
- Carrinho multi-variantes, conciliação Pix, webhooks fora de ordem, eventuais chargebacks, reembolsos, alteração de endereço, devoluções e autenticação precisam de testes ponta a ponta.
- Comprovar que a conta Stripe live correta está selecionada e que a identificação fiscal, pagamento e Pix estão disponíveis para esta conta.

## Ordem segura da futura implantação
1. Revisar código e SQL, corrigir achados e fazer cópia de segurança.
2. Validar integrações logísticas, dados do fornecedor e documentos fiscais.
3. Aplicar migração **aditiva** ao Supabase comercial somente após aprovação separada; conferir RLS, funções e acesso.
4. Criar segredos exclusivos para loja no Supabase comercial **sem ativar** os flags; cadastrar webhook de loja e verificar eventos.
5. Validar compra em ambiente controlado, Pix, cartão, falha, webhook atrasado, cancelamento, estoque, reembolso e etiqueta (sem cobranças não autorizadas).
6. Publicar frontend comercial com a loja atrás de feature flag off.
7. Solicitar autorização final de abertura; só então configurar flags de lançamento e monitorar a primeira compra real.

Observação: não aplicar cegamente a migração em produção. A proteção de reservas/checkout foi exercitada apenas por revisão de código e testes automatizados, não por uma compra real concluída.
