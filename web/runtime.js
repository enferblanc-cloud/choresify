// 在 claude.ai 以外的地方，提供頁面需要的 claude.use('db') 和 claude.use('assets')，
// 背後接 src/index.js 的 Worker。登入的人是誰放在 window.choresify.who。在 claude.ai 上執行時什麼都不做。
(() => {
  if (window.claude?.use) return;
  const cache = new Map(), listeners = new Set(), pending = new Map();
  let ws = null, live = false, seq = 0, delay = 500, lastSeen = 0, retry = 0, started;
  const first = new Promise(r => { started = r; });
  const col = c => cache.get(c) || cache.set(c, new Map()).get(c);
  const fire = c => { for (const l of [...listeners]) if (!c || l.col === c) l.run(); };

  async function api(path, data) {
    const r = await fetch('/api/' + path, data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(out.error || '沒有成功，請再試一次');
    return out;
  }
  function drop() {
    if (ws) { ws.onopen = ws.onmessage = ws.onclose = null; try { ws.close(); } catch {} }
    ws = null; live = false;
    for (const p of pending.values()) p.no(Error('disconnected'));
    pending.clear();
  }
  function connect() {
    clearTimeout(retry); drop();
    lastSeen = Date.now();
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws${document.hidden ? '?bg' : ''}`);
    ws.onmessage = e => {
      lastSeen = Date.now();
      if (e.data === 'pong') return;
      const m = JSON.parse(e.data);
      if (m.t === 'hello') {
        const was = window.choresify?.who;
        if (was && (was.k !== m.who.k || was.role !== m.who.role)) { location.reload(); return; } // 身分被改了，整頁重新整理
        window.choresify = { who: m.who, api };
        cache.clear();
        for (const [c, id, data] of m.docs) col(c).set(id, data);
        live = true; delay = 500; started(); fire();
      } else if (m.t === 'set') { col(m.col).set(m.id, m.data); fire(m.col); }
      else if (m.t === 'del') { col(m.col).delete(m.id); fire(m.col); }
      else { const p = pending.get(m.n); pending.delete(m.n); if (p) m.t === 'ok' ? p.ok() : p.no(Error(m.msg)); }
    };
    ws.onclose = async () => {
      drop();
      try { if ((await fetch('/api/me')).status === 401) { location.reload(); return; } } catch {}
      retry = setTimeout(connect, delay); delay = Math.min(delay * 2, 15000);
    };
  }
  // 手機休眠後連線常常已經斷了，但瀏覽器不會通知
  setInterval(() => {
    if (document.hidden || !ws) return;
    if (Date.now() - lastSeen > 45000) connect(); else if (live) ws.send('ping');
  }, 20000);
  const wake = () => { if (!document.hidden && (!live || Date.now() - lastSeen > 25000)) { delay = 500; connect(); } };
  document.addEventListener('visibilitychange', wake);
  addEventListener('online', wake);

  function send(op, c, id, data) {
    return new Promise((ok, no) => {
      if (!live) return no(Error('offline'));
      const n = ++seq, t = setTimeout(() => { pending.delete(n); no(Error('timeout')); }, 10000);
      pending.set(n, { ok: () => { clearTimeout(t); ok(); }, no: e => { clearTimeout(t); no(e); } });
      ws.send(JSON.stringify({ n, op, col: c, id, data }));
    });
  }
  function listen(c, make, cb) {
    const l = { col: c, run: () => { try { cb(make()); } catch (e) { console.error(e); } } };
    listeners.add(l);
    queueMicrotask(() => { if (listeners.has(l)) l.run(); });
    return () => listeners.delete(l);
  }
  const copy = x => structuredClone(x);
  const OPS = { '==': (a, b) => a === b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '<': (a, b) => a < b };
  const query = (c, tests) => ({
    where: (f, op, v) => query(c, [...tests, d => OPS[op](d[f], v)]),
    onSnapshot: cb => listen(c, () => ({
      docs: [...col(c)].filter(([, d]) => tests.every(t => t(d))).map(([id, d]) => ({ id, exists: true, data: () => copy(d) })),
      metadata: { fromCache: false },
    }), cb),
  });
  const db = {
    collection: c => query(c, []),
    doc(path) {
      const i = path.indexOf('/'), c = path.slice(0, i), id = path.slice(i + 1);
      return {
        set: d => send('set', c, id, d),
        update: d => send('update', c, id, d),
        delete: () => send('delete', c, id),
        onSnapshot: cb => listen(c, () => { const d = col(c).get(id); return { id, exists: !!d, data: () => d && copy(d), metadata: { fromCache: false } }; }, cb),
      };
    },
  };
  const assets = {
    async upload(blob) {
      const r = await fetch('/api/photo', { method: 'POST', headers: { 'Content-Type': blob.type || 'image/jpeg' }, body: blob });
      if (!r.ok) throw Error(r.status === 401 ? '請重新整理後登入' : await r.text());
      return r.json();
    },
  };
  connect();
  window.claude = { ...window.claude, use: async what => { await first; return what === 'db' ? db : what === 'assets' ? assets : null; } };
})();
