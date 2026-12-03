import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import signedSheetUrl, { readPartituraId } from '../api/partituras/signed-url.js';

const valid = '05f1274c-aa73-4fca-953c-073ed73ba88c';
const payload = JSON.stringify({ partitura_id: valid });

function invoke(handler, { method = 'POST', authorization, body } = {}) {
  const headers = {};
  const req = body instanceof Readable
    ? Object.assign(body, { method, headers: authorization ? { authorization } : {} })
    : { method, body, headers: authorization ? { authorization } : {} };
  const res = {
    statusCode: 200,
    headers,
    setHeader(key, value) {
      headers[key.toLowerCase()] = value;
    },
    end(value) {
      this.body = value ? JSON.parse(value) : undefined;
    },
  };
  return Promise.resolve(handler(req, res)).then(() => ({
    status: res.statusCode,
    body: res.body,
    headers,
  }));
}

async function withMockedEnvAndFetch(envPatch, fetchMock, fn) {
  const prevEnv = {
    VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    VITE_SUPABASE_ANON_KEY: process.env.VITE_SUPABASE_ANON_KEY,
    VERCEL_ENV: process.env.VERCEL_ENV,
  };
  const prevFetch = globalThis.fetch;

  Object.entries(envPatch).forEach(([k, v]) => {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  });
  if (fetchMock) {
    globalThis.fetch = fetchMock;
  }

  try {
    return await fn();
  } finally {
    globalThis.fetch = prevFetch;
    Object.entries(prevEnv).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    });
  }
}

test('accepts already parsed Vercel JSON body', async () => {
  assert.equal(await readPartituraId({ body: { partitura_id: valid } }), valid);
});

test('accepts Vercel JSON text body', async () => {
  assert.equal(await readPartituraId({ body: payload }), valid);
});

test('accepts Buffer request body', async () => {
  assert.equal(await readPartituraId({ body: Buffer.from(payload) }), valid);
});

test('accepts raw JSON stream with no pre-parsed body', async () => {
  const req = Readable.from([payload.slice(0, 13), payload.slice(13)]);
  assert.equal(await readPartituraId(req), valid);
});

test('does not accept forged or numeric legacy sheet IDs', async () => {
  for (const partitura_id of [1234, '1234', 'not-a-uuid', null, '']) {
    assert.equal(await readPartituraId({ body: { partitura_id } }), null);
  }
});

test('rejects malformed JSON, arrays and oversized requests', async () => {
  assert.equal(await readPartituraId({ body: '{bad json' }), null);
  assert.equal(await readPartituraId({ body: '[]' }), null);
  assert.equal(await readPartituraId({ body: ' '.repeat(4097) }), null);
  assert.equal(await readPartituraId(Readable.from([' '.repeat(4097)])), null);
});

test('signed-url handler rejects untrusted production Supabase host', async () => {
  await withMockedEnvAndFetch(
    {
      VITE_SUPABASE_URL: 'https://untrusted-project.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'public-anon-key-example',
      VITE_SUPABASE_PUBLISHABLE_KEY: undefined,
      VERCEL_ENV: 'production',
    },
    null,
    async () => {
      const res = await invoke(signedSheetUrl, { body: { partitura_id: valid } });
      assert.equal(res.status, 503);
      assert.equal(res.body.error, 'supabase_project_mismatch');
    }
  );
});

