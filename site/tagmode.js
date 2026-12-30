import { $, el, pool } from './dom.js';
import { groupItems } from './group.js';
import { slug } from './slug.js';
import { knownTags, parseSheet, parseTags, tagsOf, toCsv, toggleTags } from './tags.js';

// Etiketleme modu: seçilen etiketler, tıklanan ürünlere yapıştırılır.
export function createTagMode({ api, getItems, render, picture, productUrl, onSignedOut, reload }) {
  let brush = [];
  let extra = []; // henüz hiçbir üründe kullanılmamış yeni etiketler
  const saves = new Map(); // ürün başına sıralı kayıt
  const note = (text) => { $('mode-note').textContent = text; };
  const known = () => [...new Set([...knownTags(getItems()), ...extra])];

  function drawTags() {
    // Artikel kodları da etiket olduğundan yalnızca en çok kullanılanlar ve seçilenler gösterilir.
    const visible = [...new Set([...known().slice(0, 60), ...extra, ...brush])];
    $('mode-tags').replaceChildren(...visible.map((tag) => {
      const on = brush.includes(tag);
      const b = el('button', { type: 'button', textContent: tag, ariaPressed: String(on), draggable: true });
      b.onclick = () => { brush = on ? brush.filter((t) => t !== tag) : [...brush, tag]; drawTags(); };
      b.ondragstart = (e) => { e.dataTransfer.setData('text/plain', tag); e.dataTransfer.effectAllowed = 'copy'; };
      return b;
    }));
    note(brush.length ? `Seçili: ${brush.join(', ')}. Yapıştırmak için ürüne tıklayın, kaldırmak için yeniden tıklayın.` : 'Etiket seçip ürünlere tıklayın veya etiketi ürünün üzerine sürükleyin.');
  }

  function save(members, tags) {
    const id = members[0].storage_key;
    for (const i of members) i.tags = tags;
    const job = (saves.get(id) ?? Promise.resolve()).then(() => api.update(members.map((i) => i.storage_key), { tags }));
    saves.set(id, job.catch(() => {}));
    return job;
  }
  async function failed(err) {
    if (err.status === 'signed-out') { mode.on = false; render(); onSignedOut(); return; }
    await reload().catch(() => {});
    render();
    note(err.status === 403 ? 'Bu hesabın etiketleme yetkisi yok.' : 'Kaydedilemedi. İnternet bağlantınızı kontrol edip yeniden deneyin.');
  }

  function card(title, members) {
    const tags = tagsOf(members);
    const paste = (next) => { save(members, next).catch(failed); const fresh = card(title, members); li.replaceWith(fresh); fresh.firstChild.focus({ preventScroll: true }); drawTags(); };
    const pic = el('button', { type: 'button', className: 'pic', ariaLabel: `${title}: seçili etiketleri yapıştır` }, picture(members[0]));
    pic.onclick = () => { if (brush.length) paste(toggleTags(tags, brush)); else note('Önce yukarıdan bir etiket seçin.'); };
    const li = el('li', { className: members.length > 1 ? 'group' : '' }, pic, el('h2', { textContent: title, title }),
      el('p', { className: 'card-tags', textContent: tags.join(', ') || 'Etiketsiz' }));
    li.ondragover = (e) => { e.preventDefault(); li.classList.add('over'); };
    li.ondragleave = () => li.classList.remove('over');
    li.ondrop = (e) => {
      e.preventDefault(); li.classList.remove('over');
      const tag = e.dataTransfer.getData('text/plain');
      if (known().includes(tag) && !tags.includes(tag)) paste(toggleTags(tags, [tag]));
    };
    return li;
  }

  const mode = {
    on: false,
    card,
    shows: (members) => !$('only-untagged').checked || members.some((i) => !i.tags?.length),
    draw() {
      $('tag-mode').hidden = !api.signedIn();
      if (!api.signedIn()) mode.on = false;
      $('tag-mode').ariaPressed = String(mode.on);
      $('tag-mode').textContent = mode.on ? 'Etiketlemeyi bitir' : 'Etiketleme modu';
      $('mode-bar').hidden = !mode.on;
      if (mode.on) drawTags();
    },
  };
  $('tag-mode').onclick = () => { mode.on = !mode.on; brush = []; $('only-untagged').checked = false; render(); };
  $('only-untagged').onchange = render;
  $('new-tag').onsubmit = (e) => {
    e.preventDefault();
    const added = parseTags(e.target.tag.value, known());
    extra = [...new Set([...extra, ...added])];
    brush = [...new Set([...brush, ...added])];
    e.target.reset(); drawTags();
  };

  $('open-sheet').onclick = () => { $('sheet-dialog').querySelector('.msg').textContent = ''; $('sheet-dialog').showModal(); };
  $('sheet-form').onsubmit = async (e) => {
    e.preventDefault();
    const button = e.target.querySelector('.primary');
    const say = (t) => { e.target.querySelector('.msg').textContent = t; };
    const groups = new Map(groupItems(getItems()).map((g) => [g.key, g.items]));
    const singles = new Map(getItems().map((i) => [slug(i.title), [i]]));
    const missing = [];
    const jobs = new Map();
    for (const { code, tags } of parseSheet($('sheet').value, known())) {
      const members = groups.get(slug(code)) ?? singles.get(slug(code));
      if (members) jobs.set(members, [...(jobs.get(members) ?? []), ...tags]); else missing.push(code);
    }
    if (!jobs.size && !missing.length) { say('Etiketli satır bulunamadı. Kod ve etiket sütunlarını birlikte kopyalayın.'); return; }
    button.disabled = true;
    let done = 0;
    let error;
    await pool([...jobs], 4, async ([members, tags]) => {
      if (error) return;
      try { await save(members, [...new Set([...tagsOf(members), ...tags])].slice(0, 30)); say(`Etiketleniyor: ${++done} / ${jobs.size}`); } catch (err) { error = err; }
    });
    button.disabled = false;
    if (error) { $('sheet-dialog').close(); await failed(error); return; }
    if (!missing.length) $('sheet').value = '';
    say([`${done} ürün etiketlendi.`, missing.length && `Bulunamayan kodlar: ${missing.join(', ')}`].filter(Boolean).join('\n'));
    render();
  };

  $('download-list').onclick = () => {
    const rows = groupItems(getItems()).flatMap((g) => g.items.map((i) => [g.title, i.title, (i.tags ?? []).join(', '), i.href, productUrl(g.key)]));
    const url = URL.createObjectURL(new Blob([toCsv([['Kod', 'Dosya', 'Etiketler', 'Görsel linki', 'Ürün linki'], ...rows])], { type: 'text/csv' }));
    el('a', { href: url, download: 'maltak-linkler.csv' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return mode;
}
