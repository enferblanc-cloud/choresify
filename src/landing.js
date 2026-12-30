// 還沒登入的人看到的入口首頁，以及隱私說明。登入後 / 會直接是 GaaLok 應用程式（見 index.js）。
import { BOX, ICONS, MARK, people, star, THEME, tick, WORD } from './logo.js';
import { esc, FONT } from './pages.js';

const TITLE = 'GaaLok 家務分工｜一起分擔，家就輕一點';
const DESC = 'GaaLok，一起分擔，家就輕一點。和家人分配家務的網頁：誰負責、做完沒、還差哪些，打開手機就看得到。小朋友模式能儲星星換禮物，長輩模式用大字記錄吃藥。用 Google 帳號登入，每個家庭的資料各自獨立。';

/* 顏色來自品牌設計圖：陶土橘、鼠尾草綠、奶油黃、深藍灰，底色是暖米白。登入後的畫面也用同一組。 */
const { coral: C, sage: G, butter: Y, navy: N } = THEME;
const STYLE = `
:root{color-scheme:light dark;--bg:light-dark(#fdfaf4,#363a66);--card:light-dark(#fff,#464c80);--ink:light-dark(${N},#fff8ef);--soft:light-dark(#5f627d,#d9daf0);--line:light-dark(#eee4d4,#5f659c);--link:light-dark(#a8452e,#f5a991);--shade:light-dark(#3d405b1f,#1f214540);--navy:${N}}
*{box-sizing:border-box;min-width:0}html{scroll-behavior:smooth;scroll-padding-top:84px}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.7 "PingFang TC","Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif;overflow-x:clip}
h1,h2,h3,nav,.btn,.menu,summary,.pill{font-family:Huninn,"PingFang TC","Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif}
h1,h2,h3,summary{word-break:keep-all;overflow-wrap:anywhere}h1,h2,h3{line-height:1.25;margin:0;text-wrap:balance}h1{font-size:clamp(38px,5.4vw,66px);line-height:1.18}h2{font-size:clamp(28px,3.6vw,42px)}h3{font-size:23px}p{margin:0;text-wrap:pretty}
a{color:inherit}img{display:block;max-width:100%;height:auto}[hidden]{display:none!important}
:focus-visible{outline:3px solid light-dark(${N},${Y});outline-offset:3px;border-radius:6px}footer :focus-visible{outline-color:#fff}
.in{max-width:1180px;margin:0 auto;padding-inline:20px}
.skip{position:absolute;left:-999px;z-index:9;background:#fff;color:${N};padding:12px 18px}.skip:focus{left:12px;top:12px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 22px;border-radius:16px;background:light-dark(${N},${Y});color:light-dark(#fff,${N});text-decoration:none;font-size:17px;white-space:nowrap;border:0;cursor:pointer}
.btn:hover{background:light-dark(#2b2d45,#ffdfa9)}.btn.big{min-height:58px;padding:0 34px;border-radius:20px;font-size:20px}
.card{background:var(--card);border-radius:28px;box-shadow:0 8px 28px var(--shade)}

.top{position:sticky;top:0;z-index:5;background:var(--bg)}
.top .in{display:flex;align-items:center;gap:8px;min-height:72px}
.brand{display:flex;align-items:center;gap:11px;margin-right:auto;text-decoration:none;color:var(--ink);min-height:48px}.brand .mark{width:52px;height:43px}.brand .word{width:118px;height:25px;margin-top:6px}.name{display:grid;gap:3px}.brand small{font:13px/1.2 Huninn,"PingFang TC","Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif;color:var(--soft);white-space:nowrap}
.top nav{display:flex;gap:2px}.top nav a{padding:10px 14px;text-decoration:none;border-radius:12px;min-height:44px}.top nav a:hover,.top nav a[aria-current]{text-decoration:underline;text-decoration-thickness:3px;text-decoration-color:${C};text-underline-offset:7px}
.top .btn{min-height:44px}.menu{display:none;white-space:nowrap}

.hero{padding:28px 0 72px}
.hero .in{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.02fr);gap:48px;align-items:center}
.motto{font-family:Huninn,system-ui,sans-serif;font-size:clamp(22px,2.6vw,30px);line-height:1.3;margin-top:18px;color:light-dark(#a8462a,#f2cc8f)}.lead{font-size:20px;margin:14px 0 30px;max-width:25em}.cta{display:flex;flex-wrap:wrap;gap:14px 26px;align-items:center}.cta .more{padding:12px 0;text-underline-offset:5px}
.fine{font-size:15px;color:var(--soft);margin-top:18px}
.play{display:grid;justify-items:center;gap:26px}.duo{width:100%;max-width:min(520px,max(320px,62vh));display:block;overflow:visible}
.duo .l{animation:l .9s cubic-bezier(.3,1.3,.5,1) backwards}.duo .r{animation:r .9s cubic-bezier(.3,1.3,.5,1) backwards}
@keyframes l{from{transform:translateX(-90px) rotate(-5deg);opacity:0}}@keyframes r{from{transform:translateX(90px) rotate(5deg);opacity:0}}
.duo .t{stroke-dasharray:1.2;stroke-dashoffset:0;transition:stroke-dashoffset .45s ease-out;animation:t .45s .8s ease-out backwards}@keyframes t{from{stroke-dashoffset:1.2;opacity:0}}
.duo .s{transform-origin:664px 106px;transition:transform .5s .25s cubic-bezier(.3,1.9,.5,1);animation:s .5s 1.15s cubic-bezier(.3,1.9,.5,1) backwards}@keyframes s{from{transform:scale(0) rotate(-90deg)}}
.duo.open .t{stroke-dashoffset:1.2;opacity:0;transition:none}.duo.open .s{transform:scale(0) rotate(-90deg);transition-delay:0s}
.pill{display:flex;align-items:center;gap:12px;border-radius:20px;padding:10px 12px 10px 16px;min-height:66px;font-size:19px;line-height:1.35}.pill .btn{border-radius:14px}
.pill svg{width:34px;height:34px;flex:none}.pill svg+svg{margin-left:-20px}.pill.open .ok{opacity:.35}

.story{padding:40px 0 88px}.story .card{padding:44px 40px}.story h2{margin-bottom:32px}
.story ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:36px}
.story ul a{display:block;text-decoration:none;text-align:center;height:100%}.story svg{height:132px;width:100%;display:block;margin-bottom:18px;transition:transform .2s}.story ul a:hover svg{transform:translateY(-5px)}
.story h3{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:7px;text-decoration-color:var(--line);margin-bottom:8px}.story ul a:hover h3{text-decoration-color:${C}}.story span{color:var(--soft);font-size:16px}
.asked{margin-top:32px;padding-top:22px;border-top:2px solid var(--line);text-align:center}.asked a{text-underline-offset:5px}

.feat{padding-bottom:36px}.feat .card{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.08fr);overflow:hidden}.feat.flip .txt{order:2}
.feat .txt{padding:60px 48px;align-self:center}.feat .txt>p{margin:18px 0 26px;font-size:18px}.feat dl{margin:0;display:grid;gap:18px}.feat dt{font-weight:700}.feat dd{margin:0;color:var(--soft)}
.modes{padding-bottom:88px}.modes h2{text-align:center}.modes .sub{text-align:center;font-size:18px;margin:14px auto 36px;max-width:32em}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:28px}
.pair>.card{display:grid;grid-template-rows:auto 1fr;overflow:hidden}.peek{background:var(--c);padding:44px 24px 0;height:430px;overflow:hidden}.peek img{width:min(290px,100%);margin:0 auto;border-radius:32px 32px 0 0;border:6px solid ${N};border-bottom:0;background:#fdfaf4}
.pair .txt{padding:34px 36px 38px}.pair h3{font-size:28px;margin-bottom:10px}.pair ul{margin:16px 0 0;padding:0;list-style:none;display:grid;gap:10px}.pair li{padding-left:34px;position:relative}.pair li::before{content:"";position:absolute;left:4px;top:7px;width:16px;height:9px;border:solid light-dark(#4f8069,${G});border-width:0 0 3px 3px;transform:rotate(-45deg)}
.also{margin-top:28px;padding:30px 36px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px 64px}.also h3{margin-bottom:6px}.also p{color:var(--soft);font-size:16px}
.f1{--c:${C}}.f2{--c:${G}}.f3{--c:${Y}}.shots{display:flex;justify-content:center;gap:22px;padding:52px 32px;background:var(--c)}.shots figure{margin:0;flex:0 1 250px}.shots figure+figure{margin-top:48px}
.shots img{width:100%;border-radius:28px;border:6px solid ${N};background:#fdfaf4}

.start{padding:72px 0 80px}.start ol{list-style:none;padding:0;margin:38px 0 0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:36px;counter-reset:s}
.start li{counter-increment:s}.start li::before{content:counter(s);display:grid;place-items:center;width:56px;height:56px;border-radius:18px;font:27px/1 Huninn,system-ui,sans-serif;color:${N};margin-bottom:16px;background:var(--c)}
.start li:nth-child(1){--c:${C}}.start li:nth-child(2){--c:${G}}.start li:nth-child(3){--c:${Y}}.start h3{margin-bottom:8px}
.invite{margin-top:48px;padding:32px 36px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:12px 36px}
.privacy{background:light-dark(#dcebe2,#41707a);padding:80px 0}.privacy .in,.faq .in{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:36px}
.privacy ul{margin:0;padding:0;list-style:none;display:grid;gap:22px}.privacy li b{display:block;font-size:19px}.privacy a{color:var(--ink)}.privacy a,.invite a,.faq a,.doc a{text-underline-offset:4px}.invite a,.faq a,.doc a{color:var(--link)}
.faq{padding:80px 0}.faq details{border-bottom:2px solid var(--line)}.faq details:first-child{border-top:2px solid var(--line)}
.faq summary{cursor:pointer;padding:18px 40px 18px 0;font-size:20px;line-height:1.4;list-style:none;position:relative}.faq summary::-webkit-details-marker{display:none}
.faq summary::after{content:"";position:absolute;right:8px;top:24px;width:10px;height:10px;border:solid currentColor;border-width:0 3px 3px 0;transform:rotate(45deg);transition:transform .2s}.faq details[open] summary::after{transform:translateY(6px) rotate(225deg)}
.faq details p{padding:0 40px 20px 0}
.last{padding:0 0 88px}.last .in>div{display:grid;grid-template-columns:auto minmax(0,1fr);gap:52px;align-items:center;justify-content:center;max-width:860px;margin:auto}.last .tile{width:230px;height:230px;display:block;border-radius:52px;box-shadow:0 12px 30px var(--shade)}.last h2{margin-bottom:8px}.last .motto{margin:0 0 26px}footer .motto{color:#f2cc8f;font-size:20px;margin:0 0 4px}

footer{background:light-dark(${N},#2a2d52);color:#fff;padding:60px 0 32px}footer .cols{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:32px}
footer .brand{color:#fff;margin-bottom:12px}footer p{color:#ffffffd9;font-size:16px;max-width:22em}footer h2{font-size:17px;margin:12px 0 6px}
footer ul{list-style:none;margin:0;padding:0}footer li a{display:inline-flex;align-items:center;min-height:44px;text-underline-offset:5px;overflow-wrap:anywhere}footer .brand small{color:#ffffffd9}footer .cols+small{display:block;margin-top:40px;color:#ffffffd9;font-size:14px}

.doc{max-width:760px;margin:0 auto;padding:56px 20px 88px}.doc h1{font-size:clamp(34px,5vw,52px);margin-bottom:20px}.doc h2{font-size:24px;margin:40px 0 10px}.doc ul{padding-left:1.3em;margin:0}.doc li{margin:6px 0}

@media(max-width:900px){
.top nav{display:none;position:absolute;top:100%;left:0;right:0;flex-direction:column;background:var(--bg);padding:4px 20px 18px;box-shadow:0 14px 20px var(--shade)}.top nav.open{display:flex}.top nav a{padding:12px 14px;font-size:19px}
.menu{display:inline-flex;align-items:center;min-height:44px;padding:0 12px;border:0;background:none;color:inherit;font-size:17px;cursor:pointer;border-radius:12px}
.hero{padding:12px 0 56px}.hero .in,.feat .card,.privacy .in,.faq .in,.invite,.pair,.also{grid-template-columns:minmax(0,1fr)}.feat.flip .txt{order:0}.feat .txt{padding:40px 32px 32px}
.story ul,.start ol{grid-template-columns:minmax(0,1fr)}footer .cols{grid-template-columns:repeat(2,minmax(0,1fr))}footer .cols>div:first-child{grid-column:1/-1}.duo{max-width:420px}}
@media(max-width:600px){.brand{gap:8px}.menu{padding:0 8px}.brand .mark{width:44px;height:36px}.brand .word{width:94px;height:20px}.top .in{padding-inline:16px}.top .btn{padding:0 16px}.lead{font-size:18px;margin:18px 0 24px}.cta .btn{width:100%}
.story .card{padding:32px 22px}.feat .txt{padding:32px 24px 28px}.modes{padding-bottom:64px}.peek{height:380px;padding-top:32px}.pair .txt{padding:28px 24px 30px}.also{padding:26px 24px}.shots{gap:12px;padding:32px 16px}.shots figure+figure{margin-top:28px}.shots img{border-width:4px;border-radius:20px}.invite{padding:26px 24px}.last .in>div{grid-template-columns:minmax(0,1fr);justify-items:center;text-align:center;gap:32px}.last .tile{width:180px;height:180px;border-radius:42px}.pill{font-size:17px}}
@media(max-width:350px){.top .brand small{display:none}.brand{gap:6px}.brand .word{width:80px;height:17px}.brand .mark{width:38px;height:32px}.top .in{gap:2px;padding-inline:12px}.top .btn{padding:0 12px}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}html{scroll-behavior:auto}}`;

