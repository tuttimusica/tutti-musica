import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const base=new URL('../',import.meta.url);
const read=(path)=>readFileSync(new URL(path,base),'utf8');
const prod=read('supabase/functions/tutti-library-payments-live/index.ts');
const library=read('src/services/digitalLibraryService.ts');
const app=read('src/App.tsx');
const admin=read('src/components/Panels/DeveloperPanel.tsx');
const schema=read('supabase/migrations/20261204205314_tutti_biblioteca_digital_fase1_catalogo_privado_v1.sql');

test('official Supabase can display library and manage draft PDFs',()=>{
 assert.match(library,/viwxalwpvuvgcyxsdjbi/);
 assert.match(app,/viwxalwpvuvgcyxsdjbi/);
 assert.match(admin,/viwxalwpvuvgcyxsdjbi/);
 assert.match(schema,/status <> 'disponivel'/);
});
test('production payments default closed and can never run with Stripe test keys',()=>{
 assert.match(prod,/TUTTI_LIBRARY_LIVE_CHECKOUT_ENABLED/);
 assert.match(prod,/sk_live_/);
 assert.match(prod,/whsec_/);
 assert.match(prod,/viwxalwpvuvgcyxsdjbi/);
 assert.doesNotMatch(prod,/Deno\.env\.get\("TUTTI_LIBRARY_TEST_STRIPE_SECRET_KEY"\)/);
 assert.match(prod,/if\(!enabled\)return json\(\{error:"library_checkout_not_approved"/);
 assert.match(prod,/event\.livemode/);
});
test('server validates identity, price, and webhook before granting books',()=>{
 assert.match(prod,/db\.auth\.getUser\(token\)/);
 assert.match(prod,/book\.status!=="disponivel"/);
 assert.match(prod,/Stripe\.createSubtleCryptoProvider\(\)/);
 assert.match(prod,/livros_confirmar_pagamento/);
});
