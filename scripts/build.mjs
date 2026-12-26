import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, readCatalog } from './catalog.mjs';

const { SUPABASE_URL = '', SUPABASE_PUBLISHABLE_KEY = '' } = process.env;
if (SUPABASE_PUBLISHABLE_KEY.startsWith('sb_secret_')) {
  throw new Error('SUPABASE_PUBLISHABLE_KEY gizli anahtar içeriyor; yayınlanabilir (publishable) anahtarı kullanın.');
}
const dist = path.join(ROOT, 'dist');
await rm(dist, { recursive: true, force: true });
await cp(path.join(ROOT, 'site'), dist, { recursive: true });
const items = await readCatalog();
await Promise.all(items.map(async ({ path: file }) => {
  await mkdir(path.dirname(path.join(dist, file)), { recursive: true });
  await cp(path.join(ROOT, file), path.join(dist, file));
}));
await writeFile(path.join(dist, 'catalog.json'), JSON.stringify(items));
await writeFile(path.join(dist, 'config.json'), JSON.stringify({ url: SUPABASE_URL.replace(/\/+$/, ''), key: SUPABASE_PUBLISHABLE_KEY }));
// Rusça alıştırma sayfası: /dil. Adres sonunda / olmadan da açılsın diye kelime dosyası tam yolla çağrılır.
const DIL = path.join(ROOT, 'dil', 'dil');
const alistirma = await readFile(path.join(DIL, 'alistirma.html'), 'utf8');
if (!alistirma.includes('src="kelimeler.js"')) throw new Error('alistirma.html içinde kelimeler.js bağlantısı bulunamadı.');
await mkdir(path.join(dist, 'dil'), { recursive: true });
await writeFile(path.join(dist, 'dil', 'index.html'), alistirma.replace('src="kelimeler.js"', 'src="/dil/kelimeler.js"'));
await cp(path.join(DIL, 'kelimeler.js'), path.join(dist, 'dil', 'kelimeler.js'));
console.log(`${items.length} dosya hazır. Supabase: ${SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY ? 'bağlı' : 'bağlı değil, yerel liste kullanılacak'}`);
