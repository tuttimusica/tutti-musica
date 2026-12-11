# Tutti — controle de pré-lançamento
Atualização: 10/12/2026. Lançamento previsto: março de 2027 (dia a definir).
Decisão do proprietário: adiar contratação Vercel Pro; não contratar serviços pagos, não publicar o livro ou realizar cobranças reais sem aprovação final.

## Concluído / evidência
- Stripe real: produto Método de Saxofone Tutti — Volume 1, BRL 29,90 avulso, preço conferido por captura do painel.
- Webhook exclusivo criado no Stripe real e desativado pelo proprietário; segredo sensível cadastrado exclusivamente em Production na Vercel.
- Supabase produção: funções de reserva, confirmação e encerramento instaladas, execução restrita ao backend; 11 asserções SQL de acesso aprovadas; registros fictícios revertidos.
- PDF V4 localizado no bucket privado; integridade dos bytes e revisão editorial/autoral ainda pendentes.
- Resend: domínio tuttimusica.com.br verificado; envio direto pela API entregue à caixa de entrada da escola. Não comprova envio automático via Vercel.
- Frontend e backend comerciais preparados em branch isolada; build Preview READY no commit 5d342e61d677b9d8b8cfe9b47165335fc83839ce.
- Vercel: quatro flags comerciais false, exclusivamente Production; retorno https://tuttimusica.com.br/loja.
- Livro em rascunho; constraint impede disponibilidade; nenhuma cobrança de teste real autorizada.
 
## Preparar antes do lançamento (sem despesas adicionais)
- [ ] Testes unitários do runtime comercial e isolamento de ambientes, checkout, webhook e recibos.
- [ ] Validar recuperação de pedidos sem sessão registrada e procedimento de reconciliação; tratar disputas e política de reembolsos parciais.
- [ ] Validar consistência de reserva comercial, confirmação, expiração, reembolso e recompra; manter bloqueio de publicação.
- [ ] Validar leitura e download reais por usuário autorizado, bloqueio de terceiros, expiração de URLs, progresso e revogação.
- [ ] Revisar PDF definitivo, integridade e direitos autorais antes de comercializar.
- [ ] Criar identidade e modelos de confirmação de compra para livros, partituras, vestuário, planos e aulas, após finalizar integração atual; evitar duplicidade de e-mails.
- [ ] Testar entrega automática, falhas e reenvio controlado; não enviar recibos fictícios a clientes.
- [ ] Revisar fluxos de aluno, professor e desenvolvedor, login, recuperação de senha, agenda, pagamento, loja, mobile, acessibilidade.
- [ ] Preparar política de privacidade, termos de compra, suporte, reembolso, documentação e checklist de rollback.
- [ ] Revisar alterações em main antes da integração; executar testes de regressão e desempenho controlados.
- [ ] Conferir regras comerciais e custos dos fornecedores antes da contratação.

## Reservado para proximidade do lançamento
- [ ] Proprietário assina Vercel Pro (ou aprova hospedagem comercial compatível); não contratar automaticamente.
- [ ] Preparar build de produção sem substituir domínio público quando suportado; validar credenciais reais, conta Stripe, preço, Resend e Supabase sem revelar segredos.
- [ ] Validar endpoint comercial e assinatura do webhook; reativar somente após endpoint pronto, sem afetar webhook de planos.
- [ ] Executar validação financeira real somente com autorização explícita para eventual cobrança; verificar entrega e reversão controlada.
- [ ] Aprovação final: revisar catálogo, arquivo definitivo, condições comerciais e resultados; ajustar constraint de pré-venda e flags somente com autorização de lançamento.
- [ ] Promover versão aprovada, verificar domínio, monitorar erros e confirmar primeira operação; manter plano de rollback.
 
Nota: assinar o Pro sozinho não habilita as vendas. As verificações e autorizações finais continuam necessárias. Este arquivo é um checklist, não um laudo de aprovação.
