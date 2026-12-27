// Starting, stopping and help: the start button in view on phones, slow loading, Esc, Mute, texts. Usage: node start.cjs load|phone|desktop
(async()=>{ const part=process.argv[2]||'phone'; const {OUT,open}=require('./lib.cjs'); let ok=0,bad=0; const t=(n,c,x='')=>{c?ok++:bad++; console.log(c?'ok  ':'FAIL',n,x);};
const {b,p,ctx}=await open(part==='phone'?{width:384,height:832}:{width:1440,height:900},part==='phone'?{hasTouch:true,isMobile:true}:{});
await p.addInitScript(()=>{ if(!localStorage.getItem('touge-night:settings')) localStorage.setItem('touge-night:settings',JSON.stringify({quality:'basic'})); });
const ready=()=>p.waitForFunction(()=>window.tougeNight?.loop,null,{timeout:60000}); const screen=()=>p.evaluate(()=>tougeNight.screen); const text=(id)=>p.textContent('#'+id);
if(part==='load'){
 // The font server never answers, and one picture hangs: the game says so, and still starts when it comes.
 let release; const held=new Promise(r=>{release=r;}); await ctx.route('https://fonts.googleapis.com/**',()=>{}); await ctx.route(/asphalt/,async r=>{ await held; await r.fallback(); });
 await p.goto('http://game.test/',{waitUntil:'commit'}); await p.waitForFunction(()=>/Unloading/.test(document.getElementById('load-status').textContent),null,{timeout:12000}).catch(()=>{}); t('a silent font server does not stop the game',/Unloading/.test(await text('load-status')),await text('load-status'));
 t('no help at first',await p.isHidden('#load-help')); await p.waitForSelector('#load-again',{state:'visible',timeout:20000}).catch(()=>{}); t('help after a while',await p.isVisible('#load-again')); await p.screenshot({path:OUT+'/start-load.png'});
 release(); await ready(); t('starts when it arrives',await screen()==='menu'); t('help is gone',await p.isHidden('#load-help'));
} else { await p.goto('http://game.test/'); await ready(); await p.waitForTimeout(500);
 const inView=(id)=>p.evaluate(i=>{ const r=document.getElementById(i).getBoundingClientRect(); const e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return r.width>0&&r.top>=0&&r.bottom<=innerHeight&&e?.id===i; },id);
 if(part==='phone'){
  for(const [w,h] of [[384,832],[320,568],[844,340],[768,1024]]){ await p.setViewportSize({width:w,height:h}); await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(400); t(`start in view ${w}x${h}`,await inView('start-now')||await inView('start')); await p.screenshot({path:`${OUT}/start-${w}.png`}); t('and says there is more',await inView('start')||await p.isVisible('#start-more'));
   await p.evaluate(()=>document.getElementById('start').scrollIntoView({block:'center'})); await p.waitForTimeout(400); t('only one of them',await inView('start')&&await p.isHidden('#start-bar')); await p.evaluate(()=>scrollTo(0,99999)); await p.waitForTimeout(400); t('and at the end',await inView('start-now')||await inView('start'));
   const under=await p.evaluate(()=>{const a=document.getElementById('start-bar').getBoundingClientRect(); return !a.width||[...document.querySelectorAll('#panel-world .credit')].every(e=>e.getBoundingClientRect().bottom<=a.top);}); t('the bar covers nothing at the end',under); }
  await p.setViewportSize({width:384,height:832}); await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(300); await p.tap('#start-more'); await p.waitForTimeout(900); t('Settings goes on',await p.evaluate(()=>scrollY>100));
  await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(300); await p.tap('#tune-open'); await p.waitForTimeout(300); t('no bar over the tuning',await p.isHidden('#start-bar')); await p.tap('#tune-close'); await p.waitForTimeout(300);
  await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(300); await p.tap('#start-now'); t('it starts',await screen()==='race'); t('the clock is explained',/Clock starts at the line/.test(await text('hud-delta'))&&await p.isVisible('#hud-delta'));
  await p.waitForTimeout(400); await p.screenshot({path:OUT+'/start-race.png'}); await p.tap('#touch [data-press=pause]'); const help=await text('key-list'); t('help names the buttons, no keys',/Gas/.test(help)&&/Drift/.test(help)&&!/WASD|Esc/.test(help),help); t('place on the pause page',/Kurokami Pass at night, wet\. Kaze R/.test(await text('pause-where')),await text('pause-where'));
  await p.tap('#pause-mute'); t('Mute',await p.evaluate(()=>tougeNight.settings.muted)&&await text('pause-mute')==='Sound on'); await p.screenshot({path:OUT+'/start-pause.png'}); await p.tap('#pause-mute'); t('and back',!await p.evaluate(()=>tougeNight.settings.muted)); t('nothing too wide',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.evaluate(()=>scrollTo(0,500)); await p.tap('#quit'); await p.waitForTimeout(400); t('start in view after a race',await inView('start-now'));
 } else {
  t('no bar on a computer',await p.isHidden('#start-bar')); await p.click('#tune-open'); await p.keyboard.press('Escape'); t('Esc closes Tuning',await p.isHidden('#tuning')&&await screen()==='menu');
  const card=await text('daily-what'); await p.click('#daily'); await p.keyboard.press('Escape'); t('daily: card and race agree',await text('pause-where')===card,card+' | '+await text('pause-where'));
  // Some browsers send the key to the page as well, right after leaving.
  await p.evaluate(()=>document.addEventListener('fullscreenchange',()=>{ if(!document.fullscreenElement) setTimeout(()=>{ window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'})); window.dispatchEvent(new KeyboardEvent('keyup',{code:'Escape'})); globalThis.late=true; }); }));
  await p.keyboard.press('KeyF'); await p.waitForFunction(()=>!!document.fullscreenElement); await p.keyboard.press('Escape'); await p.waitForFunction(()=>!document.fullscreenElement,null,{timeout:4000}).catch(()=>{}); t('Esc leaves full screen, still paused',await screen()==='paused'&&!await p.evaluate(()=>!!document.fullscreenElement));
  await p.waitForFunction(()=>globalThis.late); t('the same press does not resume',await screen()==='paused'); await p.waitForTimeout(700); await p.keyboard.press('Escape'); t('the next Esc resumes',await screen()==='race');
  await p.keyboard.press('KeyL'); t('L says so',/Racing line off/.test(await text('hud-message')),await text('hud-message')); t('all keys in the strip',/Racing line/.test(await text('hud-keys'))&&/Mute/.test(await text('hud-keys'))&&/Full screen/.test(await text('hud-keys')));
  t('one line above the clock',await p.evaluate(()=>document.querySelector('.big').getBoundingClientRect().height<30)); await p.waitForTimeout(400); await p.screenshot({path:OUT+'/start-desktop.png'});
 } }
console.log(ok,'ok',bad,'fail'); await b.close(); process.exit(bad?1:0); })().catch(e=>{console.error(String(e).slice(0,500));process.exit(1);});
