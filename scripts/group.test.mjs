import test from 'node:test';
import assert from 'node:assert/strict';
import { groupItems } from '../site/group.js';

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
test('gerçek ürün adlarının hepsi ayrı ürün kalır', () => {
  const titles = [
    "470e",
    "480e",
    "A6V11443907",
    "bonus-15",
    "bonus-8,8m",
    "Channel S-M CH60-HDG-4005",
    "Channel S-M CH60-HDG-4005 TR-RU",
    "Channel S-M CH60-HDG-4010",
    "Channel S-M CH60-HDG-4010 TR-RU",
    "Channel S-M CH60-HDG-4015",
    "Channel S-M CH60-HDG-4015 TR-RU",
    "Channel S-M CH60-HDG-4020",
    "Channel S-M CH60-HDG-4020 TR-RU",
    "Channel S-M CH60-HDG-4025",
    "Channel S-M CH60-HDG-4025 TR-RU",
    "Channel S-M CH60-HDG-4030",
    "Channel S-M CH60-HDG-4030 TR-RU",
    "LOE DI-22",
    "LOE-55 HDG galvaniz",
    "LOE100",
    "LOE55",
    "LOE75",
    "S-M BS-125-CH50-2T",
    "S-M BS-HDG-0123 Starter S-M BS-HDG-0123",
    "Starter S–M BS–HDG–0114(döşemepotalok)",
    "Tinned wire 1х70",
    "viko palmiye priz komutator",
    "yak 2",
    "Консоль S-M CA-40-HDG-0224 Cantilever arm S-M CA-40-HDG-0224",
    "Крышка SPB CO-CT-400-3000 HDG C4 Cover SPB CO-CT-400-3000 HDG C4",
    "Поворот вертикальный SPB-RF100 FR1-200-R175 HDG C2 Flexi riser SPB-RF100 FR1-200-R175 HDG C2",
    "Профиль S-M CH100-HDG-40- Channel S-M CH100-HDG-40",
    "Старт S-M BS-HDG-0121 Starter S-M BS-HDG-0121",
    "Старт S-M WB-HDG-4224 Starter S-M WB-HDG-4224",
    "Шарнир вертикальный LOE55 HI-VE HDG C4 Hinge Vertical LOE55 HI-VE HDG C4",
  ];
  assert.equal(run(...titles).length, titles.length);
});
