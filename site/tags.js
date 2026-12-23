// Büyük/küçük harf, Türkçe karakter ve aksan farkını yok sayar.
export const fold = (s) => s.toLocaleLowerCase('tr').replaceAll('ı', 'i').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const compact = (s) => fold(s).replace(/[\s-]+/g, '');

// Kayıtlı etiketler, en çok kullanılandan başlayarak.
export function allTags(items) {
  const counts = new Map();
  for (const tag of items.flatMap((i) => i.tags ?? [])) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr')).map(([tag]) => tag);
}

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
export function matches(items, query) {
  const parts = items.flatMap((i) => [i.title, ...(i.tags ?? [])]);
  const text = [...parts.map(fold), ...parts.map(compact)].join('\n');
  return fold(query).split(/[\s,]+/).filter(Boolean).every((w) => text.includes(w));
}
