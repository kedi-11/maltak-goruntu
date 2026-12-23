import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '../site/supabase.js';

function setup(statuses) {
  globalThis.localStorage = { getItem: () => JSON.stringify({ access: 'a', refresh: 'r', expires: Date.now() + 1e6 }), setItem() {}, removeItem() {} };
  console.warn = () => {};
  const calls = [];
  globalThis.fetch = async (url) => {
    const status = statuses[calls.push(url) - 1];
    // Storage, 403'ü HTTP 400 içinde döndürür.
    return status === 200 ? new Response('{}') : new Response(JSON.stringify({ statusCode: String(status) }), { status: 400 });
  };
  return { calls, api: createClient({ url: 'https://x', key: 'k', retryDelay: 1 }) };
}
test('geçici ret sonrası yükleme tamamlanır', async () => {
  const { calls, api } = setup([403, 200]);
  await api.upload('yukleme/a.png', 'x', 'image/png');
  assert.equal(calls.length, 2);
});
test('kalıcı ret üç denemeden sonra bildirilir', async () => {
  const { calls, api } = setup([403, 403, 403, 200]);
  await assert.rejects(api.insert({}), { status: 403 });
  assert.equal(calls.length, 3);
});
test('başka hatalar tekrarlanmaz', async () => {
  const { calls, api } = setup([413, 200]);
  await assert.rejects(api.upload('yukleme/a.png', 'x', 'image/png'), { status: 413 });
  assert.equal(calls.length, 1);
});
