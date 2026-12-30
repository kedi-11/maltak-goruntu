import test from 'node:test';
import assert from 'node:assert/strict';
import { allTags, matches, parseSheet, parseTags, toCsv, toggleTags } from '../site/tags.js';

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

test('seçili etiketler eklenir, hepsi varsa kaldırılır', () => {
  assert.deepEqual(toggleTags(['a'], ['a', 'b']), ['a', 'b']);
  assert.deepEqual(toggleTags(['a', 'b', 'c'], ['a', 'b']), ['c']);
});
test('Excel satırları okunur, başlık atlanır', () => {
  assert.deepEqual(parseSheet('Kod\tEtiketler\r\nABC100\tkonsol, metal\r\nX-1;galvanizkaplı\r\nBOS\t\r\n', ['galvaniz kaplı']),
    [{ code: 'ABC100', tags: ['konsol', 'metal'] }, { code: 'X-1', tags: ['galvaniz kaplı'] }]);
  assert.deepEqual(parseSheet('A\tkonsol\tmetal'), [{ code: 'A', tags: ['konsol', 'metal'] }]);
});
test('Excel listesi güvenli biçimde yazılır', () => {
  assert.equal(toCsv([['a"b', '=1+1']]), '\ufeff"a""b";"\'=1+1"');
});
test('ad veya etiket değişince arama yeni metne bakar', () => {
  const i = { title: 'ABC', tags: ['konsol'] };
  assert.ok(matches([i], 'konsol'));
  Object.assign(i, { title: 'XYZ', tags: ['profil'] });
  assert.ok(matches([i], 'xyz profil'));
  assert.ok(!matches([i], 'konsol'));
});
