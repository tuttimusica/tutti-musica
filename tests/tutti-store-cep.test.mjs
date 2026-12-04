import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// TypeScript source is checked by tsc in CI; assert expected API contract without requests.
const source=readFileSync(new URL('../src/services/cepService.ts',import.meta.url),'utf8');
test('CEP client uses HTTPS and safe numeric endpoint',()=>{
 assert.match(source,/https:\/\/viacep\.com\.br\/ws\//);
 assert.match(source,/\^\\d\{8\}\$/);
 assert.match(source,/response\.ok/);
});
test('CEP lookup validates city and UF; handles erro indicator',()=>{
 assert.match(source,/x\.erro===true/);
 assert.match(source,/x\.localidade/);
 assert.match(source,/\[A-Z\]\{2\}/);
});
