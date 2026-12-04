import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const read=(p)=>readFileSync(new URL(p,root),'utf8');
const svc=read('src/services/digitalLibraryService.ts');
const ui=read('src/components/Library/DigitalLibraryShowcase.tsx');
const reader=read('src/components/Library/DigitalBookReader.tsx');
const admin=read('src/components/Library/DigitalBooksAdmin.tsx');
const orders=read('src/components/Library/DigitalBooksOrdersAdmin.tsx');
const edge=read('supabase/functions/tutti-library-payments/index.ts');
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
test('reader offers download and reading progress without public PDFs',()=>{
 assert.match(reader,/getBookSignedUrl\(book\.id,true\)/);
 assert.match(reader,/saveBookPage\(/);
 assert.match(reader,/iframe/);
 assert.match(ui,/Minha Biblioteca/);
 assert.match(admin,/uploadCover\(/);
 assert.match(admin,/tutti-livros-capas/);
});
test('sandbox Checkout has explicit stage and test-key gate independent of Vercel API quota',()=>{
 assert.match(edge,/TUTTI_LIBRARY_TEST_CHECKOUT_ENABLED/);
 assert.match(edge,/sk_test_/);
 assert.match(edge,/vscuqfoyrycfzthexvjy/);
 assert.match(edge,/book\.status!=="disponivel"/);
 assert.match(edge,/db\.auth\.getUser\(token\)/);
 assert.match(edge,/idempotencyKey/);
 assert.doesNotMatch(edge,/Deno\.env\.get\("STRIPE_SECRET_KEY"\)/);
 assert.match(edge,/verify_jwt|missing_signature|invalid_webhook_signature/);
});
test('signed Stripe webhook checks successful payment and invokes atomic service-role settlement',()=>{
 assert.match(edge,/constructEventAsync\(raw,signature,signing/);
 assert.match(edge,/if\(event\.livemode\)/);
 assert.match(edge,/session\.payment_status!=="paid"/);
 assert.match(edge,/livros_confirmar_pagamento/);
 assert.match(payment,/REVOKE ALL ON FUNCTION public\.livros_confirmar_pagamento/);
 assert.match(payment,/TO service_role/);
 assert.match(orders,/orders\.filter\(o=>o\.status==='pago'\)/);
});
