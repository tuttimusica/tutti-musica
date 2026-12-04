# Tutti Store · Stripe Checkout SANDBOX — implementação isolada

## Situação
- Stripe conectada ao ChatGPT para **modo de teste** (livemode=false). Isso NÃO instala automaticamente chaves ou webhooks no Supabase.
- As funções `store-stripe-checkout` (JWT exigido) e `store-stripe-webhook` (JWT desativado, mas assinatura Stripe obrigatória) estão no **projeto Supabase de testes** `vscuqfoyrycfzthexvjy`. Nunca implementar essas funções no projeto Supabase de produção sem revisão.
- O endpoint de checkout está **fechado por padrão**. Precisa de todas as credenciais abaixo e `TUTTI_STORE_STRIPE_TEST_ENABLED=true`.
- Nunca usar `sk_live_` ou credenciais de pagamentos comerciais. Banco e branch permanecem isolados da loja oficial.
- **Estoque da camisa demonstrativa é zero.** Antes de simular compras, atribuir estoque fictício para as variantes do Supabase de testes. Não mexer no estoque comercial.

## Configuração segura — somente no painel Supabase de testes
Em **Edge Functions → Secrets**, configurar diretamente (sem colar segredos no chat ou GitHub):
1. `TUTTI_STORE_STRIPE_TEST_SECRET_KEY` = chave privada Stripe **`sk_test_...`** fornecida no Dashboard Stripe do ambiente de testes conectado.
2. `TUTTI_STORE_STRIPE_TEST_WEBHOOK_SECRET` = segredo **`whsec_...`** do endpoint abaixo, em modo de testes.
3. `TUTTI_STORE_STAGING_SERVICE_ROLE_KEY` = credencial service_role apenas do **Supabase de testes** se `SUPABASE_SERVICE_ROLE_KEY` não for disponibilizada automaticamente pelo projeto; guardar exclusivamente em Secrets de Edge Functions.
4. `TUTTI_STORE_STRIPE_TEST_ENABLED` = `true` **somente após concluir as credenciais, conferir o webhook e receber autorização de teste**.
5. A cotação requer `TUTTI_MELHOR_ENVIO_SANDBOX_TOKEN` (já configurada pelo usuário) válida e com permissão de cálculo.

Em **Stripe Dashboard > Developers > Webhooks > Modo de teste**, cadastrar o endpoint:
`https://vscuqfoyrycfzthexvjy.supabase.co/functions/v1/store-stripe-webhook`

Somente estes eventos:
- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `checkout.session.expired`

**Atenção:** a função webhook tem `verify_jwt=false` porque a Stripe não envia JWT Supabase; usa `stripe.webhooks.constructEventAsync` para validar a assinatura do cabeçalho `stripe-signature`, rejeita eventos `livemode=true` e ordens que não são do projeto de testes.

## Fluxo técnico
1. Cliente autenticado salva endereço em `loja_enderecos` via RLS.
2. Seleciona camisa, tamanho, quantidade, serviço de transporte.
3. Edge Function revalida usuário, endereço do próprio usuário, preço e dimensões do produto no DB e **recota** frete no Melhor Envio Sandbox. Valores enviados pelo navegador são ignorados.
4. RPC de acesso exclusivo do `service_role` faz reserva de estoque e grava pedido + itens em transação.
5. Stripe Checkout de teste para moeda BRL e pagamento único; sessão expira em 30 min. Sem `payment_method_types` fixos, a Stripe exibe métodos habilitados elegíveis, incluindo Pix se ativado e elegível na conta.
6. Endpoint webhook assinado confirma pagamento pago e baixa estoque, ou libera reserva em expiração/falha assíncrona.
7. Pix pode permanecer `unpaid` quando evento `checkout.session.completed` chega; só marcar pago após `async_payment_succeeded`/status `paid`. Não confiar na URL de sucesso para liberar estoque.

## Limitações e critérios de lançamento
- Nenhuma sessão Stripe foi criada ou paga nesta etapa. Sem testes manuais end-to-end.
- A política de timeout/reconciliação precisa ser testada com Pix assíncrono e eventual webhook atrasado. Não liberar Pix comercial ainda.
- Ainda faltam cenários de pedido com múltiplos SKUs, recuperação de reservas órfãs, reembolsos/disputas, e-mails transacionais, código de rastreio, etiquetas e compliance fiscal.
- O checkout de teste exige estoque físico demonstrativo; a função de reserva não utiliza a opção de encomenda automaticamente.
- Nenhuma taxa, etiqueta, pagamento ou produto comercial deve ser publicado neste branch.
