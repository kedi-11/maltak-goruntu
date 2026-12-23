import test from 'node:test';
import assert from 'node:assert/strict';
import { allTags, matches, parseTags } from '../site/tags.js';

const item = [{ title: 'Консоль S-M CA-40-HDG-0224', tags: ['konsol', 'metal', 'galvaniz kaplı'] }];
test('ad ve etiketlerde birlikte arar', () => {
  for (const q of ['konsol', 'KONSOL metal', 'galvanizkaplı', 'galvaniz kapli', 'konsol, ca-40', 'GALVANİZ', '']) assert.ok(matches(item, q), q);
  assert.ok(!matches(item, 'konsol plastik'));
  assert.ok(matches([{ title: 'eski kayıt' }], 'eski'));
});
test('etiketleri temizler ve kayıtlı yazıma eşitler', () => {
  assert.deepEqual(parseTags(' Konsol, metal,, METAL ; galvanizkaplı', ['galvaniz kaplı']), ['konsol', 'metal', 'galvaniz kaplı']);
  assert.deepEqual(parseTags(' , '), []);
});
test('en çok kullanılan etiket önce gelir', () => {
  assert.deepEqual(allTags([{ tags: ['b', 'a'] }, { tags: ['b'] }, {}]), ['b', 'a']);
});
