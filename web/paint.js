// 手繪水粉插畫：用程式一筆一筆畫，再加上顏料厚度、紙紋和乾刷的毛邊，不需要下載圖片。
// 平常在背景（Web Worker）執行，畫圖時不會卡住畫面；瀏覽器不支援時，由頁面直接載入並呼叫 GOUACHE.draw。
// 改了畫法，要把 index.html 裡的 ART_V 加一，手機上存的舊圖才會換掉。
const GOUACHE=(()=>{
const canvas=(w,h)=>{if(typeof document==='undefined')return new OffscreenCanvas(w,h);const c=document.createElement('canvas');c.width=w;c.height=h;return c};
let seed=1;const rnd=()=>{seed=(seed+0x6d2b79f5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const rr=(a,b)=>a+(b-a)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)];
const rgb=c=>{const n=parseInt(c.slice(1),16);return[n>>16&255,n>>8&255,n&255]};
const mix=(a,b,t)=>{a=rgb(a);b=rgb(b);return'#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('')};
const h2=(x,y)=>{let h=(x*374761393+y*668265263)|0;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
const noise=(x,y)=>{const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b,s=u*u*(3-2*u),t=v*v*(3-2*v);return(h2(a,b)*(1-s)+h2(a+1,b)*s)*(1-t)+(h2(a,b+1)*(1-s)+h2(a+1,b+1)*s)*t};
function layer(w,h,S){const c=canvas(Math.round(w*S),Math.round(h*S)),x=c.getContext('2d',{willReadFrequently:true});x.scale(S,S);x.lineCap='round';x.lineJoin='round';return{c,x,S}}
// 一筆：很多根刷毛並排，每根深淺、長短、斷續都不一樣
function stroke(x,px,py,ang,len,w,col,{a=.85,bend=0,dry=.12}={}){
  const n=Math.max(3,Math.round(w*1.9)),[r,g,b]=rgb(col),ca=Math.cos(ang),sa=Math.sin(ang);
  for(let i=0;i<n;i++){
    if(rnd()<dry)continue;
    const o=(i/(n-1)-.5)*w,k=(rnd()-.5)*30+(i/(n-1)-.5)*10,l=len*rr(.72,1)/2,s=rr(-.06,.06)*len;
    const at=(t,q)=>[px+ca*t-sa*(o+q),py+sa*t+ca*(o+q)];
    const[p0,q0]=at(-l+s,0),[p1,q1]=at(s,bend),[p2,q2]=at(l+s,0);
    x.strokeStyle=`rgba(${r+k|0},${g+k|0},${b+k|0},${a*rr(.6,1)})`;x.lineWidth=w/n*rr(1.1,2);
    x.beginPath();x.moveTo(p0,q0);x.quadraticCurveTo(p1,q1,p2,q2);x.stroke()}
}
// 在形狀裡面塗滿筆觸
function fill(x,path,box,cols,n,w,len,ang,o={}){
  x.save();if(path){x.clip(path)}x.fillStyle=typeof cols==='function'?cols(box[0]+box[2]/2,box[1]+box[3]/2):cols[0];if(!o.nobase)x.fillRect(...box);
  for(let i=0;i<n;i++){const px=box[0]+rnd()*box[2],py=box[1]+rnd()*box[3];stroke(x,px,py,(typeof ang==='function'?ang(px,py):ang)+rr(-.25,.25),len*rr(.6,1.3),w*rr(.6,1.3),typeof cols==='function'?cols(px,py):pick(cols),o)}
  x.restore();
}
// 線：重疊兩次、微微歪斜，像用小筆畫的
function line(x,d,col,w,a=.9){const p=new Path2D(d);x.save();x.strokeStyle=col;x.globalAlpha=a;x.lineWidth=w;x.stroke(p);x.translate(rr(-.2,.2),rr(-.2,.2));x.globalAlpha=a*.5;x.lineWidth=w*.6;x.stroke(p);x.restore()}
// 收尾：邊緣歪一點、顏料厚度打光、紙紋；mask 決定外框的毛邊
function finish({c,x,S},{wob=.6,relief=.5,grain=7,mask=null}={}){
  const W=c.width,H=c.height,im=x.getImageData(0,0,W,H),d=im.data,out=new Uint8ClampedArray(d.length),L=new Float32Array(W*H),A=wob*S;
  for(let y=0;y<H;y++)for(let q=0;q<W;q++){
    const u=q/S,v=y/S,nx=(noise(u*.55,v*.55)-.5)*2*A+(noise(u*1.9+9,v*1.9)-.5)*A,ny=(noise(u*.55+40,v*.55+7)-.5)*2*A+(noise(u*1.9,v*1.9+31)-.5)*A;
    const sx=Math.min(W-1,Math.max(0,q+nx|0)),sy=Math.min(H-1,Math.max(0,y+ny|0)),i=(y*W+q)*4,j=(sy*W+sx)*4;
    out[i]=d[j];out[i+1]=d[j+1];out[i+2]=d[j+2];out[i+3]=d[j+3];L[y*W+q]=d[j]*.3+d[j+1]*.59+d[j+2]*.11}
  for(let y=0;y<H;y++)for(let q=0;q<W;q++){const i=(y*W+q)*4;if(!out[i+3])continue;
    const p=y*W+q,up=y>1&&q>1&&out[((y-2)*W+q-2)*4+3]>200?L[p-2*W-2]:L[p],e=Math.max(-26,Math.min(26,(L[p]-up)*relief)),g=(h2(q>>1,y>>1)-.5)*grain+(noise(q/S*2.6,y/S*2.6)-.5)*grain,k=e+g;
    out[i]+=k;out[i+1]+=k;out[i+2]+=k*.92;if(mask)out[i+3]*=mask(q/S,y/S)}
  im.data.set(out);x.putImageData(im,0,0);return c;
}
const edge=(w,h,r,rough=1.2,inset=2)=>(u,v)=>{const ax=Math.abs(u-w/2)-(w/2-inset-r),ay=Math.abs(v-h/2)-(h/2-inset-r),d=Math.hypot(Math.max(ax,0),Math.max(ay,0))+Math.min(Math.max(ax,ay),0)-r;if(d<-rough*1.6)return 1;
  const s=ay>ax?noise(u*.22,v*2.4):noise(u*2.4,v*.22),t=d+(s-.5)*rough*1.9+(noise(u*3.2,v*3.2)-.5)*rough*1.1;return t<-.25?1:t>.35?0:1-(t+.25)/.6};

const SKY={morning:['#e79c9c','#f0b0a6','#f5c4b0','#fae0c4'],noon:['#86c1d3','#a5d2dc','#c6e2df','#f3efd8'],dusk:['#e08f7c','#eda083','#f5b98f','#fbdaa4'],night:['#4a55a6','#6469bd','#9585cf','#f2b9c6']};
const SPOT={morning:['#d79ab0','#fbe6d2','#f7c2a6'],noon:['#8fb6dc','#ffffff','#f7e7c4'],dusk:['#d1788a','#fbd08c','#e27a5a'],night:['#7c78cc','#c9a2dc','#5a66b8']};
const time=h=>h<6||h>=20?'night':h<11?'morning':h<17?'noon':'dusk';
function scene(W,T,st){
  seed=11;const nt=T==='night',sky=SKY[T],l=layer(W,180,3),{x}=l,D=W-353,nz=(c,t=.52)=>nt?mix(c,'#5560b0',t*.45):T==='dusk'?mix(c,'#c9785a',.14):c;
  const grad=(px,py)=>{const t=Math.min(2.99,Math.max(0,py/125*3+rr(-.55,.55))),i=Math.floor(t);return mix(sky[i],sky[i+1],t-i)};
  fill(x,null,[0,0,W,180],grad,W*2.4,8,46,(a,b)=>-.12+Math.sin(a*.02+b*.03)*.25,{bend:2});
  for(let i=0;i<W/9;i++)stroke(x,rr(0,W),rr(0,115),rr(-.4,.15),rr(18,48),rr(4,9),pick(SPOT[T]),{a:.3,dry:.45,bend:2});
  if(st>=5&&!nt)['#e8746a','#f2b45f','#f3db83','#8fc29a','#86aede','#ab96cf'].forEach((c,i)=>{const r=78-i*4.6,cx=168+D*.8;for(let t=3.2;t<6.25;t+=.1)stroke(x,cx+Math.cos(t)*r*1.05,132+Math.sin(t)*r,t+1.57,14,4.4,c,{a:.5,bend:-.8,dry:.3})});
  // 山坡
  const back=new Path2D(`M-4 131C${W*.1} 119 ${W*.17} 108 ${W*.27} 108S${W*.45} 118 ${W*.56} 127S${W*.86} 113 ${W+4} 110V184H-4z`),bc=['#7fb59c','#6fa79b','#93c2a2','#5f98a0','#86b48c'].map(c=>nz(c));
  fill(x,back,[-4,104,W+8,80],bc,W*1.5,6,30,(a,b)=>.2*Math.sin(a*.025+1),{bend:1.5});
  const fy=a=>{const t=a/W;return 151-15*Math.sin(Math.min(1,t*1.55)*Math.PI*.5+0)*(t<.62?1:1-(t-.62)*1.6)+(t>.62?2:0)};
  let d=`M-4 184V${fy(0)}`;for(let a=0;a<=W+6;a+=6)d+=`L${a} ${fy(a).toFixed(1)}`;
  const gc=['#8fa65a','#7d9c58','#a3b05c','#6f9763','#95ab66'].map(c=>nz(c));
  fill(x,new Path2D(d+'V184z'),[-4,130,W+8,54],gc,W*1.7,5.5,26,(a,b)=>-.1+.22*Math.sin(a*.03),{bend:-1.5});
  for(let i=0;i<W/5;i++){const a=rr(0,W);stroke(x,a,rr(fy(a)+9,180),rr(-.3,.2),rr(9,24),rr(2.5,5),nz(pick(['#c9c65a','#5f93a8','#d8cf6e','#4f8577','#e2b98a','#6c9fae'])),{a:.5,dry:.35})}
  for(let i=0;i<W/3;i++){const a=rr(0,W),b=rr(fy(a)+6,177),v=rr(3,6);x.strokeStyle=nz(pick(['#5f8443','#b9c36a','#4c7650']));x.globalAlpha=.6;x.lineWidth=.7;x.beginPath();x.moveTo(a,b);x.lineTo(a+rr(-1.6,1.6),b-v);x.stroke()}x.globalAlpha=1;
  // 小屋
  x.save();x.translate(D,0);
  fill(x,new Path2D('M232 160q36-7 76 0q-10 8-40 8t-36-8z'),[230,150,80,20],[nz('#5f8650'),nz('#6b8f58')],40,3.5,18,0,{a:.6,nobase:1});
  fill(x,new Path2D('M236 116L300 116 299 159Q268 162 238 159z'),[234,112,70,50],['#f9f3ea','#f3e8dc','#fdfaf4','#f0dcd2','#e9dfe2'].map(c=>nz(c,.44)),170,4.2,13,(a,b)=>1.3+.4*Math.sin(b),{a:.75});
  fill(x,new Path2D('M286 94h8v24h-8z'),[284,92,12,28],['#a5523a','#8f432f','#b9654a'].map(c=>nz(c,.45)),26,2.4,8,1.57);line(x,'M285 94.500h10',nz('#7d3a2a',.45),2.2);
  fill(x,new Path2D('M268 88Q271 88 274 91L305 118.500Q306 121 302 121L235 121.500Q230 121 233 117.500L264 90.500z'),[229,86,80,37],['#d2603f','#c04f33','#e07a50','#b8482f','#e98c62'].map(c=>nz(c,.45)),190,3.6,15,(a,b)=>a<268?-.72+(b-100)*.02:.72,{a:.85});
  line(x,'M233 121Q268 123 304 120.500',nz('#8f3a28',.45),1.3,.7);
  const win=nt?['#ffd77c','#ffc65a','#ffe6a4']:T==='dusk'?['#fbd38a','#f7e0a8']:['#dfe9e0','#f6efd4','#c9dcd9'];
  fill(x,new Path2D('M247 128h15v14h-15z'),[246,127,17,16],win,36,2.6,8,.8);line(x,'M247 128h15v14h-15zM254.500 128v14M247 135h15',nt?'#5a3b30':'#8a6040',1.5);
  fill(x,new Path2D('M272.500 159V143Q273 135.500 279.500 135.500T286.500 143V159z'),[271,134,17,27],['#9a6a43','#8a5a38','#ad7d52'].map(c=>nz(c,.4)),44,2.2,12,1.57);line(x,'M272.500 159V143Q273 135.500 279.500 135.500T286.500 143V159',nz('#61402c',.3),1.2);x.fillStyle=nz('#4a2f22',.2);x.beginPath();x.arc(283.500,149,1,0,7);x.fill();
  if(nt)for(let i=0;i<60;i++)stroke(x,262+rr(-26,26),164+rr(-4,9),rr(-.2,.2),rr(8,18),3,pick(['#ffd97a','#ffc861']),{a:.24,dry:.35});
  if(st>=3){line(x,'M233 122Q250 130 268 124T304 121',nz('#5a4a44',.2),.7);[[238,126],[245,128],[252,128.500],[260,127],[268,125.500],[276,125.500],[284,126],[292,125.500],[299,124]].forEach(([a,b],i)=>{const c=['#f4c04a','#e8644a','#6fa6d8','#ee93ab'][i%4];if(nt){x.fillStyle=c+'55';x.beginPath();x.arc(a,b,3.6,0,7);x.fill()}x.fillStyle=c;x.beginPath();x.ellipse(a,b,1.5,1.9,0,0,7);x.fill()})}
  const flower=(a,b,c,k=1)=>{line(x,`M${a} ${b+7*k}Q${a+.6} ${b+3} ${a} ${b}M${a} ${b+5.500*k}l-2.400 -1.800M${a} ${b+5.500*k}l2.400 -1.800`,nz('#4c7a3f'),1);x.fillStyle=nz(c,.3);for(let i=0;i<5;i++){x.beginPath();x.arc(a+Math.cos(i*1.257)*1.9*k,b+Math.sin(i*1.257)*1.9*k,1.5*k,0,7);x.fill()}x.fillStyle=nz('#f0b83f',.2);x.beginPath();x.arc(a,b,1.2*k,0,7);x.fill()};
  (st>=1?[[216,150,'#ea86a0'],[225,153,'#f3c95c'],[208,157,'#fbf4ea'],[244,164,'#ea86a0'],[262,166,'#f3c95c'],[294,163,'#b79ad6'],[330,168,'#ea86a0'],[232,168,'#fbf4ea']]:[[216,152,'#ea86a0'],[225,155,'#f3c95c']]).forEach(f=>flower(...f));
  if(st>=2){x.save();const c=['#fdfaf2','#f3ece0'].map(c=>nz(c,.36));for(const y of[153,159])for(let a=307;a<345;a+=8)stroke(x,a+3,y,.02,12,1.8,c[0],{a:.95,dry:.05});for(let a=307;a<=345;a+=6.300){fill(x,new Path2D(`M${a-1.500} 164V149l1.500-2.600 1.500 2.600V164z`),[a-2,146,4,19],c,6,1.4,10,1.57)}x.restore()}
  x.restore();
  return finish(l,{wob:.5,relief:.32,mask:edge(W,180,22)});
}
// 太陽或月亮，一圈一圈往外畫
function sun(T){seed=21;const nt=T==='night',l=layer(84,84,3),{x}=l;
  const ring=(r0,r1,cols,a,n)=>{for(let i=0;i<n;i++){const r=rr(r0,r1),t=rr(0,6.28);stroke(x,42+Math.cos(t)*r,42+Math.sin(t)*r,t+1.57,Math.min(24,r*1.1),rr(2.5,4.6),pick(cols),{a,bend:-(Math.min(24,r*1.1)**2)/(r+1)/9,dry:.2})}};
  if(nt){ // 笑咪咪的月亮
    ring(22,35,['#ffe3a0','#f7c9c4','#fbeab8'],.34,70);ring(0,20,['#ffe08a','#ffd66e','#ffeaa6'],.95,150);
    x.fillStyle='#f59f7e';x.globalAlpha=.55;for(const a of[-10,10]){x.beginPath();x.ellipse(42+a,46,3.2,2.1,0,0,7);x.fill()}x.globalAlpha=1;
    line(x,'M31.500 40Q34.500 43.500 37.500 40M46.500 40Q49.500 43.500 52.500 40M37.500 48Q42 53 46.500 48','#9a5a3a',1.5)}
  else{const C=T==='dusk'?['#f0a860','#f7c077','#d9583f','#e8744c','#f0925a']:['#f9dc9e','#fdf0cd','#f0a233','#f5b740','#f9cb62'];ring(26,36,[C[0],SPOT[T][1],SKY[T][2]],.42,80);ring(20,27,[C[1],C[0]],.8,90);ring(0,18,[C[2],C[3],C[4]],.95,130);ring(17,19,[C[2]],.7,26)}
  return finish(l,{wob:.5,relief:.32})}
function tree(nt,k){seed=31+k;const f=c=>nt?mix(c,'#5560b0',.2):c,l=layer(44,52,4),{x}=l;
  fill(x,new Path2D('M19 50Q21 42 20.500 32L14 26 16 25 21.500 30 22 24H24L24 30 30 25 31 27 25.500 33Q25 42 28 50z'),[12,22,22,30],['#7a5236','#694430','#91663f'].map(f),50,1.8,11,1.57);
  const p=new Path2D();for(const[a,b,r]of[[22,13,10.5],[12,18,8],[32,18,8.500],[14,26,8],[30,27,8],[22,24,10]])p.moveTo(a+r,b),p.arc(a,b,r,0,7);
  fill(x,p,[2,1,40,36],(a,b)=>f(pick(b+a*.3<19?['#a3b866','#8fae5e','#b9c878']:b<26?['#6f9a58','#7fa65c','#5d8a55']:['#4c7a55','#5a8655','#437064'])),260,3.4,7,(a,b)=>Math.atan2(b-20,a-22)+1.57,{a:.85});
  return finish(l,{wob:.7})}
function cloud(k){seed=50+k;const l=layer(46,22,4),{x}=l,p=new Path2D();for(const[a,b,r]of[[12,14,5.500],[20,10,7],[29,10.500,6],[36,14.500,4.500],[24,14.500,5.500]])p.moveTo(a+r,b),p.arc(a,b,r,0,7);
  fill(x,p,[4,2,40,18],(a,b)=>pick(b<12?['#fffdf6','#fdf4ea']:['#f6dfd6','#fdf1e6','#f3e3e0']),90,3.2,9,(a,b)=>-.3,{a:.8});for(let i=0;i<9;i++)stroke(x,rr(8,40),rr(16,19),0,rr(6,13),1.8,'#fff6ec',{a:.6,dry:.4});return finish(l,{wob:.6})}

const CATS=[['#ea8138','#d9692a','#f5a55c','#8f3f1c'],['#4a424c','#38313b','#645a68','#1e1a22'],['#a3a4ae','#8c8d99','#bfc0c8','#55565f'],['#f3e2c6','#e4cda8','#fdf3e0','#9a7b57']];
const DOGS=[['#b98a5c','#a67748','#d0a679','#5e3d25','#7c5133'],['#ece1d0','#d8c9b4','#fbf5ea','#8a745c','#a98b6b'],['#7d543a','#694530','#976b4c','#36231a','#4c3122']];
const INK='#33241f';
function blob(x,path,box,c,n,w,len,ang){fill(x,path,box,[c[0],c[1],c[2],c[0]],n,w,len,ang,{a:.8});x.save();x.strokeStyle=c[3];x.globalAlpha=.55;x.lineWidth=.55;x.stroke(path);x.restore()}
function cat(x,c,on){
  if(on('tail')){for(const[w,q,a]of[[4.6,c[3],.6],[3.8,c[1],1],[2,c[2],.6]]){x.strokeStyle=q;x.globalAlpha=a;x.lineWidth=w;x.stroke(new Path2D('M11 30C3 31 5.500 23 4 18.500C3 15 1.500 14 2.500 11.500'))}x.globalAlpha=1}
  const light=c===CATS[1];if(on('body')){
  blob(x,new Path2D('M9 33.500C5.500 31 6 24 11 20.500C15 18 20 17 24.500 18.500C28 22 27 28 27.500 33Q26 34.500 23.500 34L22.800 28.500 21.500 34Q19 35 17.500 34z'),[4,16,26,20],c,120,2.4,8,1.2);
  line(x,'M9.500 33.500C7.500 28 12 24.500 16 27.500Q18.500 30 17.500 33.500',c[3],.6,.6);
  blob(x,new Path2D('M16.500 11L16 2.500Q16.800 1.400 18 2.500L22 6.200Q24 5.800 26 6.300L30.200 3Q31.400 2.200 31.800 3.500L31.600 11.500Q33 19.500 24 20Q15 19.600 16.500 11z'),[14,1,20,20],c,120,2.2,6,(a,b)=>Math.atan2(b-12,a-24)+1.57);
  x.fillStyle='#f0a79a';x.globalAlpha=.8;x.fill(new Path2D('M17.500 4.500L20.300 7 17.900 9zM30.400 5L27.800 7 30.200 9z'));x.globalAlpha=1;
  x.fillStyle='#d9685f';x.fill(new Path2D('M23.100 14.300h1.900l-.950 1.200z'));const m=light?'#b9aebb':INK;line(x,'M24 15.500Q23.800 17 22.200 16.700M24 15.500Q24.200 17 25.800 16.700',m,.55);line(x,'M18.500 14.600L13 13.700M18.500 15.800L13.500 16.800M29.500 14.600L35 13.700M29.500 15.800L34.500 16.800',m,.4,.75)}
  if(on('eyes'))for(const a of[20.600,27.400]){if(light){x.fillStyle='#f3cc58';x.beginPath();x.arc(a,12.300,1.700,0,7);x.fill()}x.fillStyle=light?'#17131a':INK;x.beginPath();x.ellipse(a,12.300,1,1.300,0,0,7);x.fill();x.fillStyle='#fff';x.beginPath();x.arc(a+.35,11.800,.38,0,7);x.fill()}}
function dog(x,c,on){
  if(on('tail')){for(const[w,q,a]of[[4,c[3],.5],[3.2,c[0],1],[1.6,c[2],.6]]){x.strokeStyle=q;x.globalAlpha=a;x.lineWidth=w;x.stroke(new Path2D('M8 20C4 17 5.500 12 3 7.500'))}x.globalAlpha=1}
  if(on('body')){
  blob(x,new Path2D('M7 20Q8 16.500 13 17L25 16.500Q30 18 29 24L29.500 34H25.800L25 28.500 24 34H20.800L20.500 27.500H14.500L13.800 34H10.400L10 28.500 9.300 34H6.200z'),[4,14,28,22],c,130,2.4,9,(a,b)=>b>27?1.57:.1);
  blob(x,new Path2D('M21 9.500Q22 2.800 29 3Q35 3.400 35.500 9L40 11.200Q41.500 12.500 40 14.500Q37 17.500 32 18.500Q22 19.500 21 9.500z'),[19,1,24,20],c,110,2.2,7,.2);
  blob(x,new Path2D('M24.500 4.500Q20 4 19.500 9.500Q19 16 22 17.500Q25.500 17.500 26.500 11Q27 6 24.500 4.500z'),[18,3,10,16],[c[4],c[3],c[4],c[3]],40,1.8,7,1.5);
  x.fillStyle=INK;x.beginPath();x.ellipse(39.800,11.200,1.700,1.300,.2,0,7);x.fill();line(x,'M38.800 14Q36.500 16.300 33.800 14.800',INK,.65)}
  if(on('eyes')){x.fillStyle=INK;x.beginPath();x.ellipse(32,9.300,1,1.300,0,0,7);x.fill();x.fillStyle='#fff';x.beginPath();x.arc(32.300,8.800,.38,0,7);x.fill()}}
// 一個人：先照順序給每位成員不同的髮型和髮色，衣服用成員自己的顏色（和 index.html 的 PAL 同一組）
const SHIRT={a:'#4a7c64',b:'#c2553c',c:'#6f63b5',d:'#3f74a3',e:'#6b7a2c',f:'#b34f7d'},KSHIRT=['#e9a13b','#5b9bb8','#e27a8c','#7fa65c'];
const HAIRS=['#5d3b28','#7a4a2c','#2f2523','#8f5c34','#3d2c26','#a9713f'],CUTS=['short','bob','wavy','bun','curly','long'];
const tones=c=>[c,mix(c,'#1c1420',.13),mix(c,'#ffffff',.2),mix(c,'#1c1420',.5)];
function person(x,k,kid,on){
  const i=kid?+k:Object.keys(SHIRT).indexOf(k),cut=CUTS[(kid?i*2+3:i)%6],hair=tones(HAIRS[(kid?i+1:i)%6]),top=tones(kid?KSHIRT[i%4]:SHIRT[k]),skin=['#f3c9a8','#eab994','#f9d8bd','#a8694a'],pants=tones(kid?'#6b7fa3':'#4a5273');
  const hy=kid?15:10,sh=hy+8,hip=kid?29:27; // 頭的中心、肩膀、褲頭
  if(on('body')){
    if(cut==='long'||cut==='wavy')blob(x,new Path2D(`M8 ${hy}Q7 ${sh+7} 10 ${sh+7}H20Q23 ${sh+7} 22 ${hy}z`),[6,hy,18,18],hair,50,2.2,8,1.5);
    if(cut==='bun')blob(x,new Path2D(`M11.500 ${hy-8.5}a3.500 3.200 0 1 0 7 0a3.500 3.200 0 1 0 -7 0`),[10,hy-13,10,9],hair,26,1.8,4,1);
    blob(x,new Path2D(`M10.300 ${hip-1}H19.700L20 38.500H16.200L15 ${hip+4} 13.800 38.500H10z`),[9,hip-2,12,15],pants,60,1.9,7,1.5);
    for(const a of[11.5,18.5]){x.fillStyle='#5a3a2c';x.beginPath();x.ellipse(a,39,2.7,1.5,0,0,7);x.fill()}
    const arm=new Path2D(`M11 ${sh+1.2}Q7.300 ${sh+4} 7.600 ${hip-1.5}`);x.strokeStyle=top[3];x.lineWidth=4;x.globalAlpha=.55;x.stroke(arm);x.globalAlpha=1;x.strokeStyle=top[1];x.lineWidth=3.300;x.stroke(arm);x.fillStyle=skin[0];x.beginPath();x.arc(7.600,hip-.3,1.6,0,7);x.fill();
    blob(x,new Path2D(`M11.500 ${sh}Q15 ${sh-1} 18.500 ${sh}Q21 ${sh+2} 20.800 ${hip+1.5}Q15 ${hip+3} 9.200 ${hip+1.5}Q9 ${sh+2} 11.500 ${sh}z`),[8,sh-2,14,hip-sh+6],top,80,2.2,7,1.35);
    blob(x,new Path2D(`M8.300 ${hy}a6.700 7 0 1 0 13.400 0a6.700 7 0 1 0 -13.400 0`),[8,hy-8,14,16],skin,70,2.2,6,.4);
    x.fillStyle='#e8806f';x.globalAlpha=.42;for(const a of[10.700,19.300]){x.beginPath();x.ellipse(a,hy+2.9,1.6,1.1,0,0,7);x.fill()}x.globalAlpha=1;
    line(x,`M13.300 ${hy+3.4}Q15 ${hy+5} 16.700 ${hy+3.4}`,'#8f3f35',.7);
    const T=hy-8.2,fringe={short:`M8 ${hy-.5}Q6.800 ${T} 15 ${T}T22 ${hy-.5}Q21 ${hy-3.5} 19 ${hy-4}Q14 ${hy-2.5} 10.500 ${hy-4}Q9 ${hy-3} 8 ${hy-.5}z`,curly:`M7.500 ${hy+1}Q5.500 ${hy-3} 8 ${hy-5}Q9 ${T-1} 12.500 ${T}Q15 ${T-2} 17.500 ${T}Q21.500 ${T-.5} 22 ${hy-5}Q24.500 ${hy-3} 22.500 ${hy+1}Q21 ${hy-3} 18.500 ${hy-3.5}Q15 ${hy-5} 12 ${hy-3.5}Q9 ${hy-3} 7.500 ${hy+1}z`,
      bun:`M8 ${hy}Q7 ${T} 15 ${T}T22 ${hy}Q21 ${hy-4} 15 ${hy-5}Q9 ${hy-4} 8 ${hy}z`,bob:`M8 ${hy+5.5}Q5.600 ${T} 15 ${T}T22 ${hy+5.5}Q20.300 ${hy+5.5} 20.500 ${hy-1}Q19 ${hy-3.5} 13 ${hy-4.5}Q10.500 ${hy-2} 9.500 ${hy-1}Q9.700 ${hy+5.5} 8 ${hy+5.5}z`}[cut]||`M7.600 ${hy+4}Q6 ${T} 15 ${T}T22.400 ${hy+4}Q20.800 ${hy-2} 15 ${hy-5}Q9.200 ${hy-2} 7.600 ${hy+4}z`;
    blob(x,new Path2D(fringe),[5,hy-11,20,18],hair,60,1.9,6,(a,b)=>Math.atan2(b-hy,a-15)+1.57);
  }
  if(on('eyes'))for(const a of[12.300,17.700]){x.fillStyle=INK;x.beginPath();x.ellipse(a,hy+.6,.95,1.25,0,0,7);x.fill();x.fillStyle='#fff';x.beginPath();x.arc(a+.3,hy+.1,.35,0,7);x.fill()}
  if(on('arm')){const arm=new Path2D(`M19 ${sh+1.2}Q22.600 ${sh+4} 22.400 ${hip-1.5}`);x.strokeStyle=top[3];x.lineWidth=4;x.globalAlpha=.55;x.stroke(arm);x.globalAlpha=1;x.strokeStyle=top[0];x.lineWidth=3.300;x.stroke(arm);x.strokeStyle=top[2];x.lineWidth=1;x.globalAlpha=.6;x.stroke(arm);x.globalAlpha=1;x.fillStyle=skin[0];x.beginPath();x.arc(22.400,hip-.3,1.6,0,7);x.fill()}
}
const shade=(x,nt)=>{if(!nt)return;x.globalCompositeOperation='source-atop';x.fillStyle='#7a6fd01f';x.fillRect(-9,-9,90,90);x.globalCompositeOperation='source-over'};
const shadow=(x,cx,cy,r)=>{x.save();x.globalAlpha=.3;x.fillStyle='#22405a';x.beginPath();x.ellipse(cx,cy,r,2.2,0,0,7);x.fill();x.restore()};
// part：tail 尾巴、arm 揮動的手、eyes 眼睛、body 其他部分。分開畫，才能各自動
const drawPet=(x,type,k,on)=>type==='dog'?dog(x,DOGS[k%3],on):cat(x,CATS[k%4],on);
function pet(type,k,part,nt){seed=70+k;const l=layer(48,42,5),{x}=l;x.translate(3,3);if(part==='body')shadow(x,18,34,15);drawPet(x,type,k,p=>p===part);if(part!=='eyes')shade(x,nt);return finish(l,{wob:.25,relief:.22})}
function human(k,kid,part,nt){seed=80+(kid?+k:k.charCodeAt(0));const l=layer(34,46,5),{x}=l;x.translate(2,4);if(part==='body')shadow(x,15,39.5,9);person(x,k,kid,p=>p===part);if(part!=='eyes')shade(x,nt);return finish(l,{wob:.22,relief:.22})}
// 頭像：臉放大，後面刷一塊底色
function face(type,k){seed=90+ +k;const l=layer(40,40,5),{x}=l,all=()=>true;fill(x,null,[0,0,40,40],type==='dog'?['#a9cdb4','#92bda4','#bcd8bf']:type==='kid'?['#b9d6e4','#a3c6d8','#d2e5ea']:['#f5c9b6','#f0b7a6','#f9dcc6'],90,6,22,-.4);
  x.translate(20,type==='dog'?22:21);x.scale(1.5,1.5);if(type==='kid'){x.translate(-15,-16);person(x,k,true,all)}else{x.translate(type==='dog'?-30:-24,-11.500);drawPet(x,type,k,all)}return finish(l,{wob:.3,relief:.25,mask:edge(40,40,9,1.4,1)})}
function pill(w,nt){seed=w;const l=layer(w,28,3),{x}=l;fill(x,null,[0,0,w,28],nt?['#fff6df','#fbeecf','#fffaf0']:['#fdf8ee','#f8efe0','#fffdf6'],w*1.1,5,22,.03);return finish(l,{wob:.4,relief:.8,grain:5,mask:edge(w,28,12.500,1.1,.9)})}
// 進度圈：底和「全部完成」的一圈分開畫，頁面只露出完成的部分，記一次家務就能立刻更新
function ring(full,nt){seed=5;const l=layer(84,84,3),{x}=l;
  const arc=(cols,w)=>{for(let t=0;t<6.29;t+=.045)stroke(x,42+Math.cos(t)*33,42+Math.sin(t)*33,t+1.57,11,w,pick(cols),{a:.8,bend:-.45,dry:.08})};
  if(full)arc(nt?['#ffc94d','#ffd76f','#fbb93c']:['#3f7a5f','#4c8a6b','#38705a'],8);
  else{x.save();x.beginPath();x.arc(42,42,31,0,7);x.clip();fill(x,null,[8,8,68,68],nt?['#fbf1ff','#efe4fb','#fff8f2']:['#d3e3cf','#c4dac8','#e1ebd6'],80,6,24,-.2,{a:.8});x.restore();arc(nt?['#b9aeea','#c8bdf0']:['#a9cfc5','#b9d9cc','#9dc6bf'],7)}
  return finish(l,{wob:.6,relief:.6})}
const KIND={scene,sun,tree,cloud,pet,human,face,pill,ring};
return{draw:async([kind,...a])=>{const c=KIND[kind](...a);return c.convertToBlob?c.convertToBlob({type:'image/webp',quality:.92}):new Promise(ok=>c.toBlob(ok,'image/webp',.92))}};
})();
if(typeof document==='undefined')onmessage=async e=>{try{postMessage({key:e.data.key,blob:await GOUACHE.draw(e.data.args)})}catch(x){postMessage({key:e.data.key,error:String(x)})}};
