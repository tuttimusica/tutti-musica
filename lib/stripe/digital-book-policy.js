// Pure validation shared by the future dedicated ebook checkout and webhook.
export function validateBookPrice(price, expected, live) {
  return Number.isSafeInteger(expected) && expected > 0 &&
    typeof live === 'boolean' && price?.active === true &&
    price.livemode === live && price.type === 'one_time' &&
    price.currency === 'brl' && price.unit_amount === expected;
}
export function validateBookPayment(session, order, lines, priceId, live) {
  if (!order || !session || !Array.isArray(lines) || lines.length !== 1 ||
      typeof live !== 'boolean' || !priceId || !order.user_id || !order.id ||
      !order.stripe_session_id || !order.livro_id ||
      !Number.isSafeInteger(order.total_centavos) || order.total_centavos <= 0 ||
      !['pendente','pago'].includes(order.status)) return false;
  const item = lines[0];
  return session.id === order.stripe_session_id &&
    session.livemode === live && session.mode === 'payment' &&
    session.status === 'complete' && session.payment_status === 'paid' &&
    session.currency === 'brl' && session.amount_total === order.total_centavos &&
    session.client_reference_id === order.user_id &&
    session.metadata?.tipo === 'livro_digital' &&
    session.metadata?.user_id === order.user_id &&
    session.metadata?.pedido_id === order.id &&
    session.metadata?.livro_id === order.livro_id &&
    typeof session.payment_intent === 'string' && session.payment_intent.startsWith('pi_') &&
    item?.quantity === 1 && item.price?.id === priceId &&
    item.currency === 'brl' && item.amount_total === order.total_centavos;
}
