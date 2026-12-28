import { KEYS, ROLES } from './access.js';
import { cleanCode } from './accounts.js';
import { begin, finish } from './google.js';
import { joinPage, loginPage } from './pages.js';
export { Accounts } from './accounts.js';
export { House } from './house.js';

const MAX_PHOTO = 5_000_000;
const MAX_IMPORT = 20_000_000;
const PHOTO_TYPES = /^image\/(jpeg|png|webp|gif|heic|heif)$/;
const COOKIE = 'choresify_session', OAUTH = 'choresify_oauth';
const MIN_PASSCODE = 8, MIN_SECRET = 32;

const enc = new TextEncoder();
async function hmac(key, text) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(text)))].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}
const readCookie = (req, name) => (req.headers.get('Cookie') || '').split('; ').find(c => c.startsWith(name + '='))?.slice(name.length + 1) || '';
const setCookie = (name, value, age, path = '/') => `${name}=${value}; Path=${path}; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const text = (msg, status) => new Response(msg, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
const json = (data, init) => Response.json(data, init);
const bad = (error, status = 400) => json({ error }, { status });
const device = ua => /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows 電腦' : /Macintosh/.test(ua) ? 'Mac 或 iPad' : '其他裝置';
const go = (to, ...cookies) => {
  const r = new Response(null, { status: 303, headers: { Location: to } });
  for (const c of cookies) r.headers.append('Set-Cookie', c);
  return r;
};

async function handle(req, env) {
  const url = new URL(req.url), path = url.pathname, post = req.method === 'POST';
  // 設定不完整時一律不開放
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || (env.AUTH_SECRET || '').length < MIN_SECRET) return text('尚未設定 Google 登入（GOOGLE_CLIENT_ID、GOOGLE_CLIENT_SECRET、AUTH_SECRET）', 503);
  const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('all'));
  const houseOf = id => env.HOUSE.get(env.HOUSE.idFromName(id));
  const ua = req.headers.get('User-Agent') || '';
  // 擋掉其他網站發起的寫入與 WebSocket
  if ((post || path === '/api/ws') && req.headers.get('Origin') !== url.origin) return text('Forbidden', 403);
  const tryKey = async () => 'ip:' + await hmac(env.AUTH_SECRET, 'ip:' + (req.headers.get('CF-Connecting-IP') || 'local')); // 不保存原始 IP

  /* ---------- Google 登入 ---------- */
  if (path === '/auth/google') {
    const { url: to, cookie } = await begin(env, url.origin);
    return go(to, setCookie(OAUTH, cookie, 600, '/auth'));
  }
  if (path === '/auth/callback') {
    const drop = setCookie(OAUTH, '', 0, '/auth');
    const sub = await finish(env, url.origin, url.searchParams, readCookie(req, OAUTH));
    if (!sub) {
      const r = loginPage(req, '登入沒有完成，請再試一次。', 401);
      r.headers.append('Set-Cookie', drop);
      return r;
    }
    const token = await accounts.signIn('g:' + await hmac(env.AUTH_SECRET, 'google:' + sub), device(ua));
    return go('/', drop, setCookie(COOKIE, token, 180 * 86400));
  }

  const token = readCookie(req, COOKIE), who = /^[0-9a-f]{64}$/.test(token) ? await accounts.who(token) : null;
  const body = async () => { const b = await req.json().catch(() => null); return b && typeof b === 'object' ? b : {}; };

  /* ---------- 加入家庭（還沒有家庭也能用） ---------- */
  if (path === '/join') return who?.house ? go('/') : joinPage(req, !!who);
  if (path === '/api/logout' && post) {
    if (who) { await accounts.signOut(who.uid, who.sid); if (who.house) await houseOf(who.house).kickSession(who.sid); }
    return json({ ok: true }, { headers: { 'Set-Cookie': setCookie(COOKIE, '', 0) } });
  }
  if (path === '/api/peek' && post) {
    const key = await tryKey();
    if (!await accounts.mayTry(key)) return bad('試太多次了，請 15 分鐘後再試。', 429);
    const v = await accounts.peek(cleanCode((await body()).code));
    if (!v) return bad('連結已失效，請向邀請你的人要一個新的。', 404);
    await accounts.clearTries(key);
    if (!v.house) return json({ kind: 'open' });
    return json({ kind: v.device ? 'device' : 'seat', name: (await houseOf(v.house).names())[v.k] || '家人' });
  }
  if (path === '/api/join' && post) {
    if (who?.house) return bad('這個帳號已經屬於一個家庭。');
    const key = await tryKey();
    if (!await accounts.mayTry(key)) return bad('試太多次了，請 15 分鐘後再試。', 429);
    const b = await body(), name = String(b.name || '').trim().slice(0, 20), v = await accounts.peek(cleanCode(b.code));
    let r;
    if (v) {
      if (!v.device && !who) return bad('請先登入。', 401);
      if (!v.house && !name) return json({ need: 'name' });
      r = await accounts.redeem(cleanCode(b.code), who?.uid);
      if (r.error) return bad(r.error);
      if (r.isNew) await houseOf(r.house).start(name, false);
      else await houseOf(r.house).kick(r.k); // 換綁帳號時，舊的連線要斷開
    } else {
      // 部署者用原本的家庭密碼，把既有的家庭接到自己的帳號（只能用一次）
      const pass = env.HOUSE_PASSCODE || '';
      if (!who || pass.length < MIN_PASSCODE || !await same(String(b.code || ''), pass)) return bad('邀請碼不對或已經失效。', 401);
      if (await accounts.homeClaimed()) return bad('這個家庭已經有管理員，請對方發邀請連結給你。');
      const home = houseOf('home'), names = await home.names(), ks = Object.keys(names);
      if (ks.length && !names[b.k]) return json({ need: 'seat', seats: ks.map(k => ({ k, name: names[k] })) });
      if (!ks.length && !name) return json({ need: 'name' });
      r = await accounts.claimHome(ks.length ? b.k : 'a', who.uid);
      if (r.error) return bad(r.error);
      if (!ks.length) await home.start(name, true);
    }
    await accounts.clearTries(key);
    // 換一組新的登入狀態，舊的作廢
    if (who) await accounts.signOut(who.uid, who.sid);
    return json({ ok: true }, { headers: { 'Set-Cookie': setCookie(COOKIE, await accounts.signIn(r.uid, device(ua)), 180 * 86400) } });
  }

  const api = path.startsWith('/api/') || path.startsWith('/_blob/');
  if (!who) return api ? text('Unauthorized', 401) : loginPage(req);
  if (!who.house) return api ? text('Unauthorized', 401) : go('/join');

  /* ---------- 以下都已確認屬於 who.house，家庭編號不接受瀏覽器指定 ---------- */
  const house = houseOf(who.house), admin = who.role === 'admin', me = { k: who.k, role: who.role, sid: who.sid };

  if (path === '/api/me') return json({ k: who.k, role: who.role });
  if (path === '/api/ws') {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    const inner = new Request(req);
    inner.headers.set('x-who', JSON.stringify(me));
    return house.fetch(inner);
  }
  if (path === '/api/photo' && post) {
    const type = req.headers.get('Content-Type') || '';
    if (!PHOTO_TYPES.test(type)) return text('只能上傳照片', 415);
    if (+(req.headers.get('Content-Length') || 0) > MAX_PHOTO) return text('照片太大', 413);
    const data = await req.arrayBuffer();
    if (!data.byteLength || data.byteLength > MAX_PHOTO) return text('照片太大', 413);
    const r = await house.putPhoto(type, data);
    return r.error ? text(r.error, 409) : json(r);
  }
  if (path.startsWith('/_blob/')) {
    const p = await house.getPhoto(path.slice(7));
    return p ? new Response(p.data, { headers: { 'Content-Type': p.type, 'Cache-Control': 'private, max-age=86400' } }) : text('找不到照片', 404);
  }

  if (path === '/api/family') {
    const f = await accounts.family(who.house);
    return json({ k: who.k, role: who.role, seats: f.seats, invites: admin ? f.invites : [], sessions: await accounts.sessions(who.uid), sid: who.sid, canOpen: admin && who.house === 'home' });
  }
  if (path === '/api/session/end' && post) {
    const sid = String((await body()).sid || '');
    await accounts.signOut(who.uid, sid);
    await house.kickSession(sid);
    return json({ ok: true });
  }
  if (path === '/api/leave' && post) {
    const r = await accounts.remove(who.house, who.k);
    if (r.error) return bad(r.error);
    await house.forgetMember(who.k);
    return json({ ok: true }, { headers: { 'Set-Cookie': setCookie(COOKIE, '', 0) } });
  }

  if (path.startsWith('/api/admin/')) {
    if (!admin) return bad('只有管理員可以這樣做。', 403);
    if (path === '/api/admin/export') return json({ choresify: 1, docs: await house.exportFor(me) }, { headers: { 'Content-Disposition': 'attachment; filename="choresify-backup.json"', 'Cache-Control': 'no-store' } });
    if (!post) return text('Not found', 404);
    if (path === '/api/admin/import' && +(req.headers.get('Content-Length') || 0) > MAX_IMPORT) return bad('檔案太大。', 413);
    const b = await body(), k = String(b.k || '');
    if (path === '/api/admin/import') return Array.isArray(b.docs) ? json(await house.importFor(me, b.docs)) : bad('檔案格式不對。');
    if (path === '/api/admin/open') return who.house === 'home' ? json({ code: await accounts.invite({}) }) : bad('沒有權限', 403);
    if (path === '/api/admin/invite') {
      if (!KEYS.includes(k) || k === who.k || !(await house.names())[k]) return bad('找不到這位成員。');
      if (!ROLES.includes(b.role) || (b.device && b.role !== 'child')) return bad('身分不對。');
      return json({ code: await accounts.invite({ house: who.house, k, role: b.role, device: !!b.device }) });
    }
    if (path === '/api/admin/uninvite') { await accounts.cancelInvite(who.house, k); return json({ ok: true }); }
    if (path === '/api/admin/role') {
      const r = await accounts.setRole(who.house, k, b.role);
      if (r.error) return bad(r.error);
      await house.kick(k);
      return json(r);
    }
    if (path === '/api/admin/remove') {
      if (!KEYS.includes(k) || k === who.k) return bad('找不到這位成員。');
      const r = await accounts.remove(who.house, k);
      if (r.error) return bad(r.error);
      await house.forgetMember(k);
      return json(r);
    }
    if (path === '/api/admin/delete-house') {
      if (b.confirm !== '刪除') return bad('請輸入「刪除」來確認。');
      await accounts.removeHouse(who.house);
      await house.destroy();
      return json({ ok: true }, { headers: { 'Set-Cookie': setCookie(COOKIE, '', 0) } });
    }
  }
  if (api) return text('Not found', 404);
  return env.ASSETS.fetch(req);
}

export default {
  async fetch(req, env) {
    const r = await handle(req, env);
    if (r.webSocket) return r;
    const out = new Response(r.body, r);
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('X-Frame-Options', 'DENY');
    out.headers.set('X-Robots-Tag', 'noindex');
    out.headers.set('Referrer-Policy', 'same-origin');
    out.headers.set('Strict-Transport-Security', 'max-age=31536000');
    return out;
  },
};
