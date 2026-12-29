// 還沒登入的人看到的入口首頁，以及隱私說明。登入後 / 會直接是 Choresify 應用程式（見 index.js）。
import { ICONS, MARK, PIECES, THEME, WORD } from './logo.js';
import { esc, FONT, GOOGLE, inapp } from './pages.js';

const TITLE = 'Choresify 家務分工｜全家人一起分擔家事';
const DESC = '和家人一起分配家務的網頁。誰負責、做完沒、還差哪些，打開手機就看得到。用 Google 帳號登入，每個家庭的資料各自獨立。';

/* 顏色在 logo.js 的 THEME。色塊在深色模式維持明亮，只有底色換成夜晚的顏色。 */
const duo = k => `light-dark(${THEME[k].join()})`;
const STYLE = `
:root{color-scheme:light dark;--bg:${duo('bg')};--ink:${duo('ink')};--soft:${duo('soft')};--line:${duo('line')};--sky:${duo('sky')};--navy:${THEME.dark};--foot:${duo('foot')};--link:${duo('link')};${THEME.band.map((c, i) => `--b${i + 1}:${c}`).join(';')}}
*{box-sizing:border-box;min-width:0}html{scroll-behavior:smooth;scroll-padding-top:84px}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.7 "PingFang TC","Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif;overflow-x:clip}
h1,h2,h3,nav,.btn,.go,summary,.route b,.who{font-family:Huninn,"PingFang TC","Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif}
h1,h2,h3,.route b,summary{word-break:keep-all;overflow-wrap:anywhere}h1,h2,h3{line-height:1.2;margin:0;text-wrap:balance}h1{font-size:clamp(44px,7.2vw,84px);line-height:1.08}h2{font-size:clamp(30px,4.2vw,48px)}h3{font-size:22px}p{margin:0;text-wrap:pretty}
a{color:inherit}img{display:block;max-width:100%;height:auto}[hidden]{display:none!important}
:focus-visible{outline:3px solid light-dark(var(--navy),#fff);outline-offset:3px;border-radius:6px}.band :focus-visible{outline-color:var(--navy)}footer :focus-visible{outline-color:#fff}
.in{max-width:1180px;margin:0 auto;padding-inline:20px}
.skip{position:absolute;left:-999px;z-index:9;background:#fff;color:var(--navy);padding:12px 18px}.skip:focus{left:12px;top:12px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 22px;border-radius:14px;background:var(--navy);color:#fff;text-decoration:none;font-size:17px}
.btn:hover{background:${THEME.hover}}.go{display:inline-flex;align-items:center;justify-content:center;gap:12px;min-height:56px;padding:0 26px;border-radius:14px;background:#fff;color:#1f1f1f;border:1px solid #747775;text-decoration:none;font-size:18px}.go svg{width:22px;height:22px}.go:hover{background:#f6f6f6}

.top{position:sticky;top:0;z-index:5;background:var(--sky)}
.top .in{display:flex;align-items:center;gap:8px;min-height:68px}
.brand{display:flex;align-items:center;gap:10px;margin-right:auto;text-decoration:none;color:var(--ink);min-height:48px}.brand .mark{width:43px;height:40px}.brand .word{width:131px;height:30px;margin-top:5px}
.top nav{display:flex;gap:2px}.top nav a{padding:10px 14px;text-decoration:none;border-radius:12px;min-height:44px}.top nav a:hover{text-decoration:underline;text-underline-offset:5px}
.top nav a[aria-current]{background:var(--bg)}
.top .btn{min-height:44px}.btn,.menu{white-space:nowrap}.menu{display:none}

.hero{position:relative;background:var(--sky);padding:32px 0 92px;margin-bottom:12px}
.hero .in{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:40px;align-items:center}
.lead{font-size:20px;margin:24px 0 32px;max-width:27em}.cta{display:flex;flex-wrap:wrap;gap:14px 26px;align-items:center}.cta .more{padding:12px 0;text-underline-offset:5px}
.fine{font-size:15px;color:var(--soft);margin-top:18px}.err{margin-top:16px;font-weight:600;color:light-dark(#a3202f,#ffd0cb)}
.play{text-align:center}.house{width:100%;max-width:min(470px,max(320px,56vh));margin:auto;display:block;overflow:visible}
.house .ico{fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.house g{transform-box:view-box;transition:transform .55s cubic-bezier(.3,1.5,.5,1)}
.house .p1{animation:b .9s cubic-bezier(.3,1.3,.5,1) backwards}.house .p2{animation:r .9s .12s cubic-bezier(.3,1.3,.5,1) backwards}.house .p3{animation:y .9s .24s cubic-bezier(.3,1.3,.5,1) backwards}
@keyframes b{from{transform:translate(-46px,-30px) rotate(-7deg)}}@keyframes r{from{transform:translate(46px,-30px) rotate(6deg)}}@keyframes y{from{transform:translate(-46px,34px) rotate(5deg)}}
.house .p4{transform-origin:255px 264px}.house .p4.off{transform:translate(38px,42px) rotate(3deg)}.play.live .p4{cursor:pointer}
.who{list-style:none;margin:16px auto 0;padding:0;max-width:470px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;line-height:1.35}.who b{display:block;font-weight:400;font-size:19px}.who span{font-size:15px;color:var(--soft)}
.who li::before{content:"";display:block;height:6px;border-radius:6px;background:var(--p);margin-bottom:8px}.mark path:first-child,.house .p1>path:first-child{fill:light-dark(${THEME.p[0]},${THEME.p1dark})}.last .mark path:first-child{fill:${THEME.p[0]}}footer .mark path:first-child{fill:${THEME.p1dark}}.house .p1 .ico{stroke:light-dark(#fff,var(--navy))}${THEME.p.map((c, i) => `.who .p${i + 1}{--p:${c}}`).join('')}.who .p1{--p:light-dark(${THEME.p[0]},${THEME.p1dark})}.who li.open::before{border-radius:0;background:repeating-linear-gradient(90deg,var(--soft) 0 9px,transparent 9px 15px)}
.play p{min-height:28px;margin:18px 0 10px}button.btn{border:0;cursor:pointer}

.knob{position:absolute;top:calc(100% - 7px);width:188px;height:112px;z-index:2;pointer-events:none;right:12%}
.knob .gap{fill:none;stroke:var(--bg);stroke-width:12}
.routes{padding:128px 0 88px}.routes h2{margin-bottom:28px}
.routes ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:32px}
.route{display:block;text-decoration:none;height:100%}.route svg{width:58px;height:58px;display:block;margin-bottom:14px;transition:transform .2s}.route:hover svg{transform:translateY(-5px)}
.route b{display:block;font-size:21px;font-weight:400;line-height:1.35;margin-bottom:6px;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:6px}.route span{font-size:16px;color:var(--soft)}

.band{position:relative;color:var(--navy);background:var(--c);padding:120px 0 104px;margin-bottom:12px}
.band.b1{--c:var(--b1)}.band.b2{--c:var(--b2)}.band.b3{--c:var(--b3)}
.band .in{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:56px;align-items:center}.band.flip .txt{order:2}
.band .txt>p{margin:18px 0 26px;font-size:18px}.band dl{margin:0;display:grid;gap:18px}.band dt{font-weight:700}.band dd{margin:0}
.shots{display:flex;justify-content:center;gap:24px}.shots figure{margin:0;flex:0 1 270px}.shots figure+figure{margin-top:56px}
.shots img{width:100%;border-radius:30px;border:7px solid var(--navy);background:#fdf8f4}
.band:nth-of-type(even) .knob{right:auto;left:10%}

.start{padding:128px 0 96px}.start ol{list-style:none;padding:0;margin:40px 0 0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:36px;counter-reset:s}
.start li{counter-increment:s}.start li::before{content:counter(s);display:grid;place-items:center;width:52px;height:52px;border-radius:50%;font:24px/1 Huninn,system-ui,sans-serif;color:var(--navy);margin-bottom:16px}
.start li:nth-child(1)::before{background:var(--b1)}.start li:nth-child(2)::before{background:var(--b2)}.start li:nth-child(3)::before{background:var(--b3)}.start h3{margin-bottom:8px}
.invite{margin-top:48px;padding-top:32px;border-top:2px solid var(--line);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:12px 36px}
.privacy{background:var(--sky);padding:88px 0}.privacy .in,.faq .in{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:36px}
.privacy ul{margin:0;padding:0;list-style:none;display:grid;gap:22px}.privacy li b{display:block;font-size:19px}.privacy a,.invite a,.faq a,.doc a{color:var(--link);text-underline-offset:4px}
.faq{padding:88px 0}.faq details{border-bottom:2px solid var(--line)}.faq details:first-child{border-top:2px solid var(--line)}
.faq summary{cursor:pointer;padding:18px 40px 18px 0;font-size:20px;line-height:1.4;list-style:none;position:relative}.faq summary::-webkit-details-marker{display:none}
.faq summary::after{content:"";position:absolute;right:8px;top:24px;width:10px;height:10px;border:solid currentColor;border-width:0 3px 3px 0;transform:rotate(45deg);transition:transform .2s}.faq details[open] summary::after{transform:translateY(6px) rotate(225deg)}
.faq details p{padding:0 40px 20px 0}
.last{background:var(--b2);color:var(--navy);padding:80px 0;text-align:center}.last .mark{width:130px;height:121px;margin:0 auto 24px;display:block}.last h2{margin-bottom:28px}.last .fine{color:var(--navy)}.last .err{color:#8f1a28}

footer{background:var(--foot);color:#fff;padding:60px 0 32px}footer .cols{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:32px}
footer .brand{color:#fff;margin-bottom:12px}footer p{color:#ffffffd9;font-size:16px;max-width:22em}footer h2{font-size:17px;margin:12px 0 6px}
footer ul{list-style:none;margin:0;padding:0}footer li a{display:inline-flex;align-items:center;min-height:44px;text-underline-offset:5px;overflow-wrap:anywhere}footer small{display:block;margin-top:40px;color:#ffffffd9;font-size:14px}

.doc{max-width:760px;margin:0 auto;padding:56px 20px 88px}.doc h1{font-size:clamp(34px,5vw,52px);margin-bottom:20px}.doc h2{font-size:24px;margin:40px 0 10px}.doc ul{padding-left:1.3em;margin:0}.doc li{margin:6px 0}

@media(max-width:900px){
.top nav{display:none;position:absolute;top:100%;left:0;right:0;flex-direction:column;background:var(--sky);padding:4px 20px 18px}.top nav.open{display:flex}.top nav a{padding:12px 14px;font-size:19px}
.menu{display:inline-flex;align-items:center;min-height:44px;padding:0 12px;border:0;background:none;color:inherit;font:17px Huninn,"PingFang TC","Microsoft JhengHei",system-ui,sans-serif;cursor:pointer;border-radius:12px}
.hero{padding-top:16px}.hero .in,.band .in,.privacy .in,.faq .in,.invite{grid-template-columns:minmax(0,1fr)}.band.flip .txt{order:0}
.routes ul{grid-template-columns:repeat(2,minmax(0,1fr))}.start ol{grid-template-columns:minmax(0,1fr)}footer .cols{grid-template-columns:repeat(2,minmax(0,1fr))}footer .cols>div:first-child{grid-column:1/-1}.house{max-width:420px}}
@media(max-width:600px){.brand{gap:8px}.menu{padding:0 8px}.brand .mark{width:36px;height:34px}.brand .word{width:105px;height:24px}.top .in{padding-inline:16px}.top .btn{padding:0 16px}.lead{font-size:18px;margin:18px 0 24px}.cta .go{width:100%}.hero{padding-bottom:72px}.play{padding-inline:14px}
.knob{width:132px;height:79px}.routes{padding:92px 0 64px}.routes ul{gap:28px 20px}.band{padding:84px 0 72px}.band .in{gap:40px}.shots{gap:12px}.shots img{border-width:5px;border-radius:20px}.shots figure+figure{margin-top:32px}.start{padding:100px 0 72px}.privacy,.faq{padding:64px 0}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{animation:none!important;transition:none!important}}`;

