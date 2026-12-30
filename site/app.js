import { $, el, pool } from './dom.js';
import { groupItems } from './group.js';
import { slug } from './slug.js';
import { createClient } from './supabase.js';
import { createTagMode } from './tagmode.js';
import { allTags, knownTags, matches, parseTags } from './tags.js';

const getJson = async (url, options) => {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
};
const encode = (p) => p.split('/').map(encodeURIComponent).join('/');

// Listede asıl dosya yerine gösterilen küçük önizleme. Bulunamazsa asıl görsel yüklenir.
const thumbKey = (key) => `yukleme/kucuk/${key.replaceAll('/', '-')}.webp`;
const publicUrl = (url, key) => `${url}/storage/v1/object/public/katalog/${encode(key)}`;
const withLinks = (url, r) => ({ ...r, href: publicUrl(url, r.storage_key), thumb: publicUrl(url, thumbKey(r.storage_key)) + (r.updated_at ? `?v=${Date.parse(r.updated_at)}` : '') });

async function makeThumb(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 360 / Math.max(bitmap.width, bitmap.height));
  const canvas = el('canvas', { width: Math.max(1, Math.round(bitmap.width * scale)), height: Math.max(1, Math.round(bitmap.height * scale)) });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('önizleme'))), 'image/webp', 0.8));
}

async function convert(file, type, quality) {
  const bitmap = await createImageBitmap(file);
  const canvas = el('canvas', { width: bitmap.width, height: bitmap.height });
  const ctx = canvas.getContext('2d');
  if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(bitmap, 0, 0);
  const blob = await new Promise((r) => canvas.toBlob(r, type, quality));
  if (blob?.type !== type) throw new Error('Fotoğraf dönüştürülemedi. Aynı türde bir dosya seçin.');
  return blob;
}

// Yeni fotoğrafı eski linkin uzantısına uygun biçime getirir.
async function matchFormat(file, key) {
  const want = TYPES[key.split('.').pop()];
  const have = TYPES[file.name.split('.').pop().toLowerCase()];
  if (have === want) return file;
  if (!have) throw new Error('Bu dosya türü desteklenmiyor. PNG, JPG veya WebP seçin.');
  if (want === 'image/gif') throw new Error('Bu linkin dosyası GIF. Yerine GIF seçin.');
  return convert(file, want, 0.92);
}

// PNG'yi WebP'ye çevirir. Tarayıcı çeviremezse veya kazanç yoksa null döner, asıl dosya yüklenir.
async function smaller(file) {
  try {
    const webp = await convert(file, 'image/webp', 0.9);
    return webp.size < file.size ? webp : null;
  } catch (e) { console.warn(e); return null; }
}

const PAGE = 1000;
async function load({ url, key }) {
  // Sunucu tek istekte en fazla 1000 kayıt verir; toplam sayı ilk yanıttan öğrenilip kalan sayfalar birlikte istenir.
  const page = async (offset) => {
    const res = await fetch(`${url}/rest/v1/products?select=title,category,kind,size,storage_key,tags,updated_at&order=created_at.desc,storage_key&limit=${PAGE}&offset=${offset}`, { headers: { apikey: key, Prefer: 'count=exact' }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`products: ${res.status}`);
    return { rows: await res.json(), total: Number(res.headers.get('content-range')?.split('/')[1]) || 0 };
  };
  const first = await page(0);
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(first.total / PAGE) - 1) }, (_, i) => page((i + 1) * PAGE)));
  return [first, ...rest].flatMap((p) => p.rows).map((r) => withLinks(url, r));
}

async function copy(button, href, label = 'Linki kopyala') {
  try {
    await navigator.clipboard.writeText(href);
    button.textContent = 'Kopyalandı';
    setTimeout(() => { button.textContent = label; }, 1600);
  } catch { prompt('Linki kopyalayın:', href); }
}

const picture = (item) => {
  const img = el('img', { loading: 'lazy', decoding: 'async', alt: '', src: item.thumb ?? item.href });
  if (item.thumb) img.onerror = () => { img.onerror = null; img.src = item.href; };
  return img;
};

// Giriş yapan kullanıcıya görünen etiket düzenleme düğmesi.
let api = null;
let editTags = () => {};
let mode = { on: false, draw() {} };
function meta(text, title, members) {
  const p = el('p', { className: 'meta' }, el('span', { textContent: text }));
  if (api?.signedIn()) p.append(el('button', { type: 'button', className: 'copy', textContent: members.length > 1 ? 'Etiketle' : 'Düzenle', ariaLabel: `${title}: düzenle`, onclick: () => editTags(title, members) }));
  return p;
}