// 首屏的標誌：可以打卡一件家務，勾和星星會重新出現
const DUO = `<svg class="duo" id="duo" viewBox="${BOX}" role="img" aria-label="兩個人舉起手，一起撐起一個家，中間是完成的勾">${people(C, G)}${tick(Y)}${star(Y)}</svg>`;
const BADGES = `<svg class="ok" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="17" fill="${G}"/><path d="M10 17.5l5 5 9-10" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const TILE = `<svg class="tile" viewBox="-315 -431 1960 1960" aria-hidden="true"><rect x="-315" y="-431" width="1960" height="1960" fill="${C}"/>${people('#fff', '#fff')}${tick(Y)}${star(Y)}</svg>`;

// 設計圖上的三個小圖：雙人撐起一個家、完成的喜悅、家的溫暖
const RAISE = `<svg viewBox="${BOX}" aria-hidden="true"><path fill="${C}" d="M289 171C350 171 392 228 392 294C392 368 345 430 281 430C219 430 177 372 177 304C177 230 225 171 289 171ZM54 980C54 700 62 500 262 464C400 440 500 378 566 304C590 276 602 229 645 229C668 229 679 248 679 272C679 312 660 334 628 363L402 560C376 583 363 600 363 625V1000Q363 1033 330 1033H100C72 1033 54 1012 54 980Z"/><path fill="${G}" d="M1038 191C1099 191 1145 245 1145 314C1145 386 1099 443 1038 443C977 443 931 386 931 314C931 245 977 191 1038 191ZM692 236C716 230 728 260 745 284C792 352 850 392 918 425C970 450 1020 468 1078 480C1265 520 1275 760 1275 980C1275 1012 1256 1033 1228 1033H999Q966 1033 966 1000V625C966 600 953 583 927 560L688 352C678 344 678 344 684 334C704 300 706 270 692 236Z"/>${star(Y)}</svg>`;
const DONE = `<svg viewBox="${BOX}" aria-hidden="true"><g opacity=".45">${people(C, 'light-dark(#a9abb8,#8d90ab)')}</g>${tick(Y)}</svg>`;
const HOME = `<svg viewBox="0 0 220 182" aria-hidden="true"><path fill="${C}" d="M158 22h20a4 4 0 0 1 4 4v50h-28V26a4 4 0 0 1 4-4z"/><path fill="${Y}" d="M110 32L186 98V172a8 8 0 0 1-8 8H42a8 8 0 0 1-8-8V98z"/><path fill="none" stroke="${C}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" d="M18 96L110 15l92 81"/><path fill="${C}" stroke="#fff" stroke-width="9" stroke-linejoin="round" d="M110 160C82 138 68 122 68 103C68 88 79 78 91 78C100 78 107 83 110 90C113 83 120 78 129 78C141 78 152 88 152 103C152 122 138 138 110 160Z"/></svg>`;
const STORY = [
  ['#share', RAISE, '雙人撐起一個家', '每件家務都有負責的人，忙不過來可以轉交，不用一個人扛。'],
  ['#effort', DONE, '完成的喜悅', '做完打個勾。誰付出了多少都看得見，還能送出一句謝謝。'],
  ['#care', HOME, '家的溫暖', '孩子、寵物和重要的日子都記在一起，不用全靠一個人記。'],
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
const pill=$('pill');
if(pill){const duo=$('duo'),b=$('put'),msg=$('msg'),jobs=['倒垃圾','摺衣服','餵貓','洗碗'];let n=-1;
  b.onclick=()=>{const open=!pill.classList.contains('open');if(open)n=(n+1)%jobs.length;pill.classList.toggle('open',open);duo.classList.toggle('open',open);msg.textContent=open?'還差一件：'+jobs[n]:'一起做，真輕鬆！';b.textContent=open?'打卡':'再來一件'};b.hidden=false}`;

