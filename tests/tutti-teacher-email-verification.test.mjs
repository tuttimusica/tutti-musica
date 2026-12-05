import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../src/components/Auth/AuthPage.tsx',import.meta.url),'utf8');
const auth=readFileSync(new URL('../src/context/AuthContext.tsx',import.meta.url),'utf8');
test('unconfirmed teacher signup must not claim an approval request was filed',()=>{
 assert.match(page,/Conta Criada • Confirme seu E-mail/);
 assert.match(page,/Confirme seu e-mail e entre na sua conta para que a solicitação de professor seja registrada/);
 assert.match(page,/Reenviar Confirmação/);
 assert.doesNotMatch(page,/showToast\('Cadastro recebido! Solicitação de credenciamento enviada para análise\.'/);
});
test('teacher request is queued only after user verifies email',()=>{
 assert.match(auth,/if \(!user\?\.id \|\| !user\.email_confirmed_at\) return/);
 assert.match(auth,/user\.user_metadata\?\.account_type !== 'teacher'/);
 assert.match(auth,/\.from\('solicitacoes_professores'\)/);
 assert.match(auth,/status: 'pendente'/);
 assert.match(page,/user\?\.email_confirmed_at/);
});
