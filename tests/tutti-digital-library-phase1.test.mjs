import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const db=readFileSync(new URL('../supabase/migrations/20261204205314_tutti_biblioteca_digital_fase1_catalogo_privado_v1.sql',import.meta.url),'utf8');
const admin=readFileSync(new URL('../src/components/Library/DigitalBooksAdmin.tsx',import.meta.url),'utf8');
const catalog=readFileSync(new URL('../src/components/Library/DigitalLibraryShowcase.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const panel=readFileSync(new URL('../src/components/Panels/DeveloperPanel.tsx',import.meta.url),'utf8');
test('ebooks remain non-purchasable in phase one',()=>{
 assert.match(db,/status <> 'disponivel'/);
 assert.match(admin,/status:'rascunho'/);
 assert.match(catalog,/Item Indisponível/);
 assert.doesNotMatch(catalog,/stripe\/create|checkout\.sessions/);
});
test('private pdf bucket and developer-only storage policies',()=>{
 assert.match(db,/values\('tutti-livros','tutti-livros',false/);
 assert.match(db,/bucket_id='tutti-livros' and \(select tutti_private\.is_authorized_developer\(\)\)/);
 assert.match(admin,/storage\.from\('tutti-livros'\)\.upload/);
 assert.doesNotMatch(admin,/storage\.from\('tutti-livros'\)\.getPublicUrl\(/);
});
test('purchases and book access cannot be granted from clients',()=>{
 assert.match(db,/alter table public\.%I enable row level security/);
 assert.match(db,/grant select on public\.livros_pedidos,public\.livros_pedido_itens,public\.livros_acessos/);
 assert.doesNotMatch(db,/grant insert[^;]+public\.livros_acessos/);
 assert.match(db,/user_id=\(select auth\.uid\(\)\)/);
});
test('library enabled only for authorized Tutti environments, still no purchases',()=>{
 assert.match(app,/\['viwxalwpvuvgcyxsdjbi','vscuqfoyrycfzthexvjy'\]\.includes\(SUPABASE_PROJECT_ID\) && <DigitalLibraryShowcase/);
 assert.match(panel,/\['viwxalwpvuvgcyxsdjbi','vscuqfoyrycfzthexvjy'\]\.includes\(SUPABASE_PROJECT_ID\) && activeTab === 'livros_digitais'/);
});