function card(item) {
  const text = el('button', { type: 'button', className: 'copy', textContent: 'Linki kopyala' });
  const pic = el('button', { type: 'button', className: 'pic', title: 'Linki kopyala', ariaLabel: `${item.title}: linki kopyala` }, picture(item));
  pic.onclick = text.onclick = () => copy(text, item.href);
  const size = item.size < 1e6 ? `${Math.ceil(item.size / 1e3)} KB` : `${(item.size / 1e6).toLocaleString('tr', { maximumFractionDigits: 1 })} MB`;
  const type = item.storage_key.split('.').pop().toUpperCase().replace('JPEG', 'JPG');
  return el('li', {}, pic, el('h2', { textContent: item.title, title: item.title }), meta(`${type}, ${size}`, item.title, [item]),
    el('div', { className: 'actions' }, text, el('a', { className: 'open', href: item.href, target: '_blank', rel: 'noopener', textContent: 'Aç' })));
}

const productUrl = (key) => { const u = new URL(location.pathname, location.origin); u.searchParams.set('urun', key); return u.href; };
function go(url) { history.pushState(null, '', url); render(); scrollTo(0, 0); }
// Yeni sekmede açma (Ctrl/orta tık) tarayıcıya bırakılır.
const onGo = (url) => (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go(url); };

function groupCard(group) {
  const url = productUrl(group.key);
  const text = el('button', { type: 'button', className: 'copy', textContent: 'Ürün linki' });
  text.onclick = () => copy(text, url, 'Ürün linki');
  const count = `${group.items.length} dosya`;
  return el('li', { className: 'group' }, el('a', { className: 'pic', href: url, ariaLabel: `${group.title}, ${count}: aç`, onclick: onGo(url) }, picture(group.items[0])),
    el('h2', { textContent: group.title, title: group.title }), meta(count, group.title, group.items),
    el('div', { className: 'actions' }, text, el('a', { className: 'open', href: url, textContent: 'Aç', onclick: onGo(url) })));
}

const SITE = document.title;
let items = [];
let active = 'Tümü';
let shown = []; // ekrandaki fotoğraflar; Excel'e bunlar aktarılır
function list(next) { shown = next; $('excel').hidden = !next.length; }

// Kartlar ekrana yaklaştıkça eklenir; binlerce ürün aynı anda çizilmez.
const STEP = 120;
let waiting = [];
const more = new IntersectionObserver((seen) => { if (seen.at(-1).isIntersecting) addCards(); }, { rootMargin: '1500px' });
function addCards() {
  $('grid').append(...waiting.splice(0, STEP).map((make) => make()));
  more.disconnect();
  if (waiting.length) more.observe($('more'));
}
function draw(cards) { waiting = cards; $('grid').replaceChildren(); addCards(); }

function render() {
  mode.draw();
  const groups = groupItems(items);
  const key = new URLSearchParams(location.search).get('urun');
  $('product').hidden = !key;
  $('browse').hidden = Boolean(key);
  if (key) {
    const group = groups.find((g) => g.key === key);
    document.title = group ? `${group.title} | ${SITE}` : SITE;
    $('product-title').textContent = group?.title ?? 'Ürün bulunamadı';
    $('copy-product').hidden = $('copy-all').hidden = !group;
    $('copy-product').onclick = (e) => copy(e.currentTarget, productUrl(key), 'Ürün linkini kopyala');
    $('copy-all').onclick = (e) => copy(e.currentTarget, group.items.map((i) => i.href).join('\n'), 'Tüm görsel linklerini kopyala');
    list(group?.items ?? []);
    draw(shown.map((i) => () => (mode.on ? mode.card(i.title, [i]) : card(i))));
    $('status').textContent = group ? `${group.items.length} dosya.${mode.on ? '' : ' Linki kopyalamak için görsele tıklayın.'}` : 'Bu linkteki ürün kaldırılmış veya adı değişmiş olabilir.';
    return;
  }
  document.title = SITE;
  const found = groups.filter((g) => (active === 'Tümü' || g.items.some((i) => i.category === active)) && matches(g.items, $('q').value) && (!mode.on || mode.shows(g.items)));
  list(found.flatMap((g) => g.items));
  draw(found.map((g) => () => (mode.on ? mode.card(g.title, g.items) : g.items.length > 1 ? groupCard(g) : card(g.items[0]))));
  $('status').textContent = found.length ? `${found.length.toLocaleString('tr')} ürün.${mode.on ? '' : ' Linki kopyalamak için görsele tıklayın.'}` : items.length ? 'Sonuç bulunamadı. Başka bir ad veya kategori deneyin.' : 'Kütüphane boş. Görsel yükle ile ilk fotoğrafı ekleyin.';
  $('tags').hidden = mode.on;
  $('tags').replaceChildren(...allTags(items).slice(0, 15).map((tag) => {
    const on = $('q').value === tag;
    return el('button', { type: 'button', textContent: tag, ariaPressed: String(on), onclick: () => { $('q').value = on ? '' : tag; render(); } });
  }));
  $('cats').replaceChildren(...(items.length ? ['Tümü', ...new Set(items.map((i) => i.category))] : []).map((name) => {
    const b = el('button', { type: 'button', textContent: name, ariaPressed: String(name === active) });
    b.onclick = () => { active = name; render(); };
    return b;
  }));
}

