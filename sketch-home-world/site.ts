/* eslint-disable */
// @ts-nocheck
const DIST = new URL('../dist', import.meta.url).pathname;
const HERE = new URL('.', import.meta.url).pathname;
const SKETCH = ['/sky.html', '/quads.bin', '/tops.bin', '/meta.json'];
const inject = `<style>
html{background:#0d0a0c}body{background:transparent!important}
#sky{position:fixed;inset:0;width:100%;height:100%;border:0;pointer-events:none;z-index:0}
main{background:transparent!important;z-index:1}
header{background:transparent!important;border:0!important;min-height:min(74vh,760px)}
header>img,header>.hero-overlay{display:none!important}
header::before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse 60% 78% at 22% 18%,rgb(9 6 8/.88),rgb(9 6 8/.6) 45%,transparent),linear-gradient(rgb(9 6 8/.66),transparent 60%)}
#projects .bg-bg-elevated{background:rgb(20 17 20/.86)}#projects .bg-bg-elevated-2{background:rgb(27 23 27/.88)}
</style>`;
const link = `<script>const paint=()=>{for(const e of document.querySelectorAll('header span,header p,header div,#projects span')){const n=e.firstChild;if(n&&n.nodeType===3&&n.data.trim().startsWith('[kryo@dev')&&!e.classList.contains('prompt')){const only=e.childNodes.length===1;if(only)e.classList.add('prompt');else e.style.setProperty('color','#ff2247')}}};addEventListener('load',()=>{paint();new MutationObserver(paint).observe(document.querySelector('header'),{childList:true,subtree:true});const s=document.getElementById('sky').contentWindow;const say=(m)=>s.postMessage(m,'*');
addEventListener('scroll',()=>say({scroll:Math.min(1,scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight))}),{passive:true});
addEventListener('pointermove',(e)=>say({x:e.clientX,y:e.clientY}),{passive:true});document.addEventListener('pointerleave',()=>say({out:1}));addEventListener('pointerdown',(e)=>{if(!e.target.closest('a,button'))say({click:[e.clientX,e.clientY]})});
const go=document.querySelector('header a[href="/world"]');go.addEventListener('click',(e)=>{e.preventDefault();say({leave:1});const m=document.querySelector('main');m.style.transition='opacity .45s';m.style.opacity=0;setTimeout(()=>{location.href='/world.html'},1500)});addEventListener('pageshow',(e)=>{if(e.persisted)location.reload()});
const list=document.querySelector('#projects ul');list.addEventListener('mouseover',(e)=>{const li=e.target.closest('li');if(li)say({hot:[...list.children].indexOf(li)})});list.addEventListener('mouseleave',()=>say({hot:-1}))})</script>`;
const holo = `<style>
#projects{background:linear-gradient(90deg,rgb(9 6 8/.86) 38%,rgb(9 6 8/.25) 56%,transparent 70%)!important}
#projects aside>button{transform:perspective(1100px) rotateY(-7deg) scale(.8);box-shadow:0 0 60px rgb(255 34 71/.28);mask-image:none!important;opacity:.93}
#projects aside>div:last-child{margin-top:9rem;background:radial-gradient(ellipse closest-side,rgb(9 6 8/.85),transparent)}
</style>`;
const frameless = `<style>
@media (width>=64rem){
#projects>div{column-gap:4rem!important}
#projects>div>:nth-child(1),#projects>div>:nth-child(2){grid-column:1/span 6!important}
#projects aside{grid-column:7/span 6!important}
header .lg\\:col-span-8{grid-column:1/span 6!important}
}
header{--muted:#9d989e!important}.prompt{color:#ff2247!important}
main{text-shadow:0 0 8px #090608,0 0 3px #090608}
#projects{max-width:none!important;padding:7rem 0 6rem!important;background:none;position:relative}
#projects::before{content:"";position:absolute;inset:-6rem 0 0;z-index:-1;background:linear-gradient(90deg,rgb(9 6 8/.88) 30%,rgb(9 6 8/.5) 52%,rgb(9 6 8/.06) 76%);mask-image:linear-gradient(transparent,#000 16rem,#000 86%,transparent)}
#projects{isolation:isolate}
#projects>div{max-width:1600px;margin:auto;padding:0 2rem}
#projects>div>:nth-child(2),#projects aside,#projects .bg-bg-elevated,#projects .bg-bg-elevated-2{background:none!important;border-color:transparent!important}
#projects .border-b,#projects .border-t{border-color:transparent!important}
#projects .divide-y>*{border-color:transparent!important}
#projects>div>:nth-child(2)>[aria-hidden],#projects li>div,#projects aside>div:first-child{display:none!important}
#projects li{padding:.15rem 0;transition:background .2s}
#projects li[class*="bg-mauve"]{box-shadow:none!important;background:linear-gradient(90deg,transparent,rgb(255 34 71/.22) 12%,rgb(255 34 71/.1) 60%,transparent)!important}
#projects aside>button{width:78%!important;border:0!important;mask-image:linear-gradient(#000 82%,transparent),linear-gradient(90deg,transparent,#000 7%,#000 93%,transparent);mask-composite:intersect;background-color:transparent!important}
#projects aside span[class*="bg-bg-elevated"]{padding-left:0}
#projects aside>div:last-child{background:radial-gradient(ellipse closest-side,rgb(9 6 8/.78),transparent)}
footer{border:0!important;position:relative;background:rgb(9 6 8/.0)}
header{min-height:92vh!important}
header a[href="/world"]{position:absolute!important;left:50%;bottom:7vh;translate:-50% 0;width:auto!important;margin:0!important;box-shadow:none!important;border:0!important;aspect-ratio:auto!important}
header a[href="/world"]>span:first-child,header a[href="/world"]>.glint,header a[href="/world"]>[role=tooltip]{display:none!important}
header a[href="/world"]>span:last-child{position:relative!important;left:0!important;bottom:0!important;translate:none!important;transform:none!important;scale:1.25}
</style>`;
Bun.serve({ port: Number(process.env.PORT ?? 3462), hostname: '127.0.0.1', async fetch(r) { const p = new URL(r.url).pathname;
  if (p === '/') { const h = await Bun.file(DIST + '/index.html').text(); return new Response(h.replace('</head>', () => inject + (new URL(r.url).searchParams.has('boxes') ? '' : frameless) + (new URL(r.url).searchParams.has('holo') ? holo : '') + link + '</head>').replace('<div id="root">', () => '<iframe id="sky" src="/sky.html' + new URL(r.url).search + '"></iframe><div id="root">'), { headers: { 'content-type': 'text/html' } }); }
  if (SKETCH.includes(p)) return new Response(Bun.file(HERE + (p === '/sky.html' ? 'sky.html' : p.slice(1))));
  const f = Bun.file(DIST + p); return (await f.exists()) ? new Response(f) : new Response('no', { status: 404 }); } });
