// Dosyaları Supabase Storage'a, bilgilerini products tablosuna aktarır. Var olan dosyaya dokunmaz, hiçbir şey silmez.
import { readFile } from 'node:fs/promises';
import { request } from 'node:https';
import path from 'node:path';
import { ROOT, TYPES, readCatalog } from './catalog.mjs';

const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error('.env.local içinde SUPABASE_URL ve SUPABASE_SECRET_KEY gerekli.');
const auth = { apikey: key, ...(key.startsWith('sb_') ? {} : { Authorization: `Bearer ${key}` }) };

// fetch yerine node:https: büyük dosyalarda HTTP/2 bağlantısı kopabiliyor.
const post = (target, headers, body) => new Promise((resolve, reject) => {
  const req = request(url + target, { method: 'POST', timeout: 60000, headers: { ...auth, ...headers, 'Content-Length': Buffer.byteLength(body) } }, (res) => {
    let text = '';
    res.setEncoding('utf8').on('data', (d) => { text += d; }).on('end', () => resolve({ status: res.statusCode, text })).on('error', reject);
  });
  req.on('timeout', () => req.destroy(new Error('zaman aşımı'))).on('error', reject).end(body);
});
async function send(target, headers, body) {
  for (let attempt = 1; ; attempt++) {
    const res = await post(target, headers, body).catch((e) => ({ status: 0, text: e.message }));
    if (res.status >= 200 && res.status < 300) return true;
    if (/"statusCode":\s*"409"/.test(res.text) || res.status === 409) return false; // zaten var
    const temporary = res.status === 0 || res.status === 429 || res.status >= 500;
    if (!temporary || attempt === 4) throw new Error(`${target}: ${res.status} ${res.text}`);
    await new Promise((r) => setTimeout(r, attempt * 1000));
  }
}
const items = await readCatalog();
const queue = [...items];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let item; (item = queue.shift());) {
    const added = await send(`/storage/v1/object/katalog/${item.storage_key}`,
      { 'Content-Type': TYPES[path.extname(item.path).toLowerCase()] },
      await readFile(path.join(ROOT, item.path)));
    console.log(added ? 'yüklendi' : 'zaten var, atlandı', item.storage_key);
  }
}));
// Panelden düzenlenen başlık ve kategoriler korunur: var olan satırlar değiştirilmez.
await send('/rest/v1/products?on_conflict=path',
  { 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates' }, JSON.stringify(items));
console.log(`${items.length} dosya aktarıldı.`);
