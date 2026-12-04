import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const server=readFileSync(new URL('../server.ts',import.meta.url),'utf8');
const modal=readFileSync(new URL('../src/components/Store/CheckoutModal.tsx',import.meta.url),'utf8');
const availability=readFileSync(new URL('../src/services/storeComingSoon.ts',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');

test('physical sales stay locked independently of Stripe credentials and frontend stock',()=>{
 assert.match(availability,/TUTTI_STORE_PHYSICAL_SALES_ENABLED = false/);
 assert.match(availability,/!TUTTI_STORE_PHYSICAL_SALES_ENABLED/);
 assert.match(server,/app\.post\('\/api\/stripe\/create-store-checkout-session',[\s\S]+?status\(503\)/);
 assert.match(server,/error: 'store_sales_closed'/);
 assert.doesNotMatch(server,/\.from\('orders'\)\.insert/);
});
test('checkout does not fall back to a pending manual order after Stripe 503',()=>{
 assert.match(modal,/if \(!TUTTI_STORE_PHYSICAL_SALES_ENABLED \|\| cart\.some/);
 assert.match(modal,/res\.status === 503/);
 assert.doesNotMatch(modal,/createOrderInDb\(orderPayload\)/);
 assert.match(modal,/throw new Error\('Item Indisponível'\)/);
 assert.match(app,/if \(isStoreProductUnavailable\(product\)\)/);
});
test('old webhooks for physical goods and PDFs cannot fall through to subscription activation',()=>{
 const p=server.indexOf("if (tipo === 'partitura')");
 const l=server.indexOf("if (tipo === 'loja')",p);
 const subscription=server.indexOf("const planoId = session.metadata?.plano_id",l);
 assert.ok(p>0 && l>p && subscription>l);
 assert.match(server.slice(p,l),/break;/);
 assert.match(server.slice(l,subscription),/break;/);
 assert.doesNotMatch(server.slice(l,subscription),/\.from\('orders'\)/);
});
