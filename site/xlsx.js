// Fotoğraflı Excel dosyası (.xlsx) üretir. Dosya, içinde XML'ler bulunan sıkıştırılmamış bir zip'tir.
const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const OPEN = 'http://schemas.openxmlformats.org';
const REL = `${OPEN}/officeDocument/2006/relationships`;
const rels = (list) => `${HEAD}<Relationships xmlns="${OPEN}/package/2006/relationships">${list.map(([id, type, target, mode]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${xml(target)}"${mode ? ` TargetMode="${mode}"` : ''}/>`).join('')}</Relationships>`;

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of files) {
    const path = new TextEncoder().encode(name);
    const data = typeof content === 'string' ? new TextEncoder().encode(content) : content;
    // Sürüm 2.0, UTF-8 adlar, sıkıştırma yok, sabit tarih (1 Ocak 1980).
    const info = new DataView(new ArrayBuffer(26));
    [[0, 20], [2, 0x800], [8, 0x21], [22, path.length]].forEach(([at, v]) => info.setUint16(at, v, true));
    [[10, crc32(data)], [14, data.length], [18, data.length]].forEach(([at, v]) => info.setUint32(at, v, true));
    const tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, offset, true);
    parts.push(Uint8Array.of(0x50, 0x4b, 3, 4), new Uint8Array(info.buffer), path, data);
    central.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), new Uint8Array(info.buffer), new Uint8Array(tail.buffer), path);
    offset += 30 + path.length + data.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, central.reduce((n, p) => n + p.length, 0), true);
  end.setUint32(16, offset, true);
  return [...parts, ...central, new Uint8Array(end.buffer)];
}

const BOX = { width: 150, height: 112 };
// rows: [{ title, tags, href, image: { bytes, width, height } | null }], image.bytes JPEG olmalıdır.
export function toXlsx(rows) {
  const text = (ref, value, style) => `<c r="${ref}" s="${style}" t="inlineStr"><is><t>${xml(value)}</t></is></c>`;
  const lines = rows.map((r, i) => `<row r="${i + 2}" ht="90" customHeight="1">${text(`B${i + 2}`, r.title, 2)}${text(`C${i + 2}`, (r.tags ?? []).join(', '), 2)}${text(`D${i + 2}`, r.href, 3)}</row>`);
  const pictures = rows.map((r, row) => ({ ...r.image, row, title: r.title })).filter((p) => p.bytes);
  const anchors = pictures.map(({ row, title, width, height }, i) => {
    const scale = Math.min(BOX.width / width, BOX.height / height);
    const [w, h] = [width * scale, height * scale].map((n) => Math.max(1, Math.round(n)));
    const at = (n) => Math.round(n * 9525); // piksel -> Excel birimi
    return `<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>${at(4 + (BOX.width - w) / 2)}</xdr:colOff><xdr:row>${row + 1}</xdr:row><xdr:rowOff>${at(4 + (BOX.height - h) / 2)}</xdr:rowOff></xdr:from><xdr:ext cx="${at(w)}" cy="${at(h)}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${i + 2}" name="Görsel ${i + 1}" descr="${xml(title)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${i + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${at(w)}" cy="${at(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
  });
  const main = `${OPEN}/spreadsheetml/2006/main`;
  const type = 'application/vnd.openxmlformats-officedocument';
  return new Blob(zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${OPEN}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/xl/workbook.xml" ContentType="${type}.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.spreadsheetml.styles+xml"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="${type}.drawing+xml"/></Types>`],
    ['_rels/.rels', rels([['rId1', 'officeDocument', 'xl/workbook.xml']])],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${main}" xmlns:r="${REL}"><sheets><sheet name="Görseller" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', rels([['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'styles', 'styles.xml']])],
    ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${main}"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>${[0, 2].map((font) => `<xf numFmtId="0" fontId="${font}" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${HEAD}<worksheet xmlns="${main}" xmlns:r="${REL}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="22" customWidth="1"/><col min="2" max="2" width="48" customWidth="1"/><col min="3" max="3" width="36" customWidth="1"/><col min="4" max="4" width="70" customWidth="1"/></cols><sheetData><row r="1">${['Görsel', 'Ad', 'Etiketler', 'Görsel linki'].map((t, i) => text(`${'ABCD'[i]}1`, t, 1)).join('')}</row>${lines.join('')}</sheetData>${rows.length ? `<hyperlinks>${rows.map((_, i) => `<hyperlink ref="D${i + 2}" r:id="link${i + 1}"/>`).join('')}</hyperlinks>` : ''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape"/><drawing r:id="rId1"/></worksheet>`],
    ['xl/worksheets/_rels/sheet1.xml.rels', rels([['rId1', 'drawing', '../drawings/drawing1.xml'], ...rows.map((r, i) => [`link${i + 1}`, 'hyperlink', r.href, 'External'])])],
    ['xl/drawings/drawing1.xml', `${HEAD}<xdr:wsDr xmlns:xdr="${OPEN}/drawingml/2006/spreadsheetDrawing" xmlns:a="${OPEN}/drawingml/2006/main" xmlns:r="${REL}">${anchors.join('')}</xdr:wsDr>`],
    ['xl/drawings/_rels/drawing1.xml.rels', rels(pictures.map((_, i) => [`rId${i + 1}`, 'image', `../media/image${i + 1}.jpg`]))],
    ...pictures.map((p, i) => [`xl/media/image${i + 1}.jpg`, p.bytes]),
  ]), { type: `${type}.spreadsheetml.sheet` });
}

// Eski Excel sürümleri WebP göstermediği için önizleme, beyaz zeminli JPEG'e çevrilir.
export async function toJpeg(urls) {
  for (const url of urls.filter(Boolean)) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const bitmap = await createImageBitmap(await res.blob());
      const scale = Math.min(1, 360 / Math.max(bitmap.width, bitmap.height));
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(bitmap.width * scale)), height: Math.max(1, Math.round(bitmap.height * scale)) });
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
      return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
    } catch (e) { console.warn(url, e); }
  }
  return null;
}
