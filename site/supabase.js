// Giriş, dosya yükleme ve kayıt ekleme için küçük Supabase istemcisi.
const STORE = 'maltak-oturum';

export function createClient({ url, key, retryDelay = 1000 }) {
  let session = JSON.parse(localStorage.getItem(STORE) ?? 'null');
  const save = (s) => {
    session = s && { access: s.access_token, refresh: s.refresh_token, expires: Date.now() + s.expires_in * 1000 };
    if (session) localStorage.setItem(STORE, JSON.stringify(session)); else localStorage.removeItem(STORE);
  };
  const fail = (status, message = '') => Object.assign(new Error(message), { status });

  async function post(path, headers, body, method = 'POST') {
    const res = await fetch(url + path, { method, headers: { apikey: key, ...headers }, body });
    if (res.ok) return res;
    const info = await res.json().catch(() => ({}));
    // Storage yetki hatasını 400 koduyla, gerçek kodu gövdede döndürür.
    throw fail(Number(info.statusCode) || res.status, info.message);
  }
  const grant = async (type, body) => save(await (await post(`/auth/v1/token?grant_type=${type}`, { 'Content-Type': 'application/json' }, JSON.stringify(body))).json());

  let refreshing = null; // aynı anda birden çok istek oturumu yalnızca bir kez yeniler
  async function auth() {
    if (session && session.expires < Date.now() + 60000) {
      refreshing ??= grant('refresh_token', { refresh_token: session.refresh }).finally(() => { refreshing = null; });
      try { await refreshing; }
      catch (e) { if (e.status >= 400 && e.status < 500) save(null); else throw e; }
    }
    if (!session) throw fail('signed-out');
    return { Authorization: `Bearer ${session.access}` };
  }

  // Bağlantı kopması, sunucu hatası ve nadir görülen geçici 403 kalıcı sayılmadan önce iki kez daha denenir.
  async function authed(run) {
    let lost = false;
    for (let attempt = 1; ; attempt++) {
      try { return await run(await auth()); }
      catch (e) {
        // Önceki deneme ulaşmış ama yanıtı kaybolmuşsa kayıt zaten oluşmuştur.
        if (lost && e.status === 409) return null;
        const dropped = e instanceof TypeError || e.status >= 500;
        lost ||= dropped;
        if (!dropped && e.status !== 403) throw e;
        console.warn(`İstek başarısız (${attempt}. deneme):`, e.message);
        if (attempt === 3) throw dropped ? fail(e.status ?? 'offline', e.message) : e;
        await new Promise((r) => setTimeout(r, attempt * retryDelay));
      }
    }
  }

  return {
    signedIn: () => Boolean(session),
    signIn: (email, password) => grant('password', { email, password }),
    signOut: () => save(null),
    // Fotoğraf aynı linkte değiştirilebildiği için önbellek kısa tutulur.
    upload: (path, file, type, { replace = false } = {}) => authed((h) => post(`/storage/v1/object/katalog/${path}`, { ...h, 'Content-Type': type, 'cache-control': 'max-age=300' }, file, replace ? 'PUT' : 'POST')),
    // Önizleme adresi sürüm bilgisi taşıdığından uzun süre önbellekte kalabilir.
    uploadThumb: (path, file) => authed((h) => post(`/storage/v1/object/katalog/${path}`, { ...h, 'Content-Type': file.type, 'cache-control': 'max-age=31536000', 'x-upsert': 'true' }, file)),
    async update(keys, changes) {
      const list = keys.map((k) => `"${k}"`).join(',');
      const res = await authed((h) => post(`/rest/v1/products?storage_key=in.(${encodeURIComponent(list)})&select=storage_key`, { ...h, 'Content-Type': 'application/json', Prefer: 'return=representation' }, JSON.stringify(changes), 'PATCH'));
      // Yetkisiz hesapta veritabanı hata vermez, hiçbir satırı değiştirmez.
      if ((await res.json()).length !== keys.length) throw fail(403);
    },
    insert: (row) => authed((h) => post('/rest/v1/products', { ...h, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, JSON.stringify(row))),
  };
}
