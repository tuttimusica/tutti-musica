import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const admin=readFileSync(new URL('../src/components/Store/StoreOperationsAdmin.tsx',import.meta.url),'utf8');
const track=readFileSync(new URL('../supabase/functions/store-shipping-tracking/index.ts',import.meta.url),'utf8');
test('orders dashboard only performs protected admin operations via RPC',()=>{
 for(const name of ['loja_ajustar_estoque_admin','loja_alterar_preparacao_admin','loja_atualizar_envio_admin'])assert.match(admin,new RegExp(name));
 assert.match(admin,/loja_pedidos/);
 assert.match(admin,/loja_variantes/);
 assert.doesNotMatch(admin,/\.from\('loja_pedidos'\)\.update/);
});
test('tracking uses admin authorization and read-only sandbox request',()=>{
 assert.match(track,/loja_admin_verificado/);
 assert.match(track,/sandbox\.melhorenvio\.com\.br\/api\/v2\/me\/shipment\/tracking/);
 assert.match(track,/verify_jwt|Bearer/);
 assert.match(track,/order_unpaid/);
 assert.doesNotMatch(track,/shipment\/checkout|shipment\/generate|\/api\/v2\/me\/cart/);
});
