import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const db=readFileSync(new URL('../supabase/migrations/20261204193212_tutti_loja_grade_oficial_variantes_rascunho_v1.sql',import.meta.url),'utf8');
const sync=readFileSync(new URL('../supabase/migrations/20261204193322_tutti_loja_indicador_estoque_por_variante_v1.sql',import.meta.url),'utf8');
const ui=readFileSync(new URL('../src/components/Store/StoreVariantsAdmin.tsx',import.meta.url),'utf8');

test('official shirt has 2 colors and 5 sizes, zero default stock and no preorders',()=>{
 assert.match(db,/values\('Preta','PT'\),\('Branca','BR'\)/);
 assert.match(db,/values\('P'\),\('M'\),\('G'\),\('GG'\),\('G1'\)/);
 assert.match(db,/t\.tamanho,0,0,false,true/);
 assert.match(db,/p\.publicado=false/);
});
test('variant stock changes use audited developer-only RPC and synchronize product availability',()=>{
 assert.match(db,/tutti_private\.is_authorized_developer\(\)/);
 assert.match(db,/loja_estoque_auditoria/);
 assert.match(db,/loja_atualizar_estoque_variante/);
 assert.match(db,/grant execute on function public\.loja_atualizar_estoque_variante[^\n]+to authenticated/);
 assert.match(sync,/loja_sincronizar_estoque_produto/);
 assert.match(ui,/supabase\.rpc\('loja_atualizar_estoque_variante'/);
 assert.doesNotMatch(ui,/\.from\('loja_variantes'\)\.update/);
});
test('variant photo can only be a photo in the registered gallery',()=>{
 assert.match(db,/photo=any\(p\.imagens\)/);
 assert.match(ui,/loja_atualizar_foto_variante/);
 assert.match(ui,/Sem foto individual/);
});
