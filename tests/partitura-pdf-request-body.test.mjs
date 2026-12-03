import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { readPartituraId } from '../api/partituras/signed-url.js';

const valid = '05f1274c-aa73-4fca-953c-073ed73ba88c';
const payload = JSON.stringify({ partitura_id: valid });

test('accepts already parsed Vercel JSON body', async () => {
  assert.equal(await readPartituraId({body: {partitura_id: valid}}), valid);
});

test('accepts Vercel JSON text body', async () => {
  assert.equal(await readPartituraId({body: payload}), valid);
});

test('accepts Buffer request body', async () => {
  assert.equal(await readPartituraId({body: Buffer.from(payload)}), valid);
});

test('accepts raw JSON stream with no pre-parsed body', async () => {
  const req = Readable.from([payload.slice(0, 13), payload.slice(13)]);
  assert.equal(await readPartituraId(req), valid);
});

test('does not accept forged or numeric legacy sheet IDs', async () => {
  for (const partitura_id of [1234, '1234', 'not-a-uuid', null, '']) {
    assert.equal(await readPartituraId({body: {partitura_id}}), null);
  }
});

test('rejects malformed JSON, arrays and oversized requests', async () => {
  assert.equal(await readPartituraId({body: '{bad json'}), null);
  assert.equal(await readPartituraId({body: '[]'}), null);
  assert.equal(await readPartituraId({body: ' '.repeat(4097)}), null);
  assert.equal(await readPartituraId(Readable.from([' '.repeat(4097)])), null);
});
