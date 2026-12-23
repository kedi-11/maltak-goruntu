import { slug } from './slug.js';
import { createClient } from './supabase.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const getJson = async (url, options) => {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
};
const encode = (p) => p.split('/').map(encodeURIComponent).join('/');
const fold = (s) => s.toLocaleLowerCase('tr').replaceAll('ı', 'i').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

// Listede asıl dosya yerine gösterilen küçük önizleme. Bulunamazsa asıl görsel yüklenir.
const thumbKey = (key) => `yukleme/kucuk/${key.replaceAll('/', '-')}.webp`;
const publicUrl = (url, key) => `${url}/storage/v1/object/public/katalog/${encode(key)}`;
const withLinks = (url, r) => ({ ...r, href: publicUrl(url, r.storage_key), thumb: publicUrl(url, thumbKey(r.storage_key)) });

async function makeThumb(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 360 / Math.max(bitmap.width, bitmap.height));
  const canvas = el('canvas', { width: Math.max(1, Math.round(bitmap.width * scale)), height: Math.max(1, Math.round(bitmap.height * scale)) });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('önizleme'))), 'image/webp', 0.8));
}

async function load({ url, key }) {
  if (url && key) {
    try {
      const rows = await getJson(`${url}/rest/v1/products?select=title,category,kind,size,storage_key&order=created_at.desc,title`, { headers: { apikey: key }, signal: AbortSignal.timeout(8000) });
      if (rows.length) return rows.map((r) => withLinks(url, r));
    } catch (e) { console.warn('Supabase okunamadı, yerel liste kullanılıyor.', e); }
  }
  return (await getJson('catalog.json')).map((r) => ({ ...r, href: new URL(encode(r.path), document.baseURI).href }));
}

async function copy(button, href, label = 'Linki kopyala') {
  try {
    await navigator.clipboard.writeText(href);
    button.textContent = 'Kopyalandı';
    setTimeout(() => { button.textContent = label; }, 1600);
  } catch { prompt('Linki kopyalayın:', href); }
}

function card(item) {
  const img = item.kind === 'pdf' ? 'PDF' : el('img', { loading: 'lazy', decoding: 'async', alt: '', src: item.thumb ?? item.href });
  if (item.thumb && img.tagName) img.onerror = () => { img.onerror = null; img.src = item.href; };
  const text = el('button', { type: 'button', className: 'copy', textContent: 'Linki kopyala' });
  const pic = el('button', { type: 'button', className: 'pic', title: 'Linki kopyala', ariaLabel: `${item.title}: linki kopyala` }, img);
  pic.onclick = text.onclick = () => copy(text, item.href);
  const size = item.size < 1e6 ? `${Math.ceil(item.size / 1e3)} KB` : `${(item.size / 1e6).toLocaleString('tr', { maximumFractionDigits: 1 })} MB`;
  const type = item.storage_key.split('.').pop().toUpperCase().replace('JPEG', 'JPG');
  return el('li', {}, pic, el('h2', { textContent: item.title, title: item.title }), el('p', { className: 'meta', textContent: `${type}, ${size}` }),
    el('div', { className: 'actions' }, text, el('a', { className: 'open', href: item.href, target: '_blank', rel: 'noopener', textContent: 'Aç' })));
}

let items = [];
let active = 'Tümü';
function render() {
  const words = fold($('q').value).split(/\s+/).filter(Boolean);
  const found = items.filter((i) => (active === 'Tümü' || i.category === active) && words.every((w) => fold(i.title).includes(w)));
  $('grid').replaceChildren(...found.map(card));
  $('status').textContent = found.length ? `${found.length} dosya. Linki kopyalamak için görsele tıklayın.` : 'Sonuç bulunamadı. Başka bir ad veya kategori deneyin.';
  $('cats').replaceChildren(...['Tümü', ...new Set(items.map((i) => i.category))].map((name) => {
    const b = el('button', { type: 'button', textContent: name, ariaPressed: String(name === active) });
    b.onclick = () => { active = name; render(); };
    return b;
  }));
}

