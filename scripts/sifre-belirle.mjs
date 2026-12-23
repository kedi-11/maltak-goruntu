// Yükleme hesabının şifresini değiştirir. Şifre ekranda görünmez ve hiçbir dosyaya yazılmaz.
// Kullanım: npm run sifre
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

const url = process.env.SUPABASE_URL;
const headers = { apikey: process.env.SUPABASE_SECRET_KEY, 'Content-Type': 'application/json' };
async function api(path, options = {}) {
  const res = await fetch(url + path, { ...options, headers });
  const body = await res.json();
  if (!res.ok) throw new Error(body.msg ?? body.message ?? `Hata ${res.status}`);
  return body;
}

const { users } = await api('/auth/v1/admin/users');
const editors = await api('/rest/v1/editors?select=user_id');
const allowed = users.filter((u) => editors.some((e) => e.user_id === u.id));
if (allowed.length !== 1) throw new Error(`Tek yetkili hesap bekleniyordu, ${allowed.length} bulundu.`);

const rl = createInterface({ input: process.stdin, output: new Writable({ write: (c, e, done) => done() }), terminal: true });
const lines = rl[Symbol.asyncIterator]();
const ask = async (text) => { process.stdout.write(text); const { value = '' } = await lines.next(); process.stdout.write('\n'); return value; };

console.log(`Hesap: ${allowed[0].email}`);
const password = await ask('Yeni şifre (yazarken görünmez, en az 10 karakter): ');
const again = await ask('Yeni şifre tekrar: ');
rl.close();
if (password.length < 10) console.log('Şifre çok kısa. Değişiklik yapılmadı.');
else if (password !== again) console.log('Şifreler aynı değil. Değişiklik yapılmadı.');
else {
  await api(`/auth/v1/admin/users/${allowed[0].id}`, { method: 'PUT', body: JSON.stringify({ password }) });
  console.log('Şifre değiştirildi. Siteden bu şifreyle giriş yapabilirsiniz.');
}