const brand = home => `<a class="brand" href="${home}" aria-label="GaaLok 首頁">${MARK}<span class="name">${WORD}<small>一起分擔，家就輕一點</small></span></a>`;

function shell(o, { title, desc, path, body, sections = false, home = '/' }) {
  const nonce = crypto.randomUUID(), at = sections ? '' : home, enter = o.signedIn ? '<a class="btn" href="/">打開 GaaLok</a>' : '<a class="btn" href="/login">登入</a>';
  const ld = sections ? `<script type="application/ld+json" nonce="${nonce}">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'GaaLok', alternateName: 'GaaLok 家務分工', url: o.origin + '/', description: desc, applicationCategory: 'LifestyleApplication', operatingSystem: 'Web', inLanguage: 'zh-Hant', image: o.origin + '/public/og.png' }).replace(/</g, '\\u003c')}</script>` : '';
  const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${desc}"><link rel="canonical" href="${o.origin}${path}">
<meta name="theme-color" content="#fdfaf4" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#363a66" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="website"><meta property="og:site_name" content="GaaLok"><meta property="og:locale" content="zh_TW"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:url" content="${o.origin}${path}"><meta property="og:image" content="${o.origin}/public/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="GaaLok 標誌：兩個人一起撐起一個家"><meta name="twitter:card" content="summary_large_image">
${ICONS}${ld}<style nonce="${nonce}">${STYLE}</style></head><body>
<a class="skip" href="#main">跳到主要內容</a>
<header class="top"><div class="in">${brand(home)}<button class="menu" id="menu" type="button" aria-expanded="false" aria-controls="nav">選單</button><nav id="nav" aria-label="網站導覽"><a href="${at}#features">功能</a><a href="${at}#modes">特色</a><a href="${at}#start">開始使用</a><a href="${at}#privacy">隱私</a><a href="${at}#faq">常見問題</a></nav>${enter}</div></header>
<main id="main">${body}</main>
<footer><div class="in"><div class="cols"><div>${brand(home)}<p class="motto" lang="en">Together feels lighter.</p><p>一家人的家務與生活記錄。</p></div>
<div><h2>認識 GaaLok</h2><ul><li><a href="${at}#features">功能</a></li><li><a href="${at}#start">開始使用</a></li><li><a href="${at}#faq">常見問題</a></li></ul></div>
<div><h2>帳號</h2><ul><li>${o.signedIn ? '<a href="/">打開 GaaLok</a>' : '<a href="/login">登入</a>'}</li><li><a href="${at}#invite">收到邀請</a></li><li><a href="/privacy">隱私說明</a></li></ul></div>
${o.contact ? `<div><h2>聯絡我們</h2><ul><li><a href="mailto:${esc(o.contact)}">${esc(o.contact)}</a></li></ul></div>` : ''}</div><small>© ${new Date().getFullYear()} GaaLok</small></div></footer>
<script nonce="${nonce}">${SCRIPT}</script>${FONT}</body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-cache', 'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; manifest-src 'self'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'` } });
}

