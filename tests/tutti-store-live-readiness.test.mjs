import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const checkout=readFileSync(new URL('../supabase/functions/store-live-checkout/index.ts',import.meta.url),'utf8');
const webhook=readFileSync(new URL('../supabase/functions/store-live-webhook/index.ts',import.meta.url),'utf8');
const migration=readFileSync(new URL('../docs/production-store-migration-review.sql',import.meta.url),'utf8');
test('live checkout has independent gates and keys, not Pro/Tutti staging credentials',()=>{
 for(const gate of ['TUTTI_STORE_LIVE_ENABLED','TUTTI_STORE_FISCAL_READY','TUTTI_STORE_LOGISTICS_READY','TUTTI_STORE_FINAL_RELEASE_APPROVED','TUTTI_STORE_LIVE_ACCOUNT_ID','TUTTI_STORE_LIVE_SECRET_KEY','TUTTI_STORE_LIVE_WEBHOOK_SECRET','TUTTI_MELHOR_ENVIO_LIVE_TOKEN'])assert.ok(checkout.includes(gate),gate);
 assert.match(checkout,/sk_live_/);
 assert.match(checkout,/session\.livemode!==true/);
 assert.doesNotMatch(checkout,/sk_test_|TUTTI_STRIPE_LIVE_SECRET_KEY|TUTTI_PRO_LIVE_CHECKOUT_ENABLED/);
 assert.doesNotMatch(checkout,/vscuqfoyrycfzthexvjy/);
});
test('live webhook checks signature, paid state and live event, distinct settlement RPCs',()=>{
 for(const gate of ['TUTTI_STORE_LIVE_ENABLED','TUTTI_STORE_FINAL_RELEASE_APPROVED','TUTTI_STORE_FISCAL_READY','TUTTI_STORE_LOGISTICS_READY'])assert.ok(webhook.includes(gate));
 assert.match(webhook,/constructEventAsync\(await req\.text\(\)/);
 assert.match(webhook,/if\(!event\.livemode\)/);
 assert.match(webhook,/session\.livemode!==true/);
 assert.match(webhook,/session\.payment_status==='paid'/);
 assert.match(webhook,/loja_finalizar_pedido_live/);
 assert.match(webhook,/loja_liberar_reserva_live/);
 assert.doesNotMatch(webhook,/loja_finalizar_pedido_teste|sk_test_/);
});
test('production migration is a review document and server operations remain service-only',()=>{
 assert.match(migration,/DO NOT RUN AUTOMATICALLY/);
 assert.match(migration,/loja_reservar_pedido_live/);
 assert.match(migration,/loja_finalizar_pedido_live/);
 assert.match(migration,/grant execute on function public\.loja_reservar_pedido_live[\s\S]+to service_role/);
 assert.doesNotMatch(migration,/grant execute on function public\.loja_reservar_pedido_live[^;]+to authenticated/);
});
