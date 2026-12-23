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

async function load({ url, key }) {
  if (url && key) {
    try {
      const rows = await getJson(`${url}/rest/v1/products?select=title,category,kind,size,storage_key&order=created_at.desc,title`, { headers: { apikey: key }, signal: AbortSignal.timeout(8000) });
      if (rows.length) return rows.map((r) => ({ ...r, href: `${url}/storage/v1/object/public/katalog/${encode(r.storage_key)}` }));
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
  const link = { href: item.href, target: '_blank', rel: 'noopener' };
  const pic = el('a', { ...link, className: 'pic', ariaLabel: `${item.title} dosyasını aç` },
    item.kind === 'pdf' ? 'PDF' : el('img', { loading: 'lazy', alt: item.title, src: item.href }));
  const btn = el('button', { type: 'button', className: 'copy', textContent: 'Linki kopyala' });
  btn.onclick = () => copy(btn, item.href);
  const size = item.size < 1e6 ? `${Math.ceil(item.size / 1e3)} KB` : `${(item.size / 1e6).toLocaleString('tr', { maximumFractionDigits: 1 })} MB`;
  const type = item.storage_key.split('.').pop().toUpperCase().replace('JPEG', 'JPG');
  return el('li', {}, pic, el('div', { className: 'body' },
    el('h2', { textContent: item.title, title: item.title }), el('p', { className: 'meta', textContent: `${item.category}, ${type}, ${size}` }),
    el('div', { className: 'actions' }, btn, el('a', { ...link, className: 'open', textContent: 'Aç' }))));
}

let items = [];
let active = 'Tümü';
function render() {
  const words = fold($('q').value).split(/\s+/).filter(Boolean);
  const found = items.filter((i) => (active === 'Tümü' || i.category === active) && words.every((w) => fold(i.title).includes(w)));
  $('grid').replaceChildren(...found.map(card));
  $('status').textContent = found.length ? `${found.length} dosya` : 'Sonuç bulunamadı. Başka bir ad veya kategori deneyin.';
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
    await api.insert(row);
    return { ...row, href: `${config.url}/storage/v1/object/public/katalog/${storage_key}` };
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
  $('status').textContent = 'Katalog yüklenemedi. Sayfayı yenileyin.';
}