// o：{ origin, signedIn, contact }
export function landingPage(req, o) {
  const go = `<a class="btn big" href="${o.signedIn ? '/">打開 GaaLok' : '/login">開始使用'}</a>`;
  return shell(o, { title: TITLE, desc: DESC, path: '/', sections: true, home: o.signedIn ? '/welcome' : '/', body: `
<section class="hero"><div class="in"><div><h1>家是攜手努力，<br>彼此溫柔相伴。</h1><p class="motto" lang="en">Together feels lighter.</p><p class="lead">GaaLok，一起分擔，家就輕一點。誰負責、做完沒，打開手機就看得到；小朋友和長輩，也有看得懂、按得到的專屬畫面。</p><div class="cta">${go}<a class="more" href="#features">先看看怎麼用</a></div><p class="fine">不用下載 App，用瀏覽器就能打開。</p></div>
<div class="play">${DUO}<div class="pill card" id="pill">${BADGES}<span id="msg" aria-live="polite">一起做，真輕鬆！</span><button class="btn" id="put" type="button" hidden>再來一件</button></div></div></div></section>
<section class="story" id="features"><div class="in"><div class="card"><h2>一起做，<wbr>輕在這三個地方</h2><ul>${STORY.map(([to, art, t, d]) => `<li><a href="${to}">${art}<h3>${t}</h3><span>${d}</span></a></li>`).join('')}</ul><p class="asked">收到家人的邀請？<a href="#invite">看看怎麼加入</a></p></div></div></section>
<section class="modes" id="modes"><div class="in"><h2>小朋友和長輩，<wbr>都有自己的畫面</h2><p class="sub">在他們的手機上打開專屬模式，就只看得到自己需要的東西。</p><div class="pair">
<div class="card" style="--c:${Y}"><div class="peek"><img src="/public/shot-kidmode.webp" width="640" height="1385" loading="lazy" decoding="async" alt="小朋友模式的畫面：存了幾顆星星，以及可以自己選來做的家務"></div><div class="txt"><h3>小朋友模式</h3><p>自己挑一件家務來做，做完馬上得到星星。</p><ul><li>星星可以換大人準備的禮物，或一起做的活動。</li><li>要換的時候，由大人點頭答應。</li><li>離開這個模式要輸入大人的密碼。</li></ul></div></div>
<div class="card" style="--c:${G}"><div class="peek"><img src="/public/shot-eldermode.webp" width="640" height="1385" loading="lazy" decoding="async" alt="長輩模式的畫面：大字和大按鈕，記錄今天的吃藥和打針"></div><div class="txt"><h3>長輩模式</h3><p>字大、按鈕大，沒有家務，只有自己今天要記的事。</p><ul><li>吃完藥、打完針點一下，家人打開 GaaLok 就看得到。</li><li>「我不舒服，告訴家人」按一下，就留言給家裡的大人。</li><li>血壓、血糖隨手記，想寫什麼就寫什麼。</li></ul></div></div>
</div><div class="also card"><div><h3>看醫生前，紀錄都在</h3><p>孩子和長輩的健康紀錄按日期排好，可以直接給醫生看，也可以印出來。</p></div><div><h3>一張全家共用的購物清單</h3><p>想到就加，誰順路誰買。買過的東西也查得到日期。</p></div></div></div></section>
<section class="feat f1" id="share"><div class="in"><div class="card"><div class="txt"><h2>打開就知道，<wbr>今天輪到自己<wbr>做什麼</h2><p>「今天」只放今天要做的事。做完點一下，全家人的畫面會一起更新。</p><dl><div><dt>重複的家務設定一次就好</dt><dd>每天、每週幾次、每隔幾天，或固定星期幾都可以。</dd></div><div><dt>沒人負責的，看得見也認領得到</dt><dd>按「我來」就能分擔一件，也可以幾個人一起做。</dd></div><div><dt>今天忙不過來，可以轉給別人</dt><dd>附上一句說明，對方可以接受，也可以說明原因拒絕。</dd></div></dl></div><div class="shots">${shot('today', '「今天」畫面：全家的進度、特別任務，以及餵貓、洗碗等今天要做的家務')}${shot('chores', '「家務」畫面：每件家務、負責的人和還差幾次')}</div></div></div></section>
<section class="feat f2 flip" id="effort"><div class="in"><div class="card"><div class="txt"><h2>誰做了多少，不用再靠印象</h2><p>每次完成都會留下紀錄。多一點少一點沒關係，付出被看見，做起來就輕一點。</p><dl><div><dt>每個人的付出一目了然</dt><dd>每週回顧用圖表整理：誰一起分擔、做了哪些家事。</dd></div><div><dt>說謝謝，也請人幫忙</dt><dd>看到家人做完，送一句感謝；快忘記的事，輕輕提醒一下。</dd></div></dl></div><div class="shots">${shot('stats', '「每週回顧」畫面：這週誰一起分擔、做了哪些家事的圓形圖')}</div></div></div></section>
<section class="feat f3" id="care"><div class="in"><div class="card"><div class="txt"><h2>孩子、寵物和<wbr>重要的日子，<wbr>也放在一起</h2><p>誰接手照顧，都看得到上一個人記下的狀況。</p><dl><div><dt>孩子的一天</dt><dd>心情、吃飯、睡覺、健康和學校的事。只有大人看得到健康紀錄。</dd></div><div><dt>寵物照護</dt><dd>飲食、喝水、大小便，有異常會標出來。</dd></div><div><dt>特別任務與行事曆</dt><dd>打疫苗、接機、親師座談，指定日期和負責的人，到時會在畫面上提醒。</dd></div></dl></div><div class="shots">${shot('kids', '「小朋友」畫面：孩子今天的心情、吃飯、睡覺和健康')}${shot('cal', '「行事曆」畫面：每天完成幾件家務，以及特別任務的日期')}</div></div></div></section>
<section class="start" id="start"><div class="in"><h2>三步，把家搬進來</h2><ol><li><h3>登入</h3><p>用你現有的 Google 帳號，不用另外記一組密碼。</p></li><li><h3>替你的家取個名字</h3><p>建立家庭的人就是管理員，再挑幾件常做的家務。</p></li><li><h3>邀請家人</h3><p>輸入家人的 Email，用你的信箱把邀請寄出去，對方登入就能加入。</p></li></ol>
<div class="invite card" id="invite"><h3>你是收到邀請的家人？</h3><p>請用<b>收到邀請的那個 Email</b> 登入，畫面上會出現家人的家庭，按「加入這個家庭」就完成了。邀請 7 天內有效，過期請家人再邀請一次。</p></div></div></section>
<section class="privacy" id="privacy"><div class="in"><h2>家裡的事，留在家裡</h2><ul><li><b>每個家庭完全分開</b>受邀加入的人才看得到，其他家庭看不到你們的任何內容。</li><li><b>只拿登入需要的資料</b>我們保存你的 Email 和名稱，不會取得 Gmail 內容或聯絡人；也會統計功能的使用次數，但不含內容。</li><li><b>隨時可以帶走或刪除</b>管理員可以匯出全部資料，也可以刪除整個家庭。</li><li><a href="/privacy">看完整的隱私說明</a></li></ul></div></section>
<section class="faq" id="faq"><div class="in"><h2>常見問題</h2><div>
<details><summary>GaaLok 是什麼意思？</summary><p>GaaLok 是粵語「家樂」的拼音，家庭的家，快樂的樂。</p></details>
<details><summary>怎麼把 GaaLok <wbr>放到手機桌面？</summary><p>iPhone：用 Safari 打開這個網站，點「分享」，再選「加入主畫面」。Android：用 Chrome 打開，點右上角選單，再選「加到主畫面」。</p></details>
<details><summary>孩子沒有 Google 帳號，<wbr>可以一起用嗎？</summary><p>可以。管理員能產生一個給孩子裝置用的連結，打開就會用孩子的身分加入。</p></details>
<details><summary>一個家庭可以有幾個人？</summary><p>最多 6 位成員。一個帳號只屬於一個家庭。</p></details>
<details><summary>為什麼在 LINE 裡面點連結<wbr>沒辦法登入？</summary><p>Google 不允許在 LINE、Facebook、Instagram 的內建瀏覽器登入。請用選單改成在 Safari 或 Chrome 打開。</p></details>
<details><summary>不想用了，怎麼刪除資料？</summary><p>點右上角自己的名字，可以離開家庭；管理員可以刪除整個家庭和裡面的所有資料。</p></details></div></div></section>
<section class="last"><div class="in"><div>${TILE}<div><h2>一起分擔，<wbr>家就輕一點</h2><p class="motto" lang="en">Together feels lighter.</p>${go}</div></div></div></section>` });
}