const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf' };
const MAX = 20 * 1024 * 1024;

function setupUpload(config) {
  const api = createClient(config);
  const [login, upload] = [$('login'), $('upload')];
  const say = (dialog, text) => { dialog.querySelector('.msg').textContent = text; };
  const show = () => { const d = api.signedIn() ? upload : login; say(d, ''); d.showModal(); };
  $('open-upload').hidden = false;
  $('open-upload').onclick = show;
  document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
  $('logout').onclick = () => { api.signOut(); upload.close(); };

  $('login-form').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const button = form.querySelector('.primary');
    button.disabled = true;
    try {
      await api.signIn(form.email.value, form.password.value);
      form.reset(); login.close(); show();
    } catch (err) { say(login, err.status === 400 ? 'E-posta veya şifre yanlış.' : 'Giriş yapılamadı. Biraz sonra yeniden deneyin.'); }
    button.disabled = false;
  };

  const drop = document.querySelector('.drop');
  for (const type of ['dragover', 'dragleave', 'drop']) drop.addEventListener(type, (e) => {
    e.preventDefault();
    drop.classList.toggle('over', type === 'dragover');
    if (type === 'drop') $('files').files = e.dataTransfer.files;
  });

  async function uploadOne(file) {
    const dot = file.name.lastIndexOf('.');
    const ext = file.name.slice(dot + 1).toLowerCase();
    if (!TYPES[ext]) throw new Error('bu dosya türü desteklenmiyor');
    if (file.size > MAX) throw new Error('20 MB sınırını aşıyor');
    const title = file.name.slice(0, dot).replace(/[_\s]+/g, ' ').trim() || 'Adsız';
    const id = crypto.randomUUID().slice(0, 8);
    const storage_key = `yukleme/${slug(title).slice(0, 80) || 'dosya'}-${id}.${ext}`;
    const row = { path: storage_key, title, category: $('category').value, kind: ext === 'pdf' ? 'pdf' : 'image', size: file.size, storage_key };
    await api.upload(storage_key, file, TYPES[ext]);
    if (row.kind === 'image') {
      // Önizleme yalnızca hız içindir; oluşturulamazsa yükleme yine tamamlanır.
      try { const thumb = await makeThumb(file); await api.upload(thumbKey(storage_key), thumb, thumb.type); } catch (e) { console.warn(e); }
    }
    await api.insert(row);
    return withLinks(config.url, row);
  }

  $('upload-form').onsubmit = async (e) => {
    e.preventDefault();
    const files = [...$('files').files];
    const button = e.target.querySelector('.primary');
    const links = [];
    const errors = [];
    button.disabled = true;
    for (const [i, file] of files.entries()) {
      say(upload, `Yükleniyor: ${i + 1} / ${files.length}`);
      try {
        const item = await uploadOne(file);
        items.unshift(item);
        links.push(item.href);
      } catch (err) {
        if (err.status === 'signed-out') { button.disabled = false; upload.close(); show(); say(login, 'Oturum süresi doldu. Yeniden giriş yapın.'); break; }
        errors.push(`${file.name}: ${err.status === 403 ? 'bu hesabın yükleme yetkisi yok' : err.status ? 'yüklenemedi, yeniden deneyin' : err.message}`);
      }
    }
    button.disabled = false;
    if (links.length) { $('links').value = links.join('\n'); $('links-box').hidden = $('copy-links').hidden = false; render(); }
    if (!errors.length && links.length) $('files').value = '';
    say(upload, [links.length && `${links.length} dosya yüklendi.`, ...errors].filter(Boolean).join('\n'));
  };
  $('copy-links').onclick = (e) => copy(e.currentTarget, $('links').value, 'Linkleri kopyala');
}

try {
  const config = await getJson('config.json');
  items = await load(config);
  $('q').oninput = render;
  render();
  if (config.url && config.key) setupUpload(config);
} catch (e) {
  console.error(e);
  $('status').textContent = 'Kütüphane yüklenemedi. Sayfayı yenileyin.';
}
