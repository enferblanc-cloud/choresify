import { KEYS, ROLES } from './access.js';
import { begin, finish } from './google.js';
import { landingPage, privacyPage } from './landing.js';
import { joinPage, loginPage } from './pages.js';
import { RANGES, isOperator } from './usage.js';
import { usagePage } from './usage-page.js';
export { Accounts } from './accounts.js';
export { House } from './house.js';

const MAX_PHOTO = 5_000_000;
const MAX_IMPORT = 20_000_000;
const PHOTO_TYPES = /^image\/(jpeg|png|webp|gif|heic|heif)$/;
const COOKIE = 'choresify_session', OAUTH = 'choresify_oauth';

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;
const clean = (s, n = 20) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 64);
// 不用登入就能拿的檔案：標誌、手機圖示、首頁的畫面
const PUBLIC = /^\/(favicon\.ico|public\/[\w-]+\.(svg|png|webp|webmanifest))$/;
const readCookie = (req, name) => (req.headers.get('Cookie') || '').split('; ').find(c => c.startsWith(name + '='))?.slice(name.length + 1) || '';
const setCookie = (name, value, age, path = '/') => `${name}=${value}; Path=${path}; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const text = (msg, status) => new Response(msg, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
const json = (data, init) => Response.json(data, init);
const bad = (error, status = 400) => json({ error }, { status });
const device = ua => /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows 電腦' : /Macintosh/.test(ua) ? 'Mac 或 iPad' : '其他裝置';
// SEARCH_INDEX=on 才讓搜尋引擎收錄首頁和隱私說明；測試期間不設，全站都不收錄
const indexable = env => env.SEARCH_INDEX === 'on';
const go = (to, ...cookies) => {
  const r = new Response(null, { status: 303, headers: { Location: to } });
  for (const c of cookies) r.headers.append('Set-Cookie', c);
  return r;
};

async function handle(req, env) {
  const url = new URL(req.url), path = url.pathname, post = req.method === 'POST';
  if (PUBLIC.test(path)) {
    const r = await env.ASSETS.fetch(req), out = new Response(r.body, r);
    if (r.ok) out.headers.set('Cache-Control', 'public, max-age=86400');
    return out;
  }
  if (path === '/robots.txt') return text(`User-agent: *\nDisallow: /api/\nDisallow: /auth/\nDisallow: /join\nDisallow: /login\n${indexable(env) ? `\nSitemap: ${url.origin}/sitemap.xml\n` : ''}`, 200);
  if (path === '/sitemap.xml') return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${url.origin}/</loc></url><url><loc>${url.origin}/privacy</loc></url></urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
  // 設定不完整時一律不開放
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return text('尚未設定 Google 登入（GOOGLE_CLIENT_ID、GOOGLE_CLIENT_SECRET）', 503);
  const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('all'));
  const houseOf = id => env.HOUSE.get(env.HOUSE.idFromName(id));
  const ua = req.headers.get('User-Agent') || '';
  // 擋掉其他網站發起的寫入與 WebSocket
  if ((post || path === '/api/ws') && req.headers.get('Origin') !== url.origin) return text('Forbidden', 403);

  /* ---------- Google 登入 ---------- */
  if (path === '/auth/google') {
    const { url: to, cookie } = await begin(env, url.origin);
    return go(to, setCookie(OAUTH, cookie, 600, '/auth'));
  }
  if (path === '/auth/callback') {
    const drop = setCookie(OAUTH, '', 0, '/auth');
    const user = await finish(env, url.origin, url.searchParams, readCookie(req, OAUTH));
    if (!user) {
      if (readCookie(req, OAUTH)) await accounts.failed();
      const r = loginPage(req, '登入沒有完成，請再試一次。', 401);
      r.headers.append('Set-Cookie', drop);
      return r;
    }
    const token = await accounts.signIn(user, device(ua));
    return go('/', drop, setCookie(COOKIE, token, 180 * 86400));
  }

  const token = readCookie(req, COOKIE), who = /^[0-9a-f]{64}$/.test(token) ? await accounts.who(token) : null;
  const body = async () => { const b = await req.json().catch(() => null); return b && typeof b === 'object' ? b : {}; };

  /* ---------- 公開頁面：/ 沒登入時是入口首頁，登入後是應用程式；/welcome 隨時都看得到首頁 ---------- */
  const site = { origin: url.origin, signedIn: !!who, contact: EMAIL.test(env.CONTACT_EMAIL || '') ? env.CONTACT_EMAIL : '' };
  if (path === '/login') return who ? go('/') : loginPage(req);
  if (path === '/privacy') return privacyPage(req, site);
  if (path === '/welcome' || (path === '/' && !who)) return landingPage(req, site);

  /* ---------- 建立或加入家庭（還沒有家庭也能用） ---------- */
  if (path === '/join') return who?.house ? go('/') : joinPage(req, who && await accounts.me(who.uid), who ? (await accounts.invitesFor(who.uid)).map(i => ({ house: i.house, name: i.houseName })) : []);
  if (path === '/api/logout' && post) {
    if (who) { await accounts.signOut(who.uid, who.sid); if (who.house) await houseOf(who.house).kickSession(who.sid); }
    return json({ ok: true }, { headers: { 'Set-Cookie': setCookie(COOKIE, '', 0) } });
  }
  if (path === '/api/peek' && post) {
    const v = await accounts.peekDevice(cleanCode((await body()).code));
    return v ? json({ house: v.houseName, name: (await houseOf(v.house).names())[v.k] || '孩子' }) : bad('連結已經失效，請家長再產生一次。', 404);
  }
  if (path === '/api/join' && post) {
    if (who?.house) return bad('這個帳號已經屬於一個家庭。');
    const b = await body(), name = clean(b.name);
    let r;
    if (b.code) {
      const code = cleanCode(b.code), v = await accounts.peekDevice(code);
      r = await accounts.acceptDevice(code, v ? (await houseOf(v.house).names())[v.k] || '孩子' : '');
      if (r.error) return bad(r.error);
      await houseOf(r.house).kick(r.k); // 換裝置時，舊的連線要斷開
    } else {
      if (!who) return bad('請先登入。', 401);
      if (!name) return bad('請填你的名稱。');
      const houseName = clean(b.houseName, 30);
      if (!b.house && !houseName) return bad('請填家庭名稱。');
      r = b.house ? await accounts.accept(who.uid, String(b.house), name) : await accounts.create(who.uid, houseName, name);
      if (r.error) return bad(r.error);
      if (b.house) { await houseOf(r.house).setName(r.k, name); await houseOf(r.house).kick(r.k); }
      else await houseOf(r.house).start(houseName, name);
      r.uid = who.uid;
    }
    // 換一組新的登入狀態，舊的作廢
    if (who) await accounts.signOut(who.uid, who.sid);
    return json({ ok: true }, { headers: { 'Set-Cookie': setCookie(COOKIE, await accounts.newSession(r.uid, device(ua)), 180 * 86400) } });
  }

  /* ---------- 使用狀況：只有整個程式的管理者能看。其他人得到的回應和不存在的網址一樣 ---------- */
  const operator = async () => !!who && isOperator(env, (await accounts.me(who.uid))?.email);
  if (path === '/usage' && !post && await operator()) {
    const days = RANGES.find(d => d === +url.searchParams.get('days')) || 30, own = url.searchParams.get('own') !== '0';
    return usagePage(await accounts.usage(days, own ? null : who.house), { days, own, hasHouse: !!who.house });
  }

  const api = path.startsWith('/api/') || path.startsWith('/_blob/');
  if (!who) return api ? text('Unauthorized', 401) : go('/');
  if (!who.house) return api ? text('Unauthorized', 401) : go('/join');

  /* ---------- 以下都已確認屬於 who.house，家庭編號不接受瀏覽器指定 ---------- */
  const house = houseOf(who.house), admin = who.role === 'admin', me = { k: who.k, role: who.role, sid: who.sid, house: who.house };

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
    const r = await house.putPhoto(type, data, me);
    return r.error ? text(r.error, 409) : json(r);
  }
  if (path.startsWith('/_blob/')) {
    const p = await house.getPhoto(path.slice(7));
    return p ? new Response(p.data, { headers: { 'Content-Type': p.type, 'Cache-Control': 'private, max-age=86400' } }) : text('找不到照片', 404);
  }

  if (path === '/api/family') {
    const f = await accounts.family(who.house);
    return json({
      k: who.k, role: who.role, name: f.name, sid: who.sid,
      seats: f.seats.map(x => admin || x.k === who.k ? x : { ...x, email: null }), // 只有管理員看得到別人的 Email
      invites: admin ? f.invites : f.invites.map(x => ({ ...x, email: null })),
      sessions: await accounts.sessions(who.uid),
      invitedTo: (await accounts.invitesFor(who.uid)).filter(i => i.house !== who.house).map(i => i.houseName),
      ...(await operator() ? { usage: true } : {}),
    });
  }
  if (path === '/api/pin' && post) { // 設定或更改離開小朋友模式的密碼
    if (who.role === 'child') return bad('請大人設定密碼。', 403);
    const pin = (await body()).pin;
    if (typeof pin !== 'string' || !/^\d{4,8}$/.test(pin)) return bad('密碼請用 4 到 8 個數字。');
    await house.setPin(pin);
    return json({ ok: true });
  }
  if (path === '/api/pin/check' && post) {
    const r = await house.checkPin(String((await body()).pin || '').slice(0, 20));
    return r.error ? bad(r.error) : json(r);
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
    if (path === '/api/admin/rename') {
      const name = clean(b.name, 30);
      if (!name) return bad('請填家庭名稱。');
      await accounts.rename(who.house, name);
      await house.rename(name);
      return json({ ok: true });
    }
    if (path === '/api/admin/invite') { // 給 k 是邀請名單上已有的成員，沒給就新增一位
      const email = clean(b.email, 200).toLowerCase(), role = b.device ? 'child' : b.role, name = clean(b.name);
      if (!b.device && !EMAIL.test(email)) return bad('Email 格式不對。');
      if (!ROLES.includes(role)) return bad('身分不對。');
      if (k ? !KEYS.includes(k) || k === who.k || !(await house.names())[k] : !name) return bad(k ? '找不到這位成員。' : '請填對方的名稱。');
      if (!b.device && await accounts.known(who.house, email, k)) return bad('這個 Email 已經加入或邀請過了。');
      const seat = k || await house.addMember(name);
      if (!seat) return bad(`一個家庭最多 ${KEYS.length} 位成員。`);
      const r = await accounts.invite(who.house, seat, role, b.device ? null : email);
      return json({ ...r, k: seat });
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
    if (!indexable(env) || !/^\/(privacy|public\/[\w.-]+)?$/.test(new URL(req.url).pathname)) out.headers.set('X-Robots-Tag', 'noindex');
    out.headers.set('Referrer-Policy', 'same-origin');
    out.headers.set('Strict-Transport-Security', 'max-age=31536000');
    return out;
  },
};