const knob = c => `<svg class="knob" viewBox="197 180 112 67" aria-hidden="true"><path class="gap" d="M231.2 184C236.2 184 239.2 188 239.2 193.2C239.2 198.7 233.8 202.6 233.8 211A19.4 19.4 0 0 0 272.6 211C272.6 202.6 267.2 198.7 267.2 193.2C267.2 188 270.2 184 275.2 184"/><path fill="${c}" d="M197 180H309V184H275.2C270.2 184 267.2 188 267.2 193.2C267.2 198.7 272.6 202.6 272.6 211A19.4 19.4 0 0 1 233.8 211C233.8 202.6 239.2 198.7 239.2 193.2C239.2 188 236.2 184 231.2 184H197z"/></svg>`;

// 首屏的家：每一塊是一件家務，負責的人列在圖下方，最後一塊等訪客自己拼上。
// viewBox 比標誌大一圈，拆開的那一塊才不會蓋到下面的字
const CHORES = {
  p1: ['煮飯', '小美', 122, 90, 'M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2 10h20M9 6.5c0-1.5 1-1.5 1-3M14 6.5c0-1.5 1-1.5 1-3'],
  p2: ['洗碗', '小明', 278, 126, 'M3 11h18a9 9 0 0 1-18 0zM9 20h6M8 7.5h.01M12.5 5h.01M16 7.5h.01'],
  p3: ['遛狗', '阿傑', 85, 264, 'M7 6h10l2 4v5a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6v-5zM7 6L3 9l2 5M17 6l4 3-2 5M10 12.5h.01M14 12.5h.01M11 17h2'],
  p4: ['倒垃圾', '你', 258, 284, 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6'],
};
const HOUSE = `<svg class="house" viewBox="-6 0 372 382" role="img" aria-label="四塊拼圖拼成一個家，每一塊是一件家務">${Object.entries(PIECES).map(([n, [c, d]]) => {
  const [, , x, y, i] = CHORES[n];
  return `<g class="${n}"><path fill="${c}" d="${d}"/><path class="ico" transform="translate(${x - 30} ${y - 30}) scale(2.5)" d="${i}"/></g>`;
}).join('')}</svg><ul class="who">${Object.entries(CHORES).map(([n, [what, who]]) => `<li class="${n}"><b>${what}</b><span>${who}</span></li>`).join('')}</ul>`;

const icon = (bg, d) => `<svg viewBox="0 0 58 58" aria-hidden="true"><rect width="58" height="58" rx="17" fill="${bg}"/><path d="${d}" transform="translate(13 13) scale(1.34)" fill="none" stroke="${THEME.dark}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ROUTES = [
  ['#share', THEME.band[0], 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6 6 0 0 1 3.5 5.5', '想把家事<wbr>分得更清楚', '每件家務都有負責的人，也可以認領、轉交或請人幫忙。'],
  ['#effort', THEME.band[1], 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z', '希望付出被看見', '完成的家務都有紀錄，還能送出一句謝謝。'],
  ['#care', THEME.band[2], 'M12 13c-3 0-5.5 2.5-5.5 5 0 3 3 2 5.5 2s5.5 1 5.5-2c0-2.5-2.5-5-5.5-5zM5 9v2M9.5 5v2.5M14.5 5v2.5M19 9v2', '家裡有孩子<wbr>或寵物', '吃飯、睡覺、健康狀況，誰照顧都接得上。'],
  ['#invite', THEME.sky[0], 'M3 6h18v12H3zM3 7l9 7 9-7', '收到家人的邀請', '用收到邀請的那個 Email 登入，就會看到家人的家庭。'],
];

const shot = (n, alt) => `<figure><img src="/public/shot-${n}.webp" width="640" height="1385" loading="lazy" decoding="async" alt="${alt}"></figure>`;

const SCRIPT = `
const $=i=>document.getElementById(i),nav=$('nav'),menu=$('menu');
const shut=()=>{nav.classList.remove('open');menu.setAttribute('aria-expanded','false')};
menu.onclick=()=>menu.setAttribute('aria-expanded',String(nav.classList.toggle('open')));
nav.onclick=e=>{if(e.target.closest('a'))shut()};
addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){shut();menu.focus()}});
// 導覽列標出目前看到哪一段
const links=[...nav.querySelectorAll('a')],secs=links.map(a=>document.querySelector(a.hash)).filter(Boolean);
let tick=0;const spy=()=>{tick=0;let cur=null;for(const s of secs)if(s.getBoundingClientRect().top<innerHeight*.4)cur=s.id;for(const a of links)a.hash==='#'+cur?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current')};
if(secs.length){addEventListener('scroll',()=>{tick=tick||requestAnimationFrame(spy)},{passive:true});spy()}
const play=$('play');
if(play){const piece=play.querySelector('.house .p4'),row=play.querySelector('.who .p4'),by=row.querySelector('span'),b=$('put'),msg=$('msg');
  const set=done=>{piece.classList.toggle('off',!done);row.classList.toggle('open',!done);by.textContent=done?'你':'還沒有人';b.textContent=done?'再拆開一次':'我來倒垃圾';msg.textContent=done?'拼好了，今天的家事都有人負責。':'還差一塊，誰來倒垃圾？'};
  const flip=()=>set(piece.classList.contains('off'));b.onclick=piece.onclick=flip;play.classList.add('live');b.hidden=false;set(false)}`;

const brand = home => `<a class="brand" href="${home}" aria-label="Choresify 首頁">${MARK}${WORD}</a>`;

function shell(o, { title, desc, path, body, sections = false, home = '/' }) {
  const nonce = crypto.randomUUID(), at = sections ? '' : home, enter = o.signedIn ? '<a class="btn" href="/">打開 Choresify</a>' : '<a class="btn" href="/auth/google">登入</a>';
  const ld = sections ? `<script type="application/ld+json" nonce="${nonce}">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Choresify', alternateName: 'Choresify 家務分工', url: o.origin + '/', description: desc, applicationCategory: 'LifestyleApplication', operatingSystem: 'Web', inLanguage: 'zh-Hant', image: o.origin + '/public/og.png' }).replace(/</g, '\\u003c')}</script>` : '';
  const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${desc}"><link rel="canonical" href="${o.origin}${path}">
<meta name="theme-color" content="${THEME.sky[0]}" media="(prefers-color-scheme: light)"><meta name="theme-color" content="${THEME.sky[1]}" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="website"><meta property="og:site_name" content="Choresify"><meta property="og:locale" content="zh_TW"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:url" content="${o.origin}${path}"><meta property="og:image" content="${o.origin}/public/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Choresify 標誌：四塊拼圖拼成的家"><meta name="twitter:card" content="summary_large_image">
${ICONS}${ld}<style nonce="${nonce}">${STYLE}</style></head><body>
<a class="skip" href="#main">跳到主要內容</a>
<header class="top"><div class="in">${brand(home)}<button class="menu" id="menu" type="button" aria-expanded="false" aria-controls="nav">選單</button><nav id="nav" aria-label="網站導覽"><a href="${at}#features">功能</a><a href="${at}#start">開始使用</a><a href="${at}#privacy">隱私</a><a href="${at}#faq">常見問題</a></nav>${enter}</div></header>
<main id="main">${body}</main>
<footer><div class="in"><div class="cols"><div>${brand(home)}<p>給家人共用的家務分工網頁。</p></div>
<div><h2>認識 Choresify</h2><ul><li><a href="${at}#features">功能</a></li><li><a href="${at}#start">開始使用</a></li><li><a href="${at}#faq">常見問題</a></li></ul></div>
<div><h2>帳號</h2><ul><li>${o.signedIn ? '<a href="/">打開 Choresify</a>' : '<a href="/auth/google">用 Google 登入</a>'}</li><li><a href="${at}#invite">收到邀請</a></li><li><a href="/privacy">隱私說明</a></li></ul></div>
${o.contact ? `<div><h2>聯絡我們</h2><ul><li><a href="mailto:${esc(o.contact)}">${esc(o.contact)}</a></li></ul></div>` : ''}</div><small>© ${new Date().getFullYear()} Choresify</small></div></footer>
<script nonce="${nonce}">${SCRIPT}</script>${FONT}</body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-cache', 'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; manifest-src 'self'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'` } });
}

