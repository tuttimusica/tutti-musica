import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const checkout=readFileSync(new URL('../supabase/functions/store-stripe-checkout/index.ts',import.meta.url),'utf8');
const webhook=readFileSync(new URL('../supabase/functions/store-stripe-webhook/index.ts',import.meta.url),'utf8');

test('Stripe checkout remains disabled until test-only config and webhook secret are present',()=>{
 assert.match(checkout,/TUTTI_STORE_STRIPE_TEST_ENABLED/);
 assert.match(checkout,/===\s*'true'/);
 assert.match(checkout,/sk_test_/);
 assert.match(checkout,/whsec_/);
 assert.match(checkout,/stripe_test_checkout_not_configured/);
 assert.doesNotMatch(checkout,/sk_live_[A-Za-z0-9]+/);
});
test('test checkout reserves only server-validated inventory and server-requotes carrier',()=>{
 assert.match(checkout,/loja_reservar_pedido_teste/);
 assert.match(checkout,/loja_liberar_reserva_teste/);
 assert.match(checkout,/sandbox\.melhorenvio\.com\.br/);
 assert.match(checkout,/stock|reservation/i);
 assert.match(checkout,/stripe\.checkout\.sessions\.create/);
});
test('webhook verifies raw Stripe signature and checks paid event',()=>{
 assert.match(webhook,/constructEventAsync\(await req\.text\(\)/);
 assert.match(webhook,/session\.payment_status==='paid'/);
 assert.match(webhook,/async_payment_succeeded/);
 assert.match(webhook,/async_payment_failed/);
 assert.match(webhook,/stripe_checkout_session_id/);
 assert.match(webhook,/loja_finalizar_pedido_teste/);
 assert.match(webhook,/loja_liberar_reserva_teste/);
 assert.match(webhook,/event\.livemode/);
});
