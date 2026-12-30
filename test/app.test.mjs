// 在本機模擬 Cloudflare 與 Google，測試登入、家庭隔離與權限：npm test
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { build } from 'esbuild';
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare';

const ORIGIN = 'https://choresify.test';
let mf, google; // google：假的 Google 要回傳的內容

const jwt = claims => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x`;
before(async () => {
  const out = await build({ entryPoints: ['src/index.js'], bundle: true, write: false, format: 'esm', external: ['cloudflare:workers'] });
  mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: out.outputFiles[0].text, compatibilityDate: '2026-12-01',
    durableObjects: { HOUSE: { className: 'House', useSQLite: true }, ACCOUNTS: { className: 'Accounts', useSQLite: true } },
    bindings: { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'secret', ADMIN_EMAILS: 'boss@example.com, Dad@gmail.com' },
    serviceBindings: { ASSETS: () => new Response('APP') },
    outboundService: async req => {
      assert.equal(new URL(req.url).href, 'https://oauth2.googleapis.com/token');
      const f = new URLSearchParams(await req.text());
      assert.ok(f.get('code_verifier'));
      return Response.json({ id_token: jwt(google(f)) });
    },
  }));
});
after(() => mf.dispose());

let ip = 0;
class Browser {
  jar = {}; ip = `10.0.0.${++ip}`;
  async req(path, { method = 'GET', body, origin = ORIGIN, headers = {} } = {}) {
    const r = await mf.dispatchFetch(ORIGIN + path, {
      method, redirect: 'manual',
      headers: { Cookie: Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join('; '), 'CF-Connecting-IP': this.ip, ...(method === 'POST' ? { Origin: origin } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body),
    });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'), i = kv.indexOf('='); if (/Max-Age=0/.test(c)) delete this.jar[kv.slice(0, i)]; else this.jar[kv.slice(0, i)] = kv.slice(i + 1); }
    return r;
  }
  async post(path, body = {}) { const r = await this.req(path, { method: 'POST', body }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; }
  async google(sub, tweak = {}) {
    const to = new URL((await this.req('/auth/google')).headers.get('location')), nonce = to.searchParams.get('nonce');
    google = () => ({ iss: 'https://accounts.google.com', aud: 'cid', exp: Date.now() / 1000 + 600, sub, nonce, name: 'Real Name', email: sub + '@gmail.com', email_verified: true, ...tweak });
    return this.req(`/auth/callback?code=abc&state=${tweak.state ?? to.searchParams.get('state')}`);
  }
  async ws() {
    const r = await this.req('/api/ws', { headers: { Upgrade: 'websocket', Origin: ORIGIN } });
    if (!r.webSocket) return null;
    const ws = r.webSocket, docs = new Map(), wait = new Map();
    let n = 0, hi; const hello = new Promise(ok => { hi = ok; });
    ws.addEventListener('message', e => {
      const m = JSON.parse(e.data);
      if (m.t === 'hello') { for (const [c, id, d] of m.docs) docs.set(`${c}/${id}`, d); hi(m); }
      else if (m.t === 'set') docs.set(`${m.col}/${m.id}`, m.data);
      else if (m.t === 'del') docs.delete(`${m.col}/${m.id}`);
      else wait.get(m.n)(m.t === 'ok' ? 'ok' : m.msg);
    });
    ws.accept();
    const send = (op, path, data) => new Promise(ok => { const [col, id] = path.split('/'); wait.set(++n, ok); ws.send(JSON.stringify({ n, op, col, id, data })); });
    return { docs, send, hello: await hello, ws };
  }
}
const settle = () => new Promise(ok => setTimeout(ok, 60));

const dad = new Browser(), mum = new Browser(), kid = new Browser(), other = new Browser(), stranger = new Browser();

test('沒登入就拿不到頁面和資料', async () => {
  const r = await stranger.req('/');
  const html = await r.text();
  assert.match(html, /href="\/login"/); assert.match(await (await stranger.req('/login')).text(), /使用 Google 帳號登入/); assert.match(html, /攜手努力/); assert.doesNotMatch(html, /^APP$/);
  assert.equal(r.headers.get('X-Robots-Tag'), 'noindex');
  assert.equal((await stranger.req('/runtime.js')).headers.get('location'), '/');
  assert.equal((await stranger.req('/index.html')).headers.get('location'), '/');
  assert.equal((await stranger.req('/api/ws', { headers: { Upgrade: 'websocket', Origin: ORIGIN } })).status, 401);
  assert.equal((await stranger.req('/_blob/x')).status, 401);
  assert.equal((await stranger.req('/api/admin/export')).status, 401);
});

test('公開頁面和圖示不用登入', async () => {
  for (const p of ['/privacy', '/welcome', '/robots.txt', '/sitemap.xml', '/favicon.ico', '/public/logo.svg', '/public/manifest.webmanifest']) assert.equal((await stranger.req(p)).status, 200, p);
  for (const p of ['/public/../index.html', '/public/%2e%2e/index.html', '/public/x/y.png', '/public/index.html']) assert.equal((await stranger.req(p)).status, 303, p);
});

test('Google 回傳的內容不對就拒絕', async () => {
  for (const t of [{ aud: 'someone-else' }, { iss: 'https://evil.test' }, { exp: 1 }, { nonce: 'wrong' }, { state: 'wrong' }, { sub: '' }, { email_verified: false }, { email: undefined }]) {
    const b = new Browser(), r = await b.google('s', t);
    assert.equal(r.status, 401, JSON.stringify(t)); assert.equal(b.jar.choresify_session, undefined);
  }
});

test('其他網站不能代替使用者送出', async () => {
  for (const p of ['/api/join', '/api/logout', '/api/admin/delete-house']) assert.equal((await dad.req(p, { method: 'POST', body: {}, origin: 'https://evil.test' })).status, 403);
});

test('新用戶登入後要先建立家庭', async () => {
  assert.equal((await dad.google('dad')).status, 303);
  assert.equal((await dad.req('/')).headers.get('location'), '/join');
  assert.match(await (await dad.req('/join')).text(), /家庭名稱/);
  assert.match(await (await dad.req('/welcome')).text(), /打開 Choresify/);
  assert.equal((await dad.req('/api/ws', { headers: { Upgrade: 'websocket', Origin: ORIGIN } })).status, 401);
  assert.ok((await dad.post('/api/join', { name: '爸' })).error);
  assert.equal((await dad.post('/api/join', { houseName: '蜘蛛人之家', name: '爸' })).ok, true);
  assert.equal(await (await dad.req('/')).text(), 'APP');
  assert.ok((await dad.post('/api/join', { houseName: '第二個', name: '爸' })).error);
  const f = await (await dad.req('/api/family')).json();
  assert.equal(f.name, '蜘蛛人之家'); assert.equal(f.seats[0].email, 'dad@gmail.com'); assert.equal(f.role, 'admin');
  assert.equal((await dad.ws()).docs.get('meta/members').house, '蜘蛛人之家');
});

test('只有受邀的 Email 能加入', async () => {
  const d = await dad.ws();
  assert.equal(await d.send('update', 'meta/members', { features: { pets: true, kids: true, photos: true } }), 'ok');
  assert.ok((await dad.post('/api/admin/invite', { name: '媽', role: 'adult', email: 'not-an-email' })).error);
  const r = await dad.post('/api/admin/invite', { name: '媽', role: 'adult', email: 'M.um+x@Gmail.com' });
  assert.equal(r.k, 'b'); assert.equal(r.code, null);
  assert.ok((await dad.post('/api/admin/invite', { name: '重複', role: 'adult', email: 'mum@gmail.com' })).error);
  assert.ok((await dad.post('/api/admin/invite', { name: '自己', role: 'adult', email: 'dad@gmail.com' })).error);
  // 別人就算知道家庭編號也不能加入
  const { house } = await (await mf.getDurableObjectNamespace('ACCOUNTS')).get((await mf.getDurableObjectNamespace('ACCOUNTS')).idFromName('all')).who(dad.jar.choresify_session);
  await stranger.google('stranger');
  assert.ok(!(await (await stranger.req('/join')).text()).includes('蜘蛛人之家'));
  assert.ok((await stranger.post('/api/join', { house, name: 'x' })).error);
  assert.equal((await stranger.req('/api/me')).status, 401);
  await mum.google('mum');
  assert.match(await (await mum.req('/join')).text(), /蜘蛛人之家/);
  assert.equal((await mum.post('/api/join', { house, name: '媽媽' })).ok, true);
  assert.equal((await dad.ws()).docs.get('meta/members').b.name, '媽媽');
  assert.equal((await (await mum.req('/api/family')).json()).seats.find(s => s.k === 'a').email, null); // 一般成員看不到別人的 Email
});

test('取消邀請後就不能加入', async () => {
  const { k } = await dad.post('/api/admin/invite', { name: '朋友', role: 'adult', email: 'friend@example.com' });
  const f = new Browser(); await f.google('f', { email: 'friend@example.com' });
  assert.match(await (await f.req('/join')).text(), /蜘蛛人之家/);
  assert.ok((await dad.post('/api/admin/remove', { k })).ok);
  assert.ok(!(await (await f.req('/join')).text()).includes('蜘蛛人之家'));
});

test('沒有 Google 帳號的孩子用連結登入，連結只能用一次', async () => {
  const c = await dad.post('/api/admin/invite', { name: '孩子', device: true });
  assert.equal(c.k, 'c');
  assert.deepEqual(await new Browser().post('/api/peek', { code: c.code }), { status: 200, house: '蜘蛛人之家', name: '孩子' });
  assert.equal((await kid.post('/api/join', { code: c.code })).ok, true);
  assert.ok((await new Browser().post('/api/join', { code: c.code })).error);
  assert.equal((await (await kid.req('/api/me')).json()).role, 'child');
  assert.ok((await dad.post('/api/admin/role', { k: 'c', role: 'admin' })).error);
});

test('兩個家庭完全隔離', async () => {
  await other.google('other');
  assert.equal((await other.post('/api/join', { houseName: '鋼鐵人之家', name: '鄰居' })).ok, true);
  assert.ok(!(await (await other.req('/api/family')).text()).includes('dad@'));
  const d = await dad.ws(), o = await other.ws();
  await d.send('set', 'tasks/t1', { id: 't1', title: '家裡的事', owners: [] });
  await settle();
  assert.equal([...o.docs.keys()].join(), 'meta/members');
  assert.equal(await o.send('delete', 'tasks/t1'), 'ok'); // 只作用在自己家
  assert.ok(d.docs.has('tasks/t1'));
  const p = await (await dad.req('/api/photo', { method: 'POST', body: new Uint8Array([1, 2]), headers: { 'Content-Type': 'image/png' } })).json();
  assert.equal((await dad.req('/_blob/' + p.id)).status, 200);
  assert.equal((await other.req('/_blob/' + p.id)).status, 404);
  assert.equal((await other.req('/api/photo', { method: 'POST', body: new Uint8Array([1]), headers: { 'Content-Type': 'image/png' } })).status, 409); // 新家庭預設不開照片
  await other.post('/api/admin/rename', { name: '新名字' }); assert.equal((await (await dad.req('/api/family')).json()).name, '蜘蛛人之家');
  await settle();
  assert.equal(o.docs.get('meta/members').house, '新名字'); assert.equal(d.docs.get('meta/members').house, '蜘蛛人之家'); // 開著的畫面馬上換，別家不受影響
  assert.equal((await mum.post('/api/admin/rename', { name: '不行' })).status, 403); assert.equal((await dad.post('/api/admin/rename', { name: '  ' })).status, 400);
  assert.ok((await other.post('/api/admin/remove', { k: 'b' })).ok); assert.equal((await mum.req('/api/me')).status, 200);
  const spoof = await other.req('/api/ws', { headers: { Upgrade: 'websocket', Origin: ORIGIN, 'x-who': '{"k":"b","role":"admin"}' } });
  spoof.webSocket.accept(); assert.equal((await new Promise(ok => spoof.webSocket.addEventListener('message', e => ok(JSON.parse(e.data))))).who.k, 'a');
});

test('不能冒用別人，也不能改別人的紀錄', async () => {
  const m = await mum.ws(), d = await dad.ws();
  await m.send('set', 'log/l1', { id: 'l1', by: 'a', taskId: 't1', date: '2026-12-28' });
  assert.equal(m.docs.get('log/l1').by, 'b');
  assert.notEqual(await d.send('update', 'log/l1', { by: 'a' }), 'ok');
  assert.notEqual(await m.send('set', 'xp/a', { n: 99 }), 'ok');
  assert.equal(await m.send('update', 'tasks/t1', { prog: [{ by: 'a', text: 'hi', at: 1 }] }), 'ok');
  assert.equal(m.docs.get('tasks/t1').prog[0].by, 'b');
  await m.send('update', 'meta/members', { a: { name: '改掉' }, features: { kids: false }, push: { a: false, b: false }, house: '改掉' });
  const meta = m.docs.get('meta/members');
  assert.equal(meta.a.name, '爸'); assert.equal(meta.house, '蜘蛛人之家'); assert.equal(meta.features.kids, true); assert.deepEqual(meta.push, { b: false });
  assert.equal((await mum.post('/api/admin/remove', { k: 'a' })).status, 403);
  assert.equal((await mum.req('/api/admin/export')).status, 403);
});

test('私人項目和個人設定只有本人看得到，連管理員也看不到', async () => {
  const m = await mum.ws(), d = await dad.ws();
  assert.equal(await m.send('set', 'tasks/p1', { id: 'p1', title: '驚喜禮物', priv: 'b', owners: ['a'] }), 'ok');
  await m.send('set', 'prefs/b', { look: 'c' });
  await settle();
  for (const s of [d, await dad.ws()]) { assert.ok(!s.docs.has('tasks/p1')); assert.ok(!s.docs.has('prefs/b')); }
  assert.deepEqual(m.docs.get('tasks/p1').owners, ['b']);
  assert.notEqual(await d.send('update', 'tasks/p1', { title: 'x' }), 'ok');
  assert.notEqual(await d.send('delete', 'tasks/p1'), 'ok');
  assert.notEqual(await d.send('set', 'prefs/b', {}), 'ok');
  assert.ok(!JSON.stringify(await (await dad.req('/api/admin/export')).json()).includes('驚喜禮物'));
});

test('頭像只能換自己的，備份不含頭像', async () => {
  const m = await mum.ws(), d = await dad.ws(), img = 'data:image/jpeg;base64,/9j/4AAQ';
  assert.equal(await m.send('set', 'avatars/b', { img, x: 1 }), 'ok');
  await settle();
  assert.deepEqual(d.docs.get('avatars/b'), { img });
  assert.notEqual(await m.send('set', 'avatars/a', { img }), 'ok');
  assert.notEqual(await d.send('set', 'avatars/b', { img }), 'ok');
  for (const bad of ['https://x.test/a.jpg', 'data:image/svg+xml;base64,AAAA', 'data:image/jpeg;base64,"><b>', 'data:image/jpeg;base64,' + 'A'.repeat(60_000), 5]) assert.notEqual(await m.send('set', 'avatars/b', { img: bad }), 'ok');
  await d.send('set', 'avatars/a', { img });
  assert.notEqual(await m.send('delete', 'avatars/a'), 'ok');
  assert.equal(await d.send('delete', 'avatars/a'), 'ok');
  assert.ok(!JSON.stringify(await (await dad.req('/api/admin/export')).json()).includes(img));
  assert.equal(await m.send('delete', 'avatars/b'), 'ok');
});

test('照顧對象的照片：大人能換，孩子帳號看不到小朋友和長輩的，備份不含照片', async () => {
  const m = await mum.ws(), d = await dad.ws(), c = await kid.ws(), img = 'data:image/jpeg;base64,/9j/4BBQ';
  for (const col of ['kids', 'elders', 'pets']) {
    const p = col + '/ph';
    assert.equal(await d.send('set', p, { id: 'ph', name: '測試', created: 1 }), 'ok');
    assert.equal(await m.send('update', p, { img }), 'ok');
    await settle();
    assert.deepEqual(d.docs.get(p), { id: 'ph', name: '測試', created: 1, img });
    assert.equal(c.docs.get(p)?.img, col === 'pets' ? img : undefined);
    assert.equal((await kid.ws()).docs.has(p), col === 'pets');
    assert.notEqual(await c.send('update', p, { img }), 'ok');
    for (const bad of ['https://x.test/a.jpg', 'data:image/svg+xml;base64,AAAA', 'data:image/jpeg;base64,"><b>', 'data:image/jpeg;base64,' + 'A'.repeat(60_000), 5]) assert.notEqual(await m.send('update', p, { img: bad }), 'ok');
  }
  const out = await (await dad.req('/api/admin/export')).json();
  assert.ok(out.docs.some(x => x[0] === 'pets' && x[1] === 'ph') && !JSON.stringify(out).includes(img));
  assert.equal(await d.send('update', 'kids/ph', { img: null }), 'ok');
  await settle();
  assert.ok(!('img' in m.docs.get('kids/ph')));
  for (const col of ['kids', 'elders', 'pets']) assert.equal(await d.send('delete', col + '/ph'), 'ok');
});

test('孩子的權限', async () => {
  const d = await dad.ws(), k = await kid.ws();
  await d.send('set', 'kidlog/k1', { id: 'k1', kidId: 'x', date: '2026-12-28', health: ['發燒'] });
  await d.send('set', 'msgs/m1', { id: 'm1', text: '發燒', adult: true });
  await d.send('set', 'tasks/t2', { id: 't2', title: '洗碗', owners: ['c'], n: 1 });
  await settle();
  for (const s of [k, await kid.ws()]) { assert.ok(!s.docs.has('kidlog/k1')); assert.ok(!s.docs.has('msgs/m1')); assert.ok(s.docs.has('tasks/t2')); }
  assert.equal(await k.send('update', 'tasks/t2', { done: true, doneBy: 'c', doneAt: 1 }), 'ok');
  assert.notEqual(await k.send('update', 'tasks/t2', { title: '不用洗' }), 'ok');
  assert.notEqual(await k.send('update', 'tasks/t2', { owners: ['a'] }), 'ok');
  assert.notEqual(await k.send('delete', 'tasks/t2'), 'ok');
  assert.notEqual(await k.send('set', 'pets/p', { name: 'x' }), 'ok');
  assert.equal(await k.send('set', 'tasks/t3', { id: 't3', title: '畫畫', owners: ['a'] }), 'ok');
  assert.deepEqual(k.docs.get('tasks/t3').owners, ['c']);
  assert.equal(await k.send('delete', 'tasks/t3'), 'ok');
  await d.send('set', 'tasks/t4', { id: 't4', title: '倒垃圾', owners: [], req: { from: 'b', to: 'c' } });
  assert.equal(d.docs.get('tasks/t4').req.from, 'a');
  assert.equal(await k.send('update', 'tasks/t4', { owners: ['c'], req: null, due: '2026-12-29' }), 'ok');
});

test('購物清單：全家一起加，記得誰加的、誰買的', async () => {
  const d = await dad.ws(), m = await mum.ws(), k = await kid.ws(), o = await other.ws();
  assert.equal(await k.send('set', 'shop/i1', { title: ' 牛奶 ', by: 'a', at: 1, got: false, priv: 'c', extra: 1 }), 'ok');
  assert.equal(await m.send('set', 'shop/i2', { title: '雞蛋', at: 5 }), 'ok'); // 兩個人同時加，兩項都在
  await settle();
  assert.deepEqual(d.docs.get('shop/i1'), { title: '牛奶', by: 'c', at: 1, got: false, gotBy: null, gotAt: null, weekly: false });
  assert.equal(await m.send('update', 'shop/i1', { got: true, gotBy: 'a', by: 'b', gotAt: 9 }), 'ok');
  await settle(); assert.equal(d.docs.get('shop/i1').gotBy, 'b'); assert.equal(d.docs.get('shop/i1').by, 'c');
  assert.equal(await d.send('update', 'shop/i1', { got: false }), 'ok');
  await settle(); assert.equal(m.docs.get('shop/i1').by, 'a'); assert.equal(m.docs.get('shop/i1').gotBy, null);
  assert.notEqual(await d.send('set', 'shop/i3', { title: '  ' }), 'ok');
  assert.ok(!o.docs.has('shop/i1'));
  // 每週固定：下一次由別人買，就記成那個人
  assert.equal(await d.send('update', 'shop/i2', { weekly: true, got: true, gotAt: 10 }), 'ok');
  assert.equal(await m.send('update', 'shop/i2', { got: true, gotAt: 20 }), 'ok');
  await settle(); assert.equal(d.docs.get('shop/i2').gotBy, 'b'); assert.equal(d.docs.get('shop/i2').weekly, true);
  // 購買紀錄不能冒名，也不能改別人的；點錯時誰都能拿掉
  assert.equal(await k.send('set', 'buys/i2_20', { title: '雞蛋', by: 'a', date: '2026-12-30', at: 20 }), 'ok');
  await settle(); assert.equal(d.docs.get('buys/i2_20').by, 'c');
  assert.notEqual(await d.send('update', 'buys/i2_20', { title: '糖' }), 'ok');
  assert.equal(await m.send('delete', 'buys/i2_20'), 'ok');
  for (const id of ['i1', 'i2']) assert.equal(await k.send('delete', 'shop/' + id), 'ok');
  await settle(); assert.ok(!d.docs.has('shop/i1'));
});

test('照顧：長輩和醫療紀錄孩子看不到，寵物的可以；同一時段不會重複記', async () => {
  const d = await dad.ws(), m = await mum.ws(), k = await kid.ws();
  await d.send('set', 'elders/e1', { name: '外婆' }); await d.send('set', 'pets/pp', { name: '豆豆' });
  assert.equal(await d.send('set', 'meds/m1', { kind: 'elders', who: 'e1', name: '血壓藥' }), 'ok');
  assert.equal(await d.send('set', 'meds/m2', { kind: 'pets', who: 'pp', name: '疫苗' }), 'ok');
  assert.notEqual(await d.send('set', 'meds/m3', { kind: 'pets', who: 'e1', name: 'x' }), 'ok');
  assert.notEqual(await d.send('set', 'meds/m3', { kind: 'tasks', who: 't1', name: 'x' }), 'ok');
  assert.equal(await d.send('update', 'meds/m1', { kind: 'pets', note: '飯後' }), 'ok');
  assert.equal(await m.send('set', 'medlog/m1_x', { medId: 'm1', kind: 'pets', by: 'a', date: '2099-01-01', at: 1 }), 'ok');
  assert.notEqual(await d.send('set', 'medlog/m1_x', { medId: 'm1', by: 'a', date: '2099-01-01', at: 2 }), 'ok');
  await settle();
  assert.equal(d.docs.get('meds/m1').kind, 'elders'); assert.equal(d.docs.get('medlog/m1_x').by, 'b'); assert.equal(d.docs.get('medlog/m1_x').kind, 'elders');
  const k2 = await kid.ws();
  for (const w of [k, k2]) { for (const id of ['elders/e1', 'meds/m1', 'medlog/m1_x']) assert.ok(!w.docs.has(id)); assert.ok(w.docs.has('meds/m2')); }
  assert.notEqual(await k.send('set', 'medlog/m1_y', { medId: 'm1', date: '2099-01-01' }), 'ok');
  assert.notEqual(await k.send('set', 'meds/m4', { kind: 'pets', who: 'pp', name: 'x' }), 'ok');
  assert.equal(await k.send('set', 'medlog/m2_x', { medId: 'm2', date: '2099-01-01' }), 'ok');
  assert.equal(await d.send('delete', 'elders/e1'), 'ok'); // 人刪掉，醫療紀錄一起刪
  await settle(); assert.ok(!m.docs.has('meds/m1') && !m.docs.has('medlog/m1_x')); assert.ok(m.docs.has('medlog/m2_x'));
  await d.send('delete', 'meds/m2'); await settle(); assert.ok(!m.docs.has('medlog/m2_x'));
});

test('匯出再匯入不會覆蓋已有資料', async () => {
  const { docs } = await (await dad.req('/api/admin/export')).json();
  assert.equal((await dad.post('/api/admin/import', { docs })).added, 1); // 只有成員名單會重新合併
  const r = await dad.post('/api/admin/import', { docs: [['tasks', 'new', { title: '匯入' }], ['tasks', 't2', { title: '蓋掉' }], ['evil', 'x', {}], ['tasks', 'z', { priv: 'b' }]] });
  assert.deepEqual([r.added, r.skipped], [1, 3]);
  assert.equal((await dad.ws()).docs.get('tasks/t2').title, '洗碗');
});

const stub = async (ns, name) => { const n = await mf.getDurableObjectNamespace(ns); return n.get(n.idFromName(name)); };
const plus = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);

test('使用狀況頁只有整個程式的管理者能開', async () => {
  const page = await dad.req('/usage');
  assert.match(await page.text(), /<h1>使用狀況/);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.equal((await (await dad.req('/api/family')).json()).usage, true);
  // 別家的家庭管理員、一般成員、孩子、沒登入的人：和不存在的網址沒有差別
  for (const b of [other, mum, kid, new Browser()]) assert.equal((await (await b.req('/usage')).text()).replace(/nonce="[^"]*"/g, ''), (await (await b.req('/no-such-page')).text()).replace(/nonce="[^"]*"/g, ''));
  assert.equal((await (await other.req('/api/family')).json()).usage, undefined);
  assert.equal((await stranger.req('/usage')).headers.get('location'), '/join');
});

test('使用次數只有次數，沒有任何內容', async () => {
  const accounts = await stub('ACCOUNTS', 'all'), { house } = await accounts.who(dad.jar.choresify_session), h = await stub('HOUSE', house);
  await h.flush();
  const before = await accounts.usage(7, null), f = (r, label) => r.features.find(x => x.label === label);
  assert.equal(before.cur.new, 2); assert.equal(before.cur.join, 1); assert.equal(before.cur.device, 1);
  assert.ok(before.cur.fail > 0); assert.ok(before.cur.err > 0); assert.ok(before.total.bytes > 0);
  assert.equal(f(before, '上傳照片').n, 1); assert.equal(f(before, '孩子紀錄').houses, 1);

  const d = await dad.ws();
  await d.send('set', 'tasks/u1', { id: 'u1', title: '祕密標題', owners: [] });
  await d.send('update', 'tasks/u1', { title: '祕密標題二' }); // 修改不算新增
  await d.send('update', 'tasks/u1', { req: { to: 'b' } });
  await d.send('set', 'log/u1', { id: 'u1', date: '2026-12-29' });
  await d.send('set', 'msgs/u1', { id: 'u1', text: '祕密留言' });
  await d.send('set', 'msgs/u2', { id: 'u2', text: '系統訊息', sys: true });
  await settle(); await h.flush(); await h.flush(); // 重送不會重複計算
  const after = await accounts.usage(7, null);
  for (const [label, n] of [['新增家務', 1], ['分派給家人', 1], ['完成家務', 1], ['留言', 1], ['道謝', 0]]) assert.equal(f(after, label).n - f(before, label).n, n, label);
  assert.equal(after.cur.open, before.cur.open); // 半小時內重新連線不重複算
  const html = await (await dad.req('/usage')).text() + JSON.stringify(after);
  for (const secret of ['祕密', '蜘蛛人', '鋼鐵人', '爸', '媽', 'gmail', house]) assert.ok(!html.includes(secret), secret);
  assert.equal((await accounts.usage(7, house)).cur.done, 0);
});

test('回訪比例只算已經過完的週，刪除的家庭也算', async () => {
  const accounts = await stub('ACCOUNTS', 'all'), { today } = await accounts.usage(7, null), born = plus(today, -21);
  await accounts.record('old-1', [{ day: born, k: 'a', what: 'new', n: 1 }, { day: plus(born, 8), k: 'a', what: 'open', n: 1 }]);
  await accounts.record('old-2', [{ day: born, k: 'a', what: 'new', n: 1 }, { day: plus(born, 6), k: 'a', what: 'done', n: 3 }]);
  const r = await accounts.usage(30, null), c = r.cohorts.find(x => x.size === 2 && x.back[0]);
  assert.deepEqual(c.back, [{ of: 2, n: 1 }, { of: 2, n: 0 }, null, null]);
  assert.equal(r.start.done, 2); assert.equal(r.daily.length, 30); assert.equal(r.daily[0].people, undefined); assert.equal(r.prev, null);
});

test('小朋友的星星：幾顆由大人決定，換禮物要大人答應', async () => {
  const d = await dad.ws(), day = new Date().toISOString().slice(0, 10), k = (await kid.ws()).hello.who.k, c = await kid.ws(), S = id => d.docs.get('stars/' + id);
  assert.equal(await d.send('set', 'tasks/st', { id: 'st', title: '擦桌子', kind: 'day', n: 1, owners: [], stars: 2 }), 'ok');
  assert.notEqual(await d.send('update', 'tasks/st', { stars: 9 }), 'ok');
  assert.equal(await d.send('set', 'gifts/g1', { title: '去公園', cost: 2, type: 'fun' }), 'ok');
  assert.notEqual(await d.send('set', 'gifts/g2', { title: '免費', cost: 0 }), 'ok');
  assert.notEqual(await c.send('set', 'gifts/g3', { title: '自己加的', cost: 1 }), 'ok');
  // 孩子不能自己決定星星：沒做就拿、改家務的顆數、自己新增有星星的家務
  assert.notEqual(await c.send('set', 'stars/x', { kind: 'earn', who: k, n: 99 }), 'ok');
  assert.notEqual(await c.send('update', 'tasks/st', { stars: 3 }).then(r => d.docs.get('tasks/st').stars === 2 ? 'kept' : 'ok'), 'ok');
  await c.send('set', 'tasks/mine', { id: 'mine', title: '呼吸', kind: 'day', n: 1, stars: 3 }); await settle();
  assert.equal(d.docs.get('tasks/mine').stars, undefined);
  // 做完得星星，顆數以家務為準，同一件同一天只算一次
  const did = async (ws, id, x = {}) => { assert.equal(await ws.send('set', 'log/' + id, { id, taskId: 'st', title: '擦桌子', date: day, ...x }), 'ok'); return ws.send('set', 'stars/' + id, { kind: 'earn', who: x.kid || k, n: 50 }); };
  assert.equal(await did(c, 's1'), 'ok'); await settle();
  assert.equal(S('s1').n, 2); assert.equal(S('s1').who, k);
  assert.notEqual(await did(c, 's2'), 'ok'); assert.notEqual(await did(c, 's3', { date: '2020-01-01' }), 'ok');
  // 換禮物：不夠不能換，自己不能答應，還沒答應前可以取消
  const ask = id => c.send('set', 'stars/' + id, { kind: 'gift', who: 'a', giftId: 'g1', n: 100, state: 'ok' });
  assert.equal(await ask('r1'), 'ok'); await settle();
  assert.deepEqual([S('r1').n, S('r1').who, S('r1').state], [-2, k, 'ask']);
  assert.equal(await ask('r2'), '星星還不夠');
  assert.notEqual(await c.send('update', 'stars/r1', { state: 'ok' }), 'ok');
  assert.equal(await c.send('delete', 'stars/r1'), 'ok');
  assert.notEqual(await c.send('delete', 'stars/s1'), 'ok');
  assert.equal(await ask('r3'), 'ok');
  assert.equal(await d.send('update', 'stars/r3', { state: 'no', n: -500, who: 'a' }), 'ok'); await settle();
  assert.deepEqual([S('r3').n, S('r3').who], [-2, k]);
  assert.equal(await ask('r4'), 'ok'); assert.equal(await d.send('update', 'stars/r4', { state: 'ok' }), 'ok');
  assert.notEqual(await c.send('delete', 'stars/r4'), 'ok');
  // 大人的手機開小朋友模式：記在「照顧」裡的小朋友身上，孩子帳號看不到別人的星星
  assert.equal(await d.send('set', 'kids/k9', { id: 'k9', name: '小寶' }), 'ok');
  assert.notEqual(await d.send('set', 'log/bad', { id: 'bad', taskId: 'st', date: day, kid: 'nobody' }), 'ok');
  assert.notEqual(await c.send('set', 'log/bad2', { id: 'bad2', taskId: 'st', date: day, kid: 'k9' }), 'ok');
  assert.equal(await d.send('delete', 'log/s1'), 'ok'); await settle(); assert.equal(S('s1'), undefined); // 撤銷完成，星星一起收回
  assert.equal(await did(d, 's4', { kid: 'k9' }), 'ok'); await settle();
  assert.equal(S('s4').who, 'k9'); assert.equal(c.docs.has('stars/s4'), false); assert.equal((await kid.ws()).docs.has('stars/s4'), false);
  // 舊的合成一筆總數，加起來不變
  const old = Date.now() - 90 * 864e5;
  assert.ok(!(await dad.post('/api/admin/import', { docs: [['stars', 'o1', { id: 'o1', kind: 'earn', who: 'k9', n: 3, at: old, state: 'ok' }], ['stars', 'o2', { id: 'o2', kind: 'gift', who: 'k9', n: -1, at: old, state: 'ok' }], ['stars', 'o3', { id: 'o3', kind: 'earn', who: 'k9', n: 3, at: old, state: 'no' }]] })).error);
  await settle(); const d2 = await dad.ws();
  assert.equal(d2.docs.get('stars/sum_k9').n, 2); assert.equal(d2.docs.has('stars/o1'), false);
  assert.equal(await d2.send('delete', 'kids/k9'), 'ok'); await settle(); assert.equal(d2.docs.has('stars/sum_k9'), false); assert.equal(d2.docs.has('stars/s4'), false);
  for (const p of ['tasks/st', 'tasks/mine', 'gifts/g1']) await d2.send('delete', p);
});

test('照顧 BB：餵奶、換片、睡覺', async () => {
  const d = await dad.ws(), m = await mum.ws(), c = await kid.ws(), at = Date.now() - 3600e3, date = new Date(at).toISOString().slice(0, 10), G = i => d.docs.get('babylog/' + i);
  assert.equal(await d.send('set', 'kids/bb', { id: 'bb', name: '小豆', baby: true }), 'ok');
  const add = (s, id, x) => s.send('set', 'babylog/' + id, { id, kidId: 'bb', at, date, ...x });
  assert.equal(await add(d, 'm1', { type: 'milk', kind: 'formula', by: 'b', junk: 1 }), 'ok'); await settle();
  assert.deepEqual(G('m1'), { type: 'milk', kidId: 'bb', kind: 'formula', by: 'a', at, date });
  assert.equal(await m.send('update', 'babylog/m1', { ml: 120, kidId: 'x', by: 'b' }), 'ok'); await settle(); // 另一位大人補奶量，仍算原本那個人記的
  assert.deepEqual([G('m1').ml, G('m1').by, G('m1').kidId], [120, 'a', 'bb']);
  assert.equal(await add(d, 's1', { type: 'sleep', kind: '' }), 'ok');
  assert.equal(await m.send('update', 'babylog/s1', { end: at + 60e3, endBy: 'a' }), 'ok'); await settle();
  assert.deepEqual([G('s1').by, G('s1').endBy, G('s1').end], ['a', 'b', at + 60e3]);
  assert.equal(await m.send('update', 'babylog/s1', { end: null }), 'ok'); await settle(); assert.equal(G('s1').end, undefined);
  for (const bad of [{ type: 'milk', kind: 'tea' }, { type: 'constructor', kind: '' }, { type: 'milk', kind: 'breast', ml: 5000 }, { type: 'nappy', kind: 'pee', at: Date.now() + 864e5 }, { type: 'sleep', kind: '', end: at - 1 }, { type: 'nappy', kind: 'pee', kidId: 'nobody' }]) assert.notEqual(await add(d, 'bad', bad), 'ok');
  assert.ok(![...c.docs.keys(), ...(await kid.ws()).docs.keys()].some(k => k.startsWith('babylog/'))); // 孩子帳號看不到，也不能寫
  assert.notEqual(await add(c, 'k', { type: 'nappy', kind: 'pee' }), 'ok');
  assert.equal(await m.send('delete', 'babylog/s1'), 'ok');
  assert.equal(await d.send('delete', 'kids/bb'), 'ok'); await settle(); assert.equal(G('m1'), undefined);
});

test('離開小朋友模式的密碼：只有大人能設，內容不外流，連錯會鎖住', async () => {
  const set = (b, pin) => b.post('/api/pin', { pin }), check = (b, pin) => b.post('/api/pin/check', { pin });
  assert.match((await check(kid, '1234')).error, /還沒有設定/);
  assert.equal((await set(kid, '1234')).status, 403);
  for (const bad of ['123', '123456789', 'abcd', '', 1234]) assert.ok((await set(dad, bad)).error, String(bad));
  const c = await kid.ws();
  assert.equal((await set(mum, '2468')).ok, true); await settle();
  assert.deepEqual(c.docs.get('meta/lock'), { set: true }); // 只知道有沒有設定
  const all = JSON.stringify([...(await dad.ws()).docs]) + await (await dad.req('/api/admin/export')).text();
  assert.ok(!all.includes('2468') && !/"(hash|salt)"/.test(all));
  assert.notEqual(await c.send('set', 'meta/lock', { set: false }), 'ok');
  assert.equal((await check(kid, '2468')).ok, true);
  assert.match((await check(other, '2468')).error, /還沒有設定/); // 別的家庭各自獨立
  const r = await Promise.all(Array.from({ length: 8 }, () => check(kid, '0000')));
  assert.ok(r.every(x => x.error));
  assert.match((await check(kid, '2468')).error, /請等/); // 鎖住時對的也不行
  assert.equal((await set(dad, '1357')).ok, true); // 忘記或鎖住，大人改一組新的就好
  assert.equal((await check(dad, '2468')).status, 400); assert.equal((await check(dad, '1357')).ok, true);
});

test('家務的過往：最近 12 次隔再久也看得到；撤銷後往前遞補', async () => {
  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), d = await dad.ws(), m = await mum.ws();
  const L = (ws, id, taskId, n, x = {}) => ws.send('set', 'log/' + id, { id, taskId, title: '洗窗簾', date: day(n), at: Date.now() - n * 864e5, ...x });
  assert.equal(await d.send('set', 'tasks/cur', { id: 'cur', title: '洗窗簾', kind: 'every', n: 90, owners: [] }), 'ok');
  assert.equal(await d.send('set', 'tasks/one', { id: 'one', title: '修門', kind: 'once', owners: [] }), 'ok');
  assert.equal(await m.send('set', 'tasks/pcur', { id: 'pcur', title: '秘密', kind: 'every', n: 90, priv: 'b', owners: ['b'] }), 'ok');
  for (let n = 220; n >= 100; n -= 10) assert.equal(await L(m, 'c' + n, 'cur', n), 'ok'); // 13 次
  await L(d, 'o200', 'one', 200); await L(d, 'x200', 'deleted-task', 200); await L(m, 'p200', 'pcur', 200, { priv: 'b' });
  const fresh = await dad.ws(), logs = s => [...s.docs.keys()].filter(k => /^log\/[cxop]\d+$/.test(k)).sort();
  const seen = logs(fresh); assert.equal(seen.length, 12); assert.ok(!seen.includes('log/c220')); assert.equal(fresh.docs.get('log/c100').by, 'b');
  assert.deepEqual(logs(await mum.ws()), [...seen, 'log/p200']);
  assert.equal(await fresh.send('delete', 'log/c100'), 'ok'); await settle();
  assert.equal(logs(fresh).length, 12); assert.ok(fresh.docs.has('log/c220')); assert.ok(!fresh.docs.has('log/c100'));
  // 補記：記得是誰補的，日期不能是未來，不算今天的使用，也不能換星星
  assert.equal(await L(d, 'b1', 'cur', 120, { by: 'b', back: true }), 'ok'); assert.equal(d.docs.get('log/b1').by, 'a');
  assert.notEqual(await L(d, 'b2', 'cur', -5, { back: true }), 'ok');
  assert.notEqual(await L(d, 'b3', 'cur', 5, { back: true, date: '昨天' }), 'ok');
  assert.notEqual(await d.send('update', 'log/b1', { back: false }), 'ok');
});

test('家務連到照顧對象：孩子看不到也改不掉大人連的人；家務刪掉紀錄還在；對象刪掉就不再連', async () => {
  const d = await dad.ws(), k = await kid.ws(), day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), G = (s, p) => s.docs.get(p)?.about;
  await d.send('set', 'pets/ca', { name: '橘子' }); await d.send('set', 'pets/cb', { name: '豆豆' }); await d.send('set', 'kids/cc', { name: '小寶' });
  const T = (ws, id, about, x = {}) => ws.send('set', 'tasks/' + id, { id, title: '洗澡', kind: 'month', owners: [], about, ...x });
  assert.equal(await T(d, 'ab1', ['pets/ca', 'kids/cc', 'pets/ca', 'pets/none', 'tasks/ab1', 5]), 'ok'); assert.deepEqual(G(d, 'tasks/ab1'), ['kids/cc', 'pets/ca']);
  assert.equal(await d.send('update', 'tasks/ab1', { title: '洗香香' }), 'ok'); assert.equal(G(d, 'tasks/ab1').length, 2);
  // 孩子：自己的家務只能連寵物；大人連的小朋友留著
  assert.equal(await T(k, 'ab2', ['pets/ca', 'kids/cc']), 'ok'); assert.deepEqual(G(k, 'tasks/ab2'), ['pets/ca']);
  assert.equal(await d.send('update', 'tasks/ab2', { about: ['kids/cc', 'pets/ca'] }), 'ok');
  assert.equal(await k.send('update', 'tasks/ab2', { about: ['pets/cb'] }), 'ok'); assert.deepEqual(G(d, 'tasks/ab2'), ['kids/cc', 'pets/cb']);
  assert.notEqual(await k.send('update', 'tasks/ab1', { about: [] }), 'ok');
  // 一次性的家務有連到人，隔再久也送；紀錄上的 about 不能自己寫
  await T(d, 'ab3', ['pets/ca'], { title: '剪毛', kind: 'once' });
  await d.send('set', 'log/ab3l', { id: 'ab3l', taskId: 'ab3', title: '剪毛', date: day(200), at: 1, about: ['pets/cb'] }); assert.equal(G(d, 'log/ab3l'), undefined);
  assert.ok((await dad.ws()).docs.has('log/ab3l'));
  assert.equal(await d.send('delete', 'tasks/ab3'), 'ok'); await settle(); assert.deepEqual(G(d, 'log/ab3l'), ['pets/ca']);
  assert.deepEqual(G(await dad.ws(), 'log/ab3l'), ['pets/ca']);
  // 撤銷：完成紀錄就是唯一的一份
  await d.send('set', 'log/ab1l', { id: 'ab1l', taskId: 'ab1', title: '洗香香', date: day(0), at: 2 });
  assert.equal(await d.send('delete', 'log/ab1l'), 'ok'); await settle(); assert.ok(!k.docs.has('log/ab1l'));
  assert.equal(await d.send('delete', 'pets/ca'), 'ok'); await settle();
  assert.deepEqual(G(d, 'tasks/ab1'), ['kids/cc']); assert.deepEqual(G(d, 'log/ab3l'), []); assert.ok(d.docs.has('log/ab3l'));
  assert.equal(await d.send('delete', 'kids/cc'), 'ok'); await settle(); assert.deepEqual(G(k, 'tasks/ab2'), ['pets/cb']); assert.deepEqual(G(d, 'tasks/ab1'), []);
});

test('登出單一裝置、移除成員會立刻生效', async () => {
  const mum2 = new Browser(); await mum2.google('mum');
  const f = await (await mum2.req('/api/family')).json(); assert.equal(f.sessions.length, 2);
  await mum.post('/api/session/end', { sid: f.sid });
  assert.equal((await mum2.req('/api/me')).status, 401); assert.equal((await mum.req('/api/me')).status, 200);
  const m = await mum.ws(), closed = new Promise(ok => m.ws.addEventListener('close', ok));
  assert.ok((await dad.post('/api/admin/remove', { k: 'b' })).ok);
  await closed; assert.equal((await mum.req('/api/me')).status, 401);
  const s = await dad.ws();
  assert.equal(s.docs.get('log/l1').by, 'gone'); assert.equal(s.docs.get('meta/members').b, undefined);
  assert.ok((await dad.post('/api/leave')).error); // 最後一位管理員不能直接離開
});

test('刪除整個家庭', async () => {
  assert.ok((await other.post('/api/admin/delete-house', { confirm: 'x' })).error);
  assert.ok((await other.post('/api/admin/delete-house', { confirm: '刪除' })).ok);
  assert.equal((await other.req('/api/me')).status, 401); assert.equal((await dad.req('/api/me')).status, 200);
  const again = new Browser(); await again.google('other');
  assert.equal((await again.req('/')).headers.get('location'), '/join');
});

test('新家庭預設只有小朋友；匯入有寵物的舊備份會打開寵物', async () => {
  const b = new Browser(); await b.google('newhome'); await b.post('/api/join', { houseName: '新家', name: '新' });
  const f = async () => (await b.ws()).docs.get('meta/members').features;
  assert.deepEqual(await f(), { pets: false, kids: true, photos: false });
  const imp = docs => b.post('/api/admin/import', { docs });
  assert.ok(!(await imp([['meta', 'members', { a: { name: 'x' }, features: { pets: false } }], ['pets', 'p0', { name: '舊' }]])).error);
  assert.equal((await f()).pets, false);
  assert.ok(!(await imp([['pets', 'p1', { name: '橘子' }]])).error);
  assert.deepEqual(await f(), { pets: true, kids: true, photos: false });
});