// o：{ origin, signedIn, contact }
export function landingPage(req, o) {
  const go = o.signedIn ? '<a class="btn" href="/">打開 Choresify</a>' : GOOGLE, warn = o.signedIn ? '' : inapp(req);
  return shell(o, { title: TITLE, desc: DESC, path: '/', sections: true, home: o.signedIn ? '/welcome' : '/', body: `
<section class="hero"><div class="in"><div><h1>家事，<br>一起拼完。</h1><p class="lead">Choresify 把家裡的大小事分成一塊一塊。誰負責、做完沒、還差哪些，全家人打開手機就看得到。</p><div class="cta">${go}<a class="more" href="#features">先看看怎麼用</a></div>${warn}<p class="fine">不用下載 App，用瀏覽器就能打開。</p></div>
<div class="play" id="play">${HOUSE}<p id="msg" aria-live="polite"></p><button class="btn" id="put" type="button" hidden>我來倒垃圾</button></div></div>${knob('var(--sky)')}</section>
<section class="routes" id="features"><div class="in"><h2>從你最在意的開始看</h2><ul>${ROUTES.map(([to, bg, d, t, s]) => `<li><a class="route" href="${to}">${icon(bg, d)}<b>${t}</b><span>${s}</span></a></li>`).join('')}</ul></div></section>
<section class="band b1" id="share"><div class="in"><div class="txt"><h2>打開就知道，<wbr>今天輪到自己<wbr>做什麼</h2><p>「今天」只放今天要做的事。做完點一下，全家人的畫面會一起更新。</p><dl><div><dt>重複的家務設定一次就好</dt><dd>每天、每週幾次、每隔幾天，或固定星期幾都可以。</dd></div><div><dt>沒人負責的，看得見也認領得到</dt><dd>按「我來」就是你的，也可以幾個人一起分。</dd></div><div><dt>今天忙不過來，可以轉給別人</dt><dd>附上一句說明，對方可以接受，也可以說明原因拒絕。</dd></div></dl></div><div class="shots">${shot('today', '「今天」畫面：全家的進度、特別任務，以及餵貓、洗碗等今天要做的家務')}${shot('chores', '「家務」畫面：每件家務、負責的人和還差幾次')}</div></div>${knob('var(--c)')}</section>
<section class="band b2 flip" id="effort"><div class="in"><div class="txt"><h2>誰做了多少，不用再靠印象</h2><p>每次完成都會留下紀錄。多一點少一點沒關係，重點是每件事都有人放在心上。</p><dl><div><dt>每個人的付出一目了然</dt><dd>本週、本月完成幾次，幫別人做了幾次，都有數字。</dd></div><div><dt>說謝謝，也請人幫忙</dt><dd>看到家人做完，送一句感謝；快忘記的事，輕輕提醒一下。</dd></div></dl></div><div class="shots">${shot('stats', '「績效」畫面：每位家人本週和本月完成的次數、收到的感謝')}</div></div>${knob('var(--c)')}</section>
<section class="band b3" id="care"><div class="in"><div class="txt"><h2>孩子、寵物和<wbr>重要的日子，<wbr>也放在一起</h2><p>誰接手照顧，都看得到上一個人記下的狀況。</p><dl><div><dt>孩子的一天</dt><dd>心情、吃飯、睡覺、健康和學校的事。只有大人看得到健康紀錄。</dd></div><div><dt>寵物照護</dt><dd>飲食、喝水、大小便，有異常會標出來。</dd></div><div><dt>特別任務與行事曆</dt><dd>打疫苗、接機、親師座談，指定日期和負責的人，到時會在畫面上提醒。</dd></div></dl></div><div class="shots">${shot('kids', '「小朋友」畫面：孩子今天的心情、吃飯、睡覺和健康')}${shot('cal', '「行事曆」畫面：每天完成幾件家務，以及特別任務的日期')}</div></div>${knob('var(--c)')}</section>
<section class="start" id="start"><div class="in"><h2>三步，把家搬進來</h2><ol><li><h3>用 Google 帳號登入</h3><p>不用另外記一組密碼。</p></li><li><h3>替你的家取個名字</h3><p>建立家庭的人就是管理員，再挑幾件常做的家務。</p></li><li><h3>邀請家人</h3><p>輸入家人的 Email，用你的信箱把邀請寄出去，對方登入就能加入。</p></li></ol>
<div class="invite" id="invite"><h3>你是收到邀請的家人？</h3><p>請用<b>收到邀請的那個 Email</b> 登入，畫面上會出現家人的家庭，按「加入這個家庭」就完成了。邀請 7 天內有效，過期請家人再邀請一次。</p></div></div></section>
<section class="privacy" id="privacy"><div class="in"><h2>家裡的事，留在家裡</h2><ul><li><b>每個家庭完全分開</b>受邀加入的人才看得到，其他家庭看不到你們的任何內容。</li><li><b>只拿登入需要的資料</b>我們保存你的 Email 和名稱，不會取得 Gmail 內容或聯絡人；也會統計功能的使用次數，但不含內容。</li><li><b>隨時可以帶走或刪除</b>管理員可以匯出全部資料，也可以刪除整個家庭。</li><li><a href="/privacy">看完整的隱私說明</a></li></ul></div></section>
<section class="faq" id="faq"><div class="in"><h2>常見問題</h2><div>
<details><summary>怎麼把 Choresify <wbr>放到手機桌面？</summary><p>iPhone：用 Safari 打開這個網站，點「分享」，再選「加入主畫面」。Android：用 Chrome 打開，點右上角選單，再選「加到主畫面」。</p></details>
<details><summary>孩子沒有 Google 帳號，<wbr>可以一起用嗎？</summary><p>可以。管理員能產生一個給孩子裝置用的連結，打開就會用孩子的身分加入。</p></details>
<details><summary>一個家庭可以有幾個人？</summary><p>最多 6 位成員。一個帳號只屬於一個家庭。</p></details>
<details><summary>為什麼在 LINE 裡面點連結<wbr>沒辦法登入？</summary><p>Google 不允許在 LINE、Facebook、Instagram 的內建瀏覽器登入。請用選單改成在 Safari 或 Chrome 打開。</p></details>
<details><summary>不想用了，怎麼刪除資料？</summary><p>點右上角自己的名字，可以離開家庭；管理員可以刪除整個家庭和裡面的所有資料。</p></details></div></div></section>
<section class="last"><div class="in">${MARK}<h2>今天的家事，從第一塊開始</h2>${go}${warn}</div></section>` });
}

