import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const read=(path)=>readFileSync(new URL(path,root),'utf8');
const svc=read('src/services/digitalLibraryService.ts');
const ui=read('src/components/Library/DigitalLibraryShowcase.tsx');
const reader=read('src/components/Library/DigitalBookReader.tsx');
const admin=read('src/components/Library/DigitalBooksAdmin.tsx');
const orders=read('src/components/Library/DigitalBooksOrdersAdmin.tsx');
const checkout=read('api/library/checkout.js');
const webhook=read('api/library/webhook.js');
const privateRls=read('supabase/migrations/20261204210409_tutti_biblioteca_digital_fase2_leitura_autorizada_capas_v1.sql');
const payment=read('supabase/migrations/20261204214000_tutti_biblioteca_digital_fase3_pagamento_teste_v1.sql');

test('private PDF URLs require owned active grants and expire quickly',()=>{
 assert.match(svc,/livros_acessos/);
 assert.match(svc,/\.eq\('situacao','ativo'\)/);
 assert.match(svc,/\.createSignedUrl\(file\.storage_path,60/);
 assert.match(privateRls,/livros_pdf_comprador_select/);
 assert.match(privateRls,/a\.user_id=\(select auth\.uid\(\)\)/);
 assert.doesNotMatch(ui,/\.getPublicUrl\(/);
});
test('PDF reader offers download and saved page without revealing public storage paths',()=>{
 assert.match(reader,/getBookSignedUrl\(book\.id,true\)/);
 assert.match(reader,/saveBookPage\(/);
 assert.match(reader,/iframe/);
 assert.match(ui,/Minha Biblioteca/);
 assert.match(admin,/uploadCover\(/);
 assert.match(admin,/tutti-livros-capas/);
});
test('test Checkout is fail closed and cannot use live Stripe',()=>{
 assert.match(checkout,/TUTTI_LIBRARY_TEST_CHECKOUT_ENABLED'\]\)!=='true'|TUTTI_LIBRARY_TEST_CHECKOUT_ENABLED!=='true'/);
 assert.match(checkout,/sk_test_/);
 assert.match(checkout,/vscuqfoyrycfzthexvjy/);
 assert.match(checkout,/book\.status!=='disponivel'/);
 assert.match(checkout,/db\.auth\.getUser\(token\)/);
 assert.match(checkout,/idempotencyKey/);
 assert.doesNotMatch(checkout,/process\.env\.STRIPE_SECRET_KEY\b/);
});
test('signed Stripe webhook validates completed payment and delegates atomic grant to DB',()=>{
 assert.match(webhook,/constructEvent\(raw,signature,signing\)/);
 assert.match(webhook,/if\(event\.livemode\)/);
 assert.match(webhook,/session\.payment_status!=='paid'/);
 assert.match(webhook,/livros_confirmar_pagamento/);
 assert.match(payment,/REVOKE ALL ON FUNCTION public\.livros_confirmar_pagamento/);
 assert.match(payment,/TO service_role/);
 assert.match(orders,/orders\.filter\(o=>o\.status==='pago'\)/);
});
