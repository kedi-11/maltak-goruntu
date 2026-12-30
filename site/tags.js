// Büyük/küçük harf, Türkçe karakter ve aksan farkını yok sayar.
export const fold = (s) => s.toLocaleLowerCase('tr').replaceAll('ı', 'i').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const compact = (s) => fold(s).replace(/[\s-]+/g, '');

// Kayıtlı etiketler, en çok kullanılandan başlayarak.
export function allTags(items) {
  const counts = new Map();
  for (const tag of items.flatMap((i) => i.tags ?? [])) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr')).map(([tag]) => tag);
}

// Yüklerken ve etiketlerken her zaman önerilenler; kütüphane boşken de görünür.
const BASE = ['konsol', 'profil', 'kapak', 'metal', 'galvaniz kaplı'];
export const knownTags = (items) => [...new Set([...allTags(items), ...BASE])];

// "Konsol, galvanizkaplı" -> ['konsol', 'galvaniz kaplı']; kayıtlı bir etiketin farklı yazımı ona eşitlenir.
export function parseTags(text, known = []) {
  const spelling = new Map(known.map((t) => [compact(t), t]));
  const tags = new Map();
  for (const part of text.split(/[,;\n]+/)) {
    const tag = part.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr').slice(0, 40);
    const key = compact(tag);
    if (key && !tags.has(key)) tags.set(key, spelling.get(key) ?? tag);
  }
  return [...tags.values()].slice(0, 30);
}

// Aranan her kelime ürünün adında veya etiketlerinde geçmelidir.
const texts = new WeakMap(); // aranacak metin, ad veya etiket değişmedikçe saklanır
function textOf(item) {
  const old = texts.get(item);
  if (old && old.title === item.title && old.tags === item.tags) return old.text;
  const parts = [item.title, ...(item.tags ?? [])];
  const text = [...parts.map(fold), ...parts.map(compact)].join('\n');
  texts.set(item, { title: item.title, tags: item.tags, text });
  return text;
}
export function matches(items, query) {
  return fold(query).split(/[\s,]+/).filter(Boolean).every((w) => items.some((i) => textOf(i).includes(w)));
}

export const tagsOf = (items) => [...new Set(items.flatMap((i) => i.tags ?? []))];

// Seçili etiketlerin hepsi üründe varsa kaldırır, yoksa eksikleri ekler.
export function toggleTags(current, brush) {
  return brush.every((t) => current.includes(t)) ? current.filter((t) => !brush.includes(t)) : [...new Set([...current, ...brush])].slice(0, 30);
}

// Excel'den kopyalanan satırlar: ilk sütun kod, sonraki sütunlar etiket.
export function parseSheet(text, known = []) {
  return text.split(/\r?\n/).map((line) => {
    const [code, ...rest] = line.split(line.includes('\t') ? '\t' : ';').map((c) => c.trim().replace(/^"(.*)"$/, '$1'));
    return { code, tags: parseTags(rest.join(','), known) };
  }).filter((r, i) => r.code && r.tags.length && !(i === 0 && /^(ürün )?(kod|ad)/i.test(r.code) && /^etiket/.test(r.tags[0])));
}

// Türkçe Excel'in doğrudan açtığı biçim: noktalı virgül ve UTF-8 işareti.
export function toCsv(rows) {
  const cell = (v) => `"${String(v).replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
  return `\ufeff${rows.map((r) => r.map(cell).join(';')).join('\r\n')}`;
}
