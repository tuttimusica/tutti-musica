import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const teaser=readFileSync(new URL('../src/services/storeComingSoon.ts',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const checkout=readFileSync(new URL('../src/components/Store/CheckoutModal.tsx',import.meta.url),'utf8');
test('only official shirt id 6 is surfaced from draft as static frontend teaser',()=>{
 assert.match(teaser,/TUTTI_SHIRT_COMING_SOON_ID = 6/);
 assert.match(teaser,/comingSoon: true/);
 assert.match(teaser,/inStock: false/);
 assert.match(teaser,/published: false/);
 assert.match(teaser,/produtos-loja\/produtos/);
 assert.match(teaser,/p\.id !== TUTTI_SHIRT_COMING_SOON_ID/);
});
test('unavailable products do not enter cart or paid checkout',()=>{
 assert.match(app,/if \(isStoreProductUnavailable\(product\)\)/);
 assert.match(app,/showToast\('Item Indisponível'\)/);
 assert.match(checkout,/cart\.some\(item => isStoreProductUnavailable\(item\.product\)\)/);
 const guard=checkout.indexOf("if (!TUTTI_STORE_PHYSICAL_SALES_ENABLED || cart.some(item => isStoreProductUnavailable(item.product)))");
 const stripe=checkout.indexOf("fetch('/api/stripe/create-store-checkout-session'");
 assert.ok(guard>0&&stripe>guard);
});
test('store shows coming-soon badge without changing Supabase database permissions',()=>{
 assert.match(app,/withComingSoonShirt\(mapped\)/);
 assert.match(app,/withComingSoonShirt\(\[\]\)/);
 assert.match(app,/Em Breve/);
 assert.match(app,/Item Indisponível/);
});
