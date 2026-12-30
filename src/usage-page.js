// 管理者的使用狀況頁：伺服器直接畫好，瀏覽器只負責圖表提示
const STYLE = `:root{color-scheme:light dark;--bg:light-dark(#fdfaf4,#363a66);--card:light-dark(#fff,#464c80);--ink:light-dark(#3d405b,#fff8ef);--soft:light-dark(#5f627d,#d9daf0);--line:light-dark(#eee4d4,#5f659c);--s1:light-dark(#3f6fa8,#5b8fc9);--s2:light-dark(#c2553c,#d9694d);--focus:light-dark(#c2553c,#f2cc8f)}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 Huninn,"PingFang TC","Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif}
main{max-width:960px;margin:0 auto;padding:20px 16px 48px}h1{font-size:26px;line-height:1.3;margin:0}h2{font-size:19px;line-height:1.4;margin:0}p{margin:0}.soft{color:var(--soft);font-size:14px}
a{color:inherit}a:focus-visible,summary:focus-visible,svg:focus-visible,.scroll:focus-visible{outline:3px solid var(--focus);outline-offset:2px;border-radius:12px}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px}.back{flex:none;display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:999px;background:var(--card);text-decoration:none}
.pick{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}.pick a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:999px;background:var(--card);text-decoration:none;border:2px solid var(--line)}.pick a[aria-current]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.card{background:var(--card);border-radius:22px;padding:18px;margin-top:14px}.tiles{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}.tiles .card{margin:0;padding:14px 16px}.tiles b{display:block;font-size:32px;line-height:1.25}
.two{display:grid;gap:0 14px}@media(min-width:760px){.tiles{grid-template-columns:repeat(4,1fr)}.two{grid-template-columns:1fr 1fr}}
.key{display:flex;flex-wrap:wrap;gap:4px 18px;margin:8px 0;font-size:14px}.key svg{width:18px;height:10px;margin-right:6px}
.plot{position:relative}.plot svg{display:block;width:calc(100% - 36px);height:178px;margin-left:36px;overflow:visible;touch-action:pan-y}.grid{stroke:var(--line);stroke-width:1}.l1{stroke:var(--s1)}.l2{stroke:var(--s2)}.l1,.l2{stroke-width:2;stroke-linecap:round}.d1{fill:var(--s1)}.d2{fill:var(--s2)}.d1,.d2{stroke:var(--card);stroke-width:2}.cross{stroke:var(--soft);stroke-width:1}.plot text{fill:var(--soft);font-size:12px}
.tip{position:absolute;top:0;pointer-events:none;background:var(--ink);color:var(--bg);border-radius:12px;padding:8px 12px;font-size:14px;line-height:1.5;white-space:pre;z-index:1}[hidden]{display:none!important}.ends{display:flex;justify-content:space-between;font-size:13px;color:var(--soft);margin-left:36px}
.rows{list-style:none;margin:12px 0 0;padding:0}.rows li{margin:0 0 12px}.rows .r{display:flex;justify-content:space-between;gap:12px}.rows svg{display:block;width:100%;height:12px;margin:3px 0}.track{fill:var(--line)}.fill{fill:var(--s1)}
.scroll{overflow-x:auto}table{border-collapse:separate;border-spacing:2px;width:100%;font-variant-numeric:tabular-nums;margin-top:10px}th,td{padding:8px 10px;text-align:right;white-space:nowrap}th{font-weight:400;font-size:14px;color:var(--soft)}th:first-child,td:first-child{text-align:left}
@media(max-width:480px){th,td{padding:8px 3px}th{font-size:13px}.soft.h{font-size:13px}}.h{text-align:center;border-radius:8px}.h0{background:light-dark(#eef2f8,#363a5e)}.h1{background:light-dark(#d5e2f1,#3b4a74)}.h2{background:light-dark(#abc5e2,#41608f)}.h3{background:light-dark(#3f6fa8,#a9c8ea);color:light-dark(#fff,#363a66)}
dl{display:grid;grid-template-columns:1fr auto;gap:8px 16px;margin:12px 0 0}dd{margin:0;text-align:right}summary{cursor:pointer;padding:10px 0}details ul{margin:0;padding-left:20px}`;

const num = n => n.toLocaleString('en-US'), md = d => `${+d.slice(5, 7)}/${+d.slice(8)}`, pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const size = b => b < 1e6 ? `${Math.ceil(b / 1e3)} KB` : b < 1e9 ? `${(b / 1e6).toFixed(1)} MB` : `${(b / 1e9).toFixed(2)} GB`;
const bar = p => `<svg aria-hidden="true"><rect class="track" width="100%" height="12" rx="4"/>${p ? `<rect class="fill" width="${p}%" height="12" rx="4"/>` : ''}</svg>`;