test('signed-url handler accepts JSON text body and VITE_SUPABASE_ANON_KEY fallback for free PDF', async () => {
  const fakeUrl = 'https://viwxalwpvuvgcyxsdjbi.supabase.co';
  const fetchMock = async (input) => {
    const urlStr = String(input);
    if (urlStr.includes('/rest/v1/partituras')) {
      return new Response(
        JSON.stringify({
          id: valid,
          publicado: true,
          categoria: 'gratuita',
          storage_bucket: 'tutti-partituras',
          storage_path: 'free/partitura-teste.pdf',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (urlStr.includes('/storage/v1/object/sign/tutti-partituras/')) {
      return new Response(
        JSON.stringify({ signedURL: '/object/sign/tutti-partituras/free/partitura-teste.pdf?token=mock-token' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw new Error(`Unexpected fetch URL in test: ${urlStr}`);
  };

  await withMockedEnvAndFetch(
    {
      VITE_SUPABASE_URL: fakeUrl,
      VITE_SUPABASE_PUBLISHABLE_KEY: undefined,
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_test_anon',
      VERCEL_ENV: 'preview',
    },
    fetchMock,
    async () => {
      const res = await invoke(signedSheetUrl, { body: payload });
      assert.equal(res.status, 200);
      assert.equal(res.body.protected, false);
      assert.equal(res.body.expiresIn, 300);
      assert.match(res.body.url, /^https:\/\/viwxalwpvuvgcyxsdjbi\.supabase\.co\/storage\/v1\/object\/sign\//);
    }
  );
});

test('signed-url handler blocks unpublished and unauthorized paid PDFs strictly', async () => {
  const fakeUrl = 'https://viwxalwpvuvgcyxsdjbi.supabase.co';

  // 1. Unpublished sheet -> 403 partitura_nao_publicada
  await withMockedEnvAndFetch(
    {
      VITE_SUPABASE_URL: fakeUrl,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      VERCEL_ENV: 'production',
    },
    async (input) => {
      const urlStr = String(input);
      if (urlStr.includes('/rest/v1/partituras')) {
        return new Response(
          JSON.stringify({
            id: valid,
            publicado: false,
            categoria: 'gratuita',
            storage_bucket: 'tutti-partituras',
            storage_path: 'free/rascunho.pdf',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${urlStr}`);
    },
    async () => {
      const res = await invoke(signedSheetUrl, { body: { partitura_id: valid } });
      assert.equal(res.status, 403);
      assert.equal(res.body.error, 'partitura_nao_publicada');
    }
  );

  // 2. Paid sheet without Authorization -> 401 login_required
  await withMockedEnvAndFetch(
    {
      VITE_SUPABASE_URL: fakeUrl,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      VERCEL_ENV: 'production',
    },
    async (input) => {
      const urlStr = String(input);
      if (urlStr.includes('/rest/v1/partituras')) {
        return new Response(
          JSON.stringify({
            id: valid,
            publicado: true,
            categoria: 'paga',
            storage_bucket: 'tutti-partituras',
            storage_path: 'paid/arranjo-pro.pdf',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${urlStr}`);
    },
    async () => {
      const res = await invoke(signedSheetUrl, { body: { partitura_id: valid } });
      assert.equal(res.status, 401);
      assert.equal(res.body.error, 'login_required');
    }
  );

  // 3. Paid sheet with non-Pro user -> Storage RLS denies -> 403 pro_required
  await withMockedEnvAndFetch(
    {
      VITE_SUPABASE_URL: fakeUrl,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      VERCEL_ENV: 'production',
    },
    async (input) => {
      const urlStr = String(input);
      if (urlStr.includes('/auth/v1/user')) {
        return new Response(
          JSON.stringify({ id: 'user-free-1', email: 'aluno@example.com' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (urlStr.includes('/rest/v1/partituras')) {
        return new Response(
          JSON.stringify({
            id: valid,
            publicado: true,
            categoria: 'paga',
            storage_bucket: 'tutti-partituras',
            storage_path: 'paid/arranjo-pro.pdf',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (urlStr.includes('/storage/v1/object/sign/tutti-partituras/')) {
        return new Response(
          JSON.stringify({ statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${urlStr}`);
    },
    async () => {
      const res = await invoke(signedSheetUrl, {
        authorization: 'Bearer user-jwt-token',
        body: { partitura_id: valid },
      });
      assert.equal(res.status, 403);
      assert.equal(res.body.error, 'pro_required');
    }
  );
});
