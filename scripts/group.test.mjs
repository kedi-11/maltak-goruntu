import test from 'node:test';
import assert from 'node:assert/strict';
import { groupItems } from '../site/group.js';
import { readCatalog } from './catalog.mjs';

const run = (...titles) => groupItems(titles.map((title) => ({ title }))).map((g) => [g.key, g.items.map((i) => i.title)]);

test('numaralı fotoğraflar sırayla birleşir', () => {
  assert.deepEqual(run('ABC-10', 'ABC-2', 'ABC-1'), [['abc', ['ABC-1', 'ABC-2', 'ABC-10']]]);
  assert.deepEqual(run('ABC 2', 'abc', 'ABC (3)'), [['abc', ['abc', 'ABC 2', 'ABC (3)']]]);
  assert.deepEqual(run('LOE-55-1', 'LOE-55-2'), [['loe-55', ['LOE-55-1', 'LOE-55-2']]]);
});
test('model numaraları birleşmez', () => {
  assert.equal(run('bonus-15', 'bonus-16').length, 2);
  assert.equal(run('BS-HDG-0123', 'BS-HDG-0121').length, 2);
  assert.equal(run('S-M BS-125-CH50-2T', 'S-M BS-125').length, 2);
});
test('mevcut dosyaların hepsi ayrı ürün kalır', async () => {
  const items = await readCatalog();
  assert.equal(groupItems(items).length, items.length);
});