function chart(daily) {
  const H = 170, top = Math.max(1, ...daily.map(d => d.people || 0)), step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 1e4, 1e5].find(s => s * 4 >= top), max = Math.ceil(top / step) * step;
  const x = i => (1 + (daily.length < 2 ? 0 : i / (daily.length - 1)) * 98).toFixed(2) + '%', y = v => (H - v / max * (H - 14)).toFixed(1);
  const line = (f, c) => daily.map((d, i) => i && d[f] !== undefined && daily[i - 1][f] !== undefined ? `<line class="${c}" x1="${x(i - 1)}" y1="${y(daily[i - 1][f])}" x2="${x(i)}" y2="${y(d[f])}"/>` : '').join('');
  const end = daily.length - 1, last = daily[end];
  return `<div class="plot" id="plot"><svg tabindex="0" role="img" aria-label="每天使用的人數與家庭數折線圖，數字在下方的每日表格">
${Array.from({ length: max / step + 1 }, (_, i) => `<line class="grid" x1="0" x2="100%" y1="${y(i * step)}" y2="${y(i * step)}"/><text x="-36" y="${+y(i * step) + 4}">${num(i * step)}</text>`).join('')}
${line('people', 'l1')}${line('houses', 'l2')}<circle class="d1" cx="${x(end)}" cy="${y(last.people)}" r="5"/><circle class="d2" cx="${x(end)}" cy="${y(last.houses)}" r="5"/><line class="cross" id="cross" y1="0" y2="${H}" visibility="hidden"/></svg><div class="tip" id="tip" hidden></div></div>
<div class="ends"><span>${md(daily[0].day)}</span><span>${md(last.day)}</span></div>`;
}

const SCRIPT = `const D=JSON.parse(document.getElementById('data').textContent),plot=document.getElementById('plot'),svg=plot.querySelector('svg'),tip=document.getElementById('tip'),cross=document.getElementById('cross');let at=D.length-1;
function show(i){at=Math.max(0,Math.min(D.length-1,i));const d=D[at],x=1+(D.length<2?0:at/(D.length-1))*98;cross.setAttribute('x1',x+'%');cross.setAttribute('x2',x+'%');cross.setAttribute('visibility','visible');
tip.textContent=d.day+'\\n'+(d.people===undefined?'還沒開始記錄':d.people+' 人\\n'+d.houses+' 個家庭\\n完成 '+d.done+' 件家務');tip.hidden=false;const w=plot.clientWidth,px=36+(w-36)*x/100;tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,px>w/2?px-tip.offsetWidth-10:px+10))+'px'}
function hide(){tip.hidden=true;cross.setAttribute('visibility','hidden')}
function move(e){const r=svg.getBoundingClientRect();show(Math.round(((e.clientX-r.left)/r.width*100-1)/98*(D.length-1)))}
svg.addEventListener('pointermove',move);svg.addEventListener('pointerdown',move);svg.addEventListener('pointerleave',hide);svg.addEventListener('focus',()=>show(at));svg.addEventListener('blur',hide);
svg.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(at+(e.key==='ArrowLeft'?-1:1))}else if(e.key==='Escape')hide()});`;

