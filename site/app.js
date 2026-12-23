const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const getJson = async (url, options) => {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
};
const encode = (p) => p.split('/').map(encodeURIComponent).join('/');
const fold = (s) => s.toLocaleLowerCase('tr').replaceAll('ı', 'i').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

async function load() {
  const { url, key } = await getJson('config.json');
  if (url && key) {
    try {
      const rows = await getJson(`${url}/rest/v1/products?select=title,category,kind,size,storage_key&order=title`, { headers: { apikey: key }, signal: AbortSignal.timeout(8000) });
      if (rows.length) return rows.map((r) => ({ ...r, href: `${url}/storage/v1/object/public/katalog/${encode(r.storage_key)}` }));
    } catch (e) { console.warn('Supabase okunamadı, yerel liste kullanılıyor.', e); }
  }
  return (await getJson('catalog.json')).map((r) => ({ ...r, href: new URL(encode(r.path), document.baseURI).href }));
}

async function copy(button, href) {
  try {
    await navigator.clipboard.writeText(href);
    button.textContent = 'Kopyalandı';
    setTimeout(() => { button.textContent = 'Linki kopyala'; }, 1600);
  } catch { prompt('Linki kopyalayın:', href); }
}

function card(item) {
  const link = { href: item.href, target: '_blank', rel: 'noopener' };
  const pic = el('a', { ...link, className: 'pic', ariaLabel: `${item.title} dosyasını aç` },
    item.kind === 'pdf' ? 'PDF' : el('img', { loading: 'lazy', alt: item.title, src: item.href }));
  const btn = el('button', { type: 'button', className: 'copy', textContent: 'Linki kopyala' });
  btn.onclick = () => copy(btn, item.href);
  const size = item.size < 1e6 ? `${Math.ceil(item.size / 1e3)} KB` : `${(item.size / 1e6).toLocaleString('tr', { maximumFractionDigits: 1 })} MB`;
  return el('li', {}, pic, el('div', { className: 'body' },
    el('h2', { textContent: item.title }), el('p', { className: 'meta', textContent: `${item.category}, ${size}` }),
    el('div', { className: 'actions' }, btn, el('a', { ...link, className: 'open', textContent: 'Aç' }))));
}

try {
  const items = await load();
  let active = 'Tümü';
  const render = () => {
    const words = fold($('q').value).split(/\s+/).filter(Boolean);
    const found = items.filter((i) => (active === 'Tümü' || i.category === active) && words.every((w) => fold(i.title).includes(w)));
    $('grid').replaceChildren(...found.map(card));
    $('status').textContent = found.length ? `${found.length} dosya` : 'Sonuç bulunamadı. Başka bir ad veya kategori deneyin.';
    for (const b of $('cats').children) b.ariaPressed = String(b.textContent === active);
  };
  for (const name of ['Tümü', ...new Set(items.map((i) => i.category))]) {
    const b = el('button', { type: 'button', textContent: name });
    b.onclick = () => { active = name; render(); };
    $('cats').append(b);
  }
  $('q').oninput = render;
  render();
} catch (e) {
  console.error(e);
  $('status').textContent = 'Katalog yüklenemedi. Sayfayı yenileyin.';
}