export const privacyPage = (req, o) => shell(o, { title: '隱私說明｜Choresify', desc: 'Choresify 保存哪些資料、誰看得到，以及怎麼匯出或刪除。', path: '/privacy', home: o.signedIn ? '/welcome' : '/', body: `<article class="doc"><h1>隱私說明</h1><p>Choresify 是給家人分配家務的網頁。這一頁說明我們保存什麼、誰看得到，以及怎麼刪除。</p>
<h2>我們保存的資料</h2><ul><li>帳號：Google 帳號編號、Email 和名稱，用來登入和邀請家人。登入後沒有建立或加入家庭的帳號，約一小時後自動刪除。</li><li>邀請：對方的 Email，7 天後失效並刪除。</li><li>登入狀態：裝置種類、登入日期和最近使用日期。</li><li>家庭內容：你和家人輸入的家務、留言、照片，以及孩子和寵物的照護紀錄。</li><li>使用統計：也會統計功能的使用次數，但不含內容。每筆只有日期、家庭和成員的代號、動作種類和次數，保留約 400 天；刪除家庭後，這些次數仍會留到期滿。</li></ul>
<h2>我們不會拿的資料</h2><ul><li>Gmail 內容、聯絡人、Google 大頭照。</li><li>我們的資料庫不保存 IP 位址。</li></ul>
<h2>誰看得到</h2><ul><li>家庭內容只有同一個家庭的成員看得到。家人的 Email 只有管理員看得到，孩子的健康紀錄只有大人看得到。</li><li>網站的維護者因為管理伺服器，技術上看得到保存的內容。</li></ul>
<h2>用到的外部服務</h2><ul><li>Google：登入，以及提供網頁字體。</li><li>Cloudflare：網站和資料放在 Cloudflare，它會處理連線需要的技術資料，例如 IP 位址。</li></ul>
<h2>Cookie</h2><p>只用來記住登入狀態，不做廣告或跨網站追蹤。</p>
<h2>匯出與刪除</h2><ul><li>管理員可以匯出全部家庭資料，也可以刪除整個家庭。</li><li>成員可以自己離開家庭。</li></ul>${o.contact ? `<h2>聯絡我們</h2><p><a href="mailto:${esc(o.contact)}">${esc(o.contact)}</a></p>` : ''}</article>` });