async function downloadExcel(e) {
  const button = e.currentTarget;
  const label = button.textContent;
  const rows = [...shown];
  if (rows.length > 500 && !confirm(`${rows.length.toLocaleString('tr')} fotoğraf indirilecek, uzun sürebilir. Önce arama yaparak veya kategori seçerek daraltabilirsiniz. Yine de devam edilsin mi?`)) return;
  button.disabled = true;
  let missing = 0;
  try {
    const { toJpeg, toXlsx } = await import('./xlsx.js');
    let done = 0;
    await pool(rows, 6, async (item, i) => {
      const image = await toJpeg([item.thumb, item.href]);
      if (!image) missing++;
      rows[i] = { ...item, image };
      button.textContent = `Hazırlanıyor: ${++done} / ${rows.length}`;
    });
    const url = URL.createObjectURL(toXlsx(rows));
    el('a', { href: url, download: 'maltak-gorseller.xlsx' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    if (missing) alert(`${missing} fotoğraf indirilemedi, Excel'de yeri boş kaldı. Linkleri listede duruyor.`);
  } catch (err) {
    console.error(err);
    alert('Excel hazırlanamadı. Sayfayı yenileyip yeniden deneyin.');
  }
  button.textContent = label;
  button.disabled = false;
}

// Kayıtlı etiketleri tıklanabilir öneri olarak gösterir.
function suggest(input, box) {
  const draw = () => {
    const chosen = parseTags(input.value, knownTags(items));
    box.replaceChildren(...knownTags(items).slice(0, 30).map((tag) => {
      const on = chosen.includes(tag);
      return el('button', { type: 'button', textContent: tag, ariaPressed: String(on), onclick: () => { input.value = (on ? chosen.filter((t) => t !== tag) : [...chosen, tag]).join(', '); draw(); } });
    }));
  };
  input.oninput = draw;
  draw();
}

const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const MAX = 20 * 1024 * 1024;

function setupUpload(config) {
  api = createClient(config);
  const [login, upload] = [$('login'), $('upload')];
  const say = (dialog, text) => { dialog.querySelector('.msg').textContent = text; };
  const show = () => { const d = api.signedIn() ? upload : login; say(d, ''); suggest($('upload-tags'), $('upload-suggest')); d.showModal(); };
  mode = createTagMode({
    api, render, picture, productUrl, getItems: () => items,
    reload: async () => { items = await load(config); },
    onSignedOut: () => { show(); say(login, 'Oturum süresi doldu. Yeniden giriş yapın.'); },
  });
  render();
  $('open-upload').hidden = false;
  $('open-upload').onclick = show;
  document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
  $('logout').onclick = () => { api.signOut(); upload.close(); render(); };

  const dialog = $('tag-dialog');
  editTags = (title, members) => {
    const single = members.length === 1 ? members[0] : null;
    $('tag-title').textContent = single ? 'Düzenle' : title;
    $('single-fields').hidden = !single;
    $('edit-name').value = title;
    $('edit-name').disabled = !single;
    $('edit-file').value = '';
    $('edit-tags').value = [...new Set(members.flatMap((i) => i.tags ?? []))].join(', ');
    say(dialog, '');
    suggest($('edit-tags'), $('edit-suggest'));
    dialog.showModal();
    $('tag-form').onsubmit = async (e) => {
      e.preventDefault();
      const button = e.target.querySelector('.primary');
      const tags = parseTags($('edit-tags').value, knownTags(items));
      button.disabled = true;
      try {
        const changes = { tags };
        if (single) {
          changes.title = $('edit-name').value.trim().replace(/\s+/g, ' ');
          if (!changes.title) throw new Error('Ad boş olamaz.');
          const [file] = $('edit-file').files;
          if (file) {
            const photo = await matchFormat(file, single.storage_key);
            if (photo.size > MAX) throw new Error('Dosya 20 MB sınırını aşıyor.');
            say(dialog, 'Fotoğraf yükleniyor…');
            await api.upload(single.storage_key, photo, TYPES[single.storage_key.split('.').pop()], { replace: true });
            Object.assign(changes, { size: photo.size, updated_at: new Date().toISOString() });
            await api.uploadThumb(thumbKey(single.storage_key), await makeThumb(photo));
          }
        }
        await api.update(members.map((i) => i.storage_key), changes);
        for (const i of members) Object.assign(i, withLinks(config.url, { ...i, ...changes }));
        dialog.close(); render();
      } catch (err) {
        if (err.status === 'signed-out') { dialog.close(); render(); show(); say(login, 'Oturum süresi doldu. Yeniden giriş yapın.'); }
        else say(dialog, err.status === 403 ? 'Bu hesabın düzenleme yetkisi yok.' : err.status || err instanceof TypeError ? 'Kaydedilemedi. Yeniden deneyin.' : err.message);
      }
      button.disabled = false;
    };
  };

  $('login-form').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const button = form.querySelector('.primary');
    button.disabled = true;
    try {
      await api.signIn(form.email.value, form.password.value);
      form.reset(); login.close(); render(); show();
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
    const original = file;
    let ext = file.name.slice(dot + 1).toLowerCase();
    if (!TYPES[ext]) throw new Error('bu dosya türü desteklenmiyor');
    const webp = ext === 'png' && !$('keep-original').checked && await smaller(file);
    if (webp) { file = webp; ext = 'webp'; }
    if (file.size > MAX) throw new Error('20 MB sınırını aşıyor');
    const title = original.name.slice(0, dot).replace(/[_\s]+/g, ' ').trim() || 'Adsız';
    const id = crypto.randomUUID().slice(0, 8);
    const storage_key = `yukleme/${slug(title).slice(0, 80) || 'dosya'}-${id}.${ext}`;
    const row = { path: storage_key, title, category: $('category').value, kind: 'image', size: file.size, storage_key, tags: parseTags($('upload-tags').value, knownTags(items)) };
    await api.upload(storage_key, file, TYPES[ext]);
    // Önizleme yalnızca hız içindir; oluşturulamazsa yükleme yine tamamlanır.
    try { await api.uploadThumb(thumbKey(storage_key), await makeThumb(file)); } catch (e) { console.warn(e); }
    await api.insert(row);
    return withLinks(config.url, row);
  }

  $('upload-form').onsubmit = async (e) => {
    e.preventDefault();
    const files = [...$('files').files];
    const button = e.target.querySelector('.primary');
    const uploaded = [];
    const errors = [];
    let done = 0;
    let signedOut = false;
    button.disabled = true;
    say(upload, `Yükleniyor: 0 / ${files.length}`);
    await pool(files, 4, async (file, i) => {
      if (signedOut) return;
      try { uploaded[i] = await uploadOne(file); }
      catch (err) {
        if (err.status === 'signed-out') { signedOut = true; return; }
        errors.push(`${file.name}: ${err.status === 403 ? 'bu hesabın yükleme yetkisi yok' : err.status ? 'yüklenemedi, yeniden deneyin' : err.message}`);
      }
      say(upload, `Yükleniyor: ${++done} / ${files.length}`);
    });
    const added = uploaded.filter(Boolean);
    const links = added.map((i) => i.href);
    items.unshift(...added);
    if (signedOut) errors.push('Oturum süresi doldu. Kapatıp yeniden giriş yapın ve kalan dosyaları yükleyin.');
    button.disabled = false;
    if (links.length) { $('links').value = links.join('\n'); $('links-box').hidden = $('copy-links').hidden = false; render(); }
    if (!errors.length && links.length) $('files').value = $('upload-tags').value = '';
    suggest($('upload-tags'), $('upload-suggest'));
    say(upload, [links.length && `${links.length} dosya yüklendi.`, ...errors].filter(Boolean).join('\n'));
  };
  $('copy-links').onclick = (e) => copy(e.currentTarget, $('links').value, 'Linkleri kopyala');
}

try {
  const config = await getJson('config.json');
  items = await load(config);
  let typing;
  $('q').oninput = () => { clearTimeout(typing); typing = setTimeout(render, 120); };
  $('excel').onclick = downloadExcel;
  $('back').onclick = onGo(location.pathname);
  addEventListener('popstate', render);
  render();
  if (config.url && config.key) setupUpload(config);
} catch (e) {
  console.error(e);
  $('status').textContent = 'Kütüphane yüklenemedi. Sayfayı yenileyin.';
}
