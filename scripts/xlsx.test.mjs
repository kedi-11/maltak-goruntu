import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { toXlsx } from '../site/xlsx.js';

// Zip'i merkezî dizininden okur, her dosyanın sağlamasını doğrular.
async function unzip(blob) {
  const b = Buffer.from(await blob.arrayBuffer());
  const files = {};
  const end = b.length - 22;
  assert.equal(b.readUInt32LE(end), 0x06054b50);
  let at = b.readUInt32LE(end + 16);
  for (let i = 0; i < b.readUInt16LE(end + 10); i++) {
    assert.equal(b.readUInt32LE(at), 0x02014b50);
    const [crc, size, len, head] = [b.readUInt32LE(at + 16), b.readUInt32LE(at + 24), b.readUInt16LE(at + 28), b.readUInt32LE(at + 42)];
    const name = b.toString('utf8', at + 46, at + 46 + len);
    assert.equal(b.readUInt32LE(head), 0x04034b50);
    const data = b.subarray(head + 30 + len, head + 30 + len + size);
    assert.equal(crc32(data), crc);
    files[name] = data;
    at += 46 + len;
  }
  assert.equal(at, end);
  return files;
}
const image = { bytes: Uint8Array.of(255, 216, 255), width: 360, height: 180 };

test('Excel adı, etiketi, linki ve fotoğrafı içerir', async () => {
  const files = await unzip(toXlsx([
    { title: 'Ölçü <A> & "B"', tags: ['konsol', 'galvaniz kaplı'], href: 'https://ornek.test/a.webp?x=1&y=2', image },
    { title: '=1+1', tags: [], href: 'https://ornek.test/b.webp', image: null },
    { title: 'C', href: 'https://ornek.test/c.webp', image },
  ]));
  const sheet = files['xl/worksheets/sheet1.xml'].toString();
  assert.match(sheet, /Ölçü &lt;A&gt; &amp; &quot;B&quot;/);
  assert.match(sheet, /konsol, galvaniz kaplı/);
  assert.match(sheet, /<c r="B3" s="2" t="inlineStr"><is><t>=1\+1/); // formül değil, yazı
  assert.match(files['xl/worksheets/_rels/sheet1.xml.rels'].toString(), /a\.webp\?x=1&amp;y=2" TargetMode="External"/);
  const drawing = files['xl/drawings/drawing1.xml'].toString();
  // Fotoğrafı olmayan satır atlanır, sonraki fotoğraf kendi satırında kalır.
  assert.deepEqual([...drawing.matchAll(/<xdr:row>(\d+)/g)].map((m) => m[1]), ['1', '3']);
  assert.deepEqual([...files['xl/media/image2.jpg']], [255, 216, 255]);
});
