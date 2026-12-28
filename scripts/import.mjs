// 把 data/*.json 備份匯入網站：npm run import -- https://choresify.<帳號>.workers.dev
// 已經存在的資料不會被覆蓋，所以重複執行是安全的。
import { readdirSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const origin = new URL(process.argv[2] || 'http://localhost:8787').origin;
const dir = new URL('../data/', import.meta.url);
const ask = q => new Promise(ok => {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  process.stdout.write(q);
  rl._writeToOutput = () => {}; // 不把密碼顯示在畫面上
  rl.question('', a => { rl.close(); console.log(); ok(a); });
});
const passcode = process.env.HOUSE_PASSCODE || await ask('家庭密碼：');

const r = await fetch(origin + '/login', { method: 'POST', redirect: 'manual', headers: { Origin: origin }, body: new URLSearchParams({ passcode }) });
if (r.status !== 303) { console.error(r.status === 401 ? '密碼不對' : `登入失敗（${r.status}）`); process.exit(1); }
const cookie = r.headers.get('set-cookie').split(';')[0];

const docs = readdirSync(dir).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(readFileSync(new URL(f, dir), 'utf8')).map(x => [f.slice(0, -5), x.id, x.data]));
const ws = new WebSocket(origin.replace(/^http/, 'ws') + '/api/ws', { headers: { Cookie: cookie, Origin: origin } });
let added = 0, done = 0, failed = 0;
ws.onerror = () => { console.error('連線失敗'); process.exit(1); };
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.t === 'hello') { if (!docs.length) process.exit(0); docs.forEach(([col, id, data], n) => ws.send(JSON.stringify({ n, op: 'create', col, id, data }))); return; }
  if (m.t === 'set') { added++; return; }
  if (m.t === 'err') { failed++; console.error(docs[m.n]?.slice(0, 2).join('/'), m.msg); }
  if ((m.t === 'ok' || m.t === 'err') && ++done === docs.length) { console.log(`完成：新增 ${added} 筆，略過 ${docs.length - added - failed} 筆，失敗 ${failed} 筆`); process.exit(failed ? 1 : 0); }
};