export function usagePage(r, { days, own, hasHouse }) {
  const nonce = crypto.randomUUID(), { cur, prev, total } = r;
  const link = (d, o) => `/usage?days=${d}${o ? '' : '&own=0'}`;
  const delta = f => { if (!prev) return '還沒有前期可以比較'; const n = cur[f] - prev[f]; return n ? `比前 ${days} 天${n > 0 ? '多' : '少'} ${num(Math.abs(n))}` : `和前 ${days} 天一樣`; };
  const tile = (label, f) => `<div class="card"><span>${label}</span><b>${num(cur[f])}</b><p class="soft">${delta(f)}</p></div>`;
  const row = (label, n, of, note) => `<li><div class="r"><span>${label}</span><span>${pct(n, of)}%</span></div>${bar(pct(n, of))}<p class="soft">${note}</p></li>`;
  const list = pairs => `<dl>${pairs.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
  const time = new Intl.DateTimeFormat('zh-TW', { timeZone: r.tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(r.at);
  const heat = c => { if (!c) return '<td class="h soft">未滿</td>'; const p = pct(c.n, c.of); return `<td class="h h${p >= 75 ? 3 : p >= 50 ? 2 : p >= 25 ? 1 : 0}">${p}%</td>`; };

  const body = `<div class="top"><h1>使用狀況</h1><a class="back" href="/">回到程式</a></div>
<p class="soft">從 ${r.since} 開始記錄，更新到今天 ${time}（${r.tz}）。各家的動作最多晚 10 分鐘出現。</p>
<nav class="pick" aria-label="選擇範圍">${[7, 30, 90].map(d => `<a href="${link(d, own)}"${d === days ? ' aria-current="true"' : ''}>近 ${d} 天</a>`).join('')}${hasHouse ? `<a href="${link(days, !own)}"${own ? '' : ' aria-current="true"'}>${own ? '排除我的家庭' : '已排除我的家庭'}</a>` : ''}</nav>
<section class="tiles" aria-label="重點數字">${tile('有使用的家庭', 'houses')}${tile('有使用的人', 'people')}${tile('完成的家務', 'done')}${tile('新建立的家庭', 'new')}</section>
<section class="card"><h2>每天有多少人在用</h2><p class="key"><span><svg aria-hidden="true"><line class="l1" x1="1" x2="17" y1="5" y2="5"/></svg>人</span><span><svg aria-hidden="true"><line class="l2" x1="1" x2="17" y1="5" y2="5"/></svg>家庭</span></p>${chart(r.daily)}
<details><summary>看每日數字</summary><div class="scroll" tabindex="0" role="region" aria-label="每日數字"><table><thead><tr><th scope="col">日期</th><th scope="col">人</th><th scope="col">家庭</th><th scope="col">完成家務</th></tr></thead><tbody>${r.daily.filter(d => d.people !== undefined).reverse().map(d => `<tr><td>${d.day}</td><td>${num(d.people)}</td><td>${num(d.houses)}</td><td>${num(d.done)}</td></tr>`).join('')}</tbody></table></div></details></section>
<div class="two"><section class="card"><h2>哪些功能有人用</h2><p class="soft">有使用的家庭中，多少比例用過這個功能。</p>${cur.houses ? `<ul class="rows">${r.features.map(f => row(f.label, f.houses, cur.houses, `${num(f.houses)} 個家庭，共 ${num(f.n)} 次`)).join('')}</ul>` : '<p>這段期間還沒有人使用。</p>'}</section>
<div><section class="card"><h2>新家庭有沒有用起來</h2><p class="soft">這段期間建立的 ${num(r.start.made)} 個家庭，到今天為止。</p>${r.start.made ? `<ul class="rows">${row('完成過家務', r.start.done, r.start.made, `${num(r.start.done)} 個家庭`)}${row('兩人以上在用', r.start.pair, r.start.made, `${num(r.start.pair)} 個家庭`)}</ul>` : '<p>這段期間沒有新家庭。</p>'}</section>
<section class="card"><h2>登入與加入</h2>${list([['第一次登入的帳號', num(cur.signup)], ['建立家庭', num(cur.new)], ['送出的邀請', num(cur.invite)], ['接受邀請加入', num(cur.join)], ['孩子用連結加入', num(cur.device)], ['刪除的家庭', num(cur.closed)]])}</section>
<section class="card"><h2>有沒有出問題</h2>${list([['登入次數', num(cur.login)], ['登入沒有完成', num(cur.fail)], ['操作失敗', num(cur.err)]])}<p class="soft">登入沒有完成包含自己按取消的人。</p></section>
<section class="card"><h2>目前規模</h2>${list([['家庭', num(total.houses)], ['有帳號的成員', num(total.people)], ['等待接受的邀請', num(total.invites)], ['資料與照片空間', size(total.bytes)], ...r.devices.map(d => [`近 30 天用${/^[A-Z]/i.test(d.label) ? ' ' : ''}${d.label}`, `${num(d.n)} 人`])])}</section></div></div>
<section class="card"><h2>新家庭之後還會回來嗎</h2><p class="soft">每一列是同一週建立的家庭，數字是之後那一週還有使用的比例。「未滿」表示那一週還沒過完。</p>${r.cohorts.length ? `<div class="scroll" tabindex="0" role="region" aria-label="回訪比例"><table><thead><tr><th scope="col">建立的那週</th><th scope="col">家庭數</th>${[1, 2, 3, 4].map(w => `<th scope="col" class="h">${w} 週後</th>`).join('')}</tr></thead><tbody>${r.cohorts.map(c => `<tr><td>${md(c.week)} 起</td><td>${num(c.size)}</td>${c.back.map(heat).join('')}</tr>`).join('')}</tbody></table></div>` : '<p>開始記錄後還沒有新家庭。</p>'}</section>
<section class="card"><details><summary>這些數字怎麼算</summary><ul><li>當天打開過程式，或做過上面任一個動作，就算有使用。半小時內重新打開算同一次。</li><li>完成的家務是按下完成的次數，事後取消不會扣掉。</li><li>這裡只有次數，看不到家庭名稱、成員名字、Email、家務或留言內容。</li><li>登入次數、第一次登入和登入沒有完成，不受「排除我的家庭」影響。</li><li>每日紀錄保留 400 天。</li></ul></details></section>`;
  return new Response(`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>使用狀況 · Choresify</title><style nonce="${nonce}">${STYLE}</style></head><body><main>${body}</main><script type="application/json" id="data" nonce="${nonce}">${JSON.stringify(r.daily)}</script><script nonce="${nonce}">${SCRIPT}</script><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Huninn&display=swap"></body></html>`, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` },
  });
}
