import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Klasör -> sitede görünen kategori. '' proje kök dizinidir.
const FOLDERS = {
  '': 'Ürün görselleri',
  images: 'Ürün görselleri',
  urungor: 'Elektrik ürünleri',
  // Firma logoları onay gelene kadar yayınlanmıyor. Açmak için satırın başındaki // işaretini kaldırın.
  // logo: 'Logolar',
  PDF: 'PDF kataloglar',
};
export const TYPES = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.pdf': 'application/pdf',
};

const CYR = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya',ı:'i' };
export const slug = (s) => s.toLowerCase().normalize('NFC')
  .replace(/[а-яёı]/g, (c) => CYR[c] ?? '')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function readCatalog() {
  const items = [];
  const keys = new Map();
  for (const [folder, category] of Object.entries(FOLDERS)) {
    for (const entry of await readdir(path.join(ROOT, folder), { withFileTypes: true })) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!entry.isFile() || !TYPES[ext]) continue;
      const file = folder ? `${folder}/${entry.name}` : entry.name;
      const storage_key = `${folder ? slug(folder) : 'images'}/${slug(path.basename(entry.name, path.extname(entry.name)))}${ext}`;
      if (keys.has(storage_key)) throw new Error(`Aynı bağlantı adı: "${file}" ve "${keys.get(storage_key)}"`);
      keys.set(storage_key, file);
      items.push({
        path: file,
        title: path.basename(entry.name, path.extname(entry.name)).replace(/_/g, ' ').replace(/\s+/g, ' ').replace(/[\s-]+$/, ''),
        category,
        kind: ext === '.pdf' ? 'pdf' : 'image',
        size: (await stat(path.join(ROOT, file))).size,
        storage_key,
      });
    }
  }
  return items.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
}