export const privacyPage = (req, o) => shell(o, { title: '隱私說明｜GaaLok', desc: 'GaaLok 保存哪些資料、誰看得到，以及怎麼匯出或刪除。', path: '/privacy', home: o.signedIn ? '/welcome' : '/', body: `<article class="doc"><h1>隱私說明</h1><p>GaaLok 是給家人分配家務的網頁。這一頁說明我們保存什麼、誰看得到，以及怎麼刪除。</p>
<h2>我們保存的資料</h2><ul><li>帳號：Google 帳號編號、Email 和名稱，用來登入和邀請家人。登入後沒有建立或加入家庭的帳號，約一小時後自動刪除。</li><li>邀請：對方的 Email，7 天後失效並刪除。</li><li>登入狀態：裝置種類、登入日期和最近使用日期。</li><li>家庭內容：你和家人輸入的家務、購物清單、購買紀錄、留言、照片、自己上傳的頭像，孩子做家務得到的星星和換的禮物，以及孩子、長輩和寵物的照護紀錄。</li><li>健康紀錄：家人自己打的身體狀況，以及基本資料（例如長期病、過敏、平常吃的藥）。有記錄小朋友或長輩才會有，只有家裡的大人看得到。</li><li>醫療需要：只有管理員在設定裡開啟才會有，內容是你們輸入的用藥、打針等項目，以及誰在什麼時候做了。只用來在家裡互相提醒，刪除項目時紀錄會一起刪除。</li><li>使用統計：也會統計功能的使用次數，但不含內容。每筆只有日期、家庭和成員的代號、動作種類和次數，保留約 400 天；刪除家庭後，這些次數仍會留到期滿。</li></ul>
<h2>我們不會拿的資料</h2><ul><li>Gmail 內容、聯絡人、Google 大頭照。</li><li>我們的資料庫不保存 IP 位址。</li></ul>
<h2>誰看得到</h2><ul><li>家庭內容只有同一個家庭的成員看得到。家人的 Email 只有管理員看得到，孩子和長輩的健康與醫療紀錄只有大人看得到，寵物的全家都看得到。</li><li>網站的維護者因為管理伺服器，技術上看得到保存的內容。</li></ul>
<h2>用到的外部服務</h2><ul><li>Google：登入，以及提供網頁字體。</li><li>Cloudflare：網站和資料放在 Cloudflare，它會處理連線需要的技術資料，例如 IP 位址。</li></ul>
<h2>Cookie</h2><p>只用來記住登入狀態，不做廣告或跨網站追蹤。</p>
<h2>匯出與刪除</h2><ul><li>管理員可以匯出全部家庭資料，也可以刪除整個家庭。</li><li>成員可以自己離開家庭。</li></ul>${o.contact ? `<h2>聯絡我們</h2><p><a href="mailto:${esc(o.contact)}">${esc(o.contact)}</a></p>` : ''}</article>` });
