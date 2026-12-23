import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '../site/supabase.js';

function setup(statuses) {
  globalThis.localStorage = { getItem: () => JSON.stringify({ access: 'a', refresh: 'r', expires: Date.now() + 1e6 }), setItem() {}, removeItem() {} };
  console.warn = () => {};
  const calls = [];
  globalThis.fetch = async (url) => {
    const status = statuses[calls.push(url) - 1];
    if (status === 0) throw new TypeError('Failed to fetch');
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
test('kopan bağlantı yeniden denenir, zaten ulaşmış dosya başarılı sayılır', async () => {
  const first = setup([0, 200]);
  await first.api.upload('yukleme/a.png', 'x', 'image/png');
  assert.equal(first.calls.length, 2);
  const second = setup([0, 409]);
  await second.api.upload('yukleme/a.png', 'x', 'image/png');
  assert.equal(second.calls.length, 2);
});
test('ilk denemede çakışma hatadır, sürekli kopma bildirilir', async () => {
  await assert.rejects(setup([409]).api.upload('yukleme/a.png', 'x', 'image/png'), { status: 409 });
  await assert.rejects(setup([0, 0, 0]).api.upload('yukleme/a.png', 'x', 'image/png'), { status: 'offline' });
});
