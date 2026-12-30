import { slug } from './slug.js';

// "ABC-1", "ABC 2", "ABC (3)" -> { base: 'ABC', no: 1 | 2 | 3 }
function split(title) {
  const m = title.match(/^(.*\S)\s*(?:[-–_ ]|\()([1-9]\d?)\)?$/);
  return m ? { base: m[1].replace(/[\s\-–_]+$/, ''), no: Number(m[2]) } : null;
}

// Aynı ürünün fotoğraflarını birleştirir. Sondaki sayı ancak ürünün numarasız hali
// veya 1 numarası da varsa fotoğraf sırası sayılır; böylece tek başına duran
// "bonus-15" gibi model numaraları bölünmez.
const keys = new Map(); // adların sade hali; her aramada yeniden hesaplanmaz
function keyOf(title) {
  if (!keys.has(title)) keys.set(title, slug(title) || title);
  return keys.get(title);
}

export function groupItems(items) {
  const starts = new Set();
  for (const { title } of items) {
    starts.add(keyOf(title));
    const s = split(title);
    if (s?.no === 1) starts.add(keyOf(s.base));
  }
  const groups = new Map();
  for (const item of items) {
    const s = split(item.title);
    const part = s && starts.has(keyOf(s.base)) ? s : { base: item.title, no: 0 };
    const key = keyOf(part.base);
    if (!groups.has(key)) groups.set(key, { key, title: part.base, members: [] });
    groups.get(key).members.push({ item, no: part.no });
  }
  return [...groups.values()].map(({ key, title, members }) => ({
    key, title, items: members.sort((a, b) => a.no - b.no).map((m) => m.item),
  }));
}
