import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { SUPABASE_URL = '', SUPABASE_PUBLISHABLE_KEY = '' } = process.env;
if (SUPABASE_PUBLISHABLE_KEY.startsWith('sb_secret_')) {
  throw new Error('SUPABASE_PUBLISHABLE_KEY gizli anahtar içeriyor; yayınlanabilir (publishable) anahtarı kullanın.');
}
if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) throw new Error('SUPABASE_URL ve SUPABASE_PUBLISHABLE_KEY gerekli.');
const dist = path.join(ROOT, 'dist');
await rm(dist, { recursive: true, force: true });
await cp(path.join(ROOT, 'site'), dist, { recursive: true });
await writeFile(path.join(dist, 'config.json'), JSON.stringify({ url: SUPABASE_URL.replace(/\/+$/, ''), key: SUPABASE_PUBLISHABLE_KEY }));
// Rusça alıştırma sayfası: /dil. Adres sonunda / olmadan da açılsın diye kelime dosyası tam yolla çağrılır.
const DIL = path.join(ROOT, 'dil', 'dil');
const alistirma = await readFile(path.join(DIL, 'alistirma.html'), 'utf8');
if (!alistirma.includes('src="kelimeler.js"')) throw new Error('alistirma.html içinde kelimeler.js bağlantısı bulunamadı.');
await mkdir(path.join(dist, 'dil'), { recursive: true });
await writeFile(path.join(dist, 'dil', 'index.html'), alistirma.replace('src="kelimeler.js"', 'src="/dil/kelimeler.js"'));
await cp(path.join(DIL, 'kelimeler.js'), path.join(dist, 'dil', 'kelimeler.js'));
console.log('Site hazır.');
