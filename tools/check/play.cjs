// Real key events against the running game. Usage: node play.cjs keys|ghost|race|review|rest (each 1 to 2 minutes)
(async()=>{ const {b,p}=await require('./lib.cjs').open({width:1280,height:720}); const errs=[]; p.on('pageerror',e=>errs.push('PE '+e.message)); p.on('console',m=>{if(m.type()==='error')errs.push('CE '+m.text());});
const part=process.argv[2]; let ok=0,bad=0; const t=(n,c,x='')=>{c?ok++:bad++; console.log(c?'ok  ':'FAIL',n,x);};
await p.addInitScript(()=>{ if(!localStorage.getItem('touge-night:settings')) localStorage.setItem('touge-night:settings',JSON.stringify({quality:'low'})); });
await p.goto('http://game.test/'); await p.waitForFunction(()=>window.tougeNight?.loop,null,{timeout:60000});
const S=()=>p.evaluate(()=>({scr:tougeNight.screen,phase:tougeNight.session?.phase,keys:{...tougeNight.input.keys},v:tougeNight.session?.player.car.speed,steer:tougeNight.session?.player.input?.steer ?? tougeNight.session?.player.car.steer,cam:tougeNight.world.rig.mode,line:tougeNight.settings.line,muted:tougeNight.settings.muted,focus:document.activeElement?.id}));
let s=await S(); t('boots to menu',s.scr==='menu',s.focus); t('start focused',s.focus==='start');
const driveSrc=0; const drive=(until)=>p.evaluate(([u])=>{ const g=tougeNight,s=g.session; s.keyboard.update=(dt)=>s.autopilot.update(dt,s.cars); s.autopilot.skill=.92; let n=0; while(n<120*400 && !eval(u)){ s.step(1/120,{}); n++; } return [n/120,s.player.lap,s.phase]; },[until]); let r;
if(part==='keys'){
await p.keyboard.press('Enter'); s=await S(); t('Enter starts race',s.scr==='race');
for(const [k,a] of [['KeyW','up'],['ArrowUp','up'],['KeyS','down'],['ArrowDown','down'],['KeyA','left'],['ArrowLeft','left'],['KeyD','right'],['ArrowRight','right'],['Space','handbrake'],['KeyE','nitro'],['Enter','nitro'],['KeyR','reset']]){ await p.keyboard.down(k); const on=(await S()).keys[a]; await p.keyboard.up(k); const off=(await S()).keys[a]; t(k+' -> '+a,on===true&&!off); }
await p.keyboard.down('KeyD'); await p.keyboard.down('ArrowRight'); await p.keyboard.up('KeyD'); t('parallel keys hold',(await S()).keys.right===true); await p.keyboard.up('ArrowRight');
for(const c of ['hood','top','chase']){ await p.keyboard.press('KeyC'); s=await S(); t('C -> '+c,s.cam===c,s.cam); }
const l0=(await S()).line; await p.keyboard.press('KeyL'); t('L toggles line',(await S()).line===!l0); await p.keyboard.press('KeyL');
await p.keyboard.press('KeyM'); t('M mutes',(await S()).muted===true); await p.keyboard.press('KeyM');
await p.evaluate(()=>{const g=tougeNight; while(g.session.phase==='countdown') g.session.step(1/120,{});});
await p.keyboard.down('KeyW'); const w0=await p.evaluate(()=>tougeNight.session.time); await p.waitForFunction(t=>tougeNight.session.time>t+2,w0,{timeout:30000}); s=await S(); t('W accelerates',s.v>5,s.v.toFixed(1)); 
await p.keyboard.press('Escape'); s=await S(); t('Esc pauses',s.scr==='paused'&&!s.keys.up); const v0=s.v; await p.waitForTimeout(300); t('sim frozen in pause',(await S()).v===v0);
await p.screenshot({path:require('./lib.cjs').OUT+'/f-pause.png'});
await p.keyboard.up('KeyW'); await p.keyboard.press('KeyP'); t('P resumes',(await S()).scr==='race');
await p.evaluate(()=>dispatchEvent(new Event('blur'))); t('blur pauses',(await S()).scr==='paused'); await p.click('#resume'); t('resume click',(await S()).scr==='race');
// reset
await p.evaluate(()=>{const g=tougeNight,c=g.session.player.car; c.yaw+=2.6; c.vx=0;c.vz=0;}); await p.keyboard.press('KeyR'); await p.waitForTimeout(1800);
r=await p.evaluate(()=>{const g=tougeNight,c=g.session.player.car; const q=g.session.track.toWorld(c.proj.s,0,{}); let a=c.yaw-q.heading; return [Math.abs(Math.atan2(Math.sin(a),Math.cos(a))),c.proj.d]}); t('R resets on centerline',r[0]<.1&&Math.abs(r[1])<.6,JSON.stringify(r));
}
if(part==='ghost'){ await p.keyboard.press('Enter');
r=await drive('s.player.lap>=3'); await p.waitForTimeout(900); s=await p.evaluate(()=>({ghost:!!tougeNight.session.ghost,vis:tougeNight.world.ghostModel?.root.visible,rec:Object.keys(localStorage)})); t('ghost recorded and shown',s.ghost&&s.vis!==undefined,JSON.stringify([r,s])); await p.screenshot({path:require('./lib.cjs').OUT+'/f-ghost.png'});
await p.keyboard.press('Escape'); await p.click('#quit'); t('quit to menu',(await S()).scr==='menu');
t('menu shows best',/\d:\d\d\.\d{3}/.test(await p.textContent('#best')),await p.textContent('#best'));
await p.click('#ghost-open'); const code=await p.inputValue('#ghost-export'); t('export code',code.startsWith('TNG1.'),code.length); await p.screenshot({path:require('./lib.cjs').OUT+'/f-ghosts.png'});
await p.fill('#ghost-import','garbage'); await p.click('#ghost-load'); t('bad code rejected',(await p.textContent('#ghost-status')).length>5,await p.textContent('#ghost-status'));
await p.fill('#ghost-import',code); await p.click('#ghost-load'); t('good code loads',/Ghost loaded/.test(await p.textContent('#ghost-status')),await p.textContent('#ghost-status'));
await p.focus('#ghost-import'); await p.keyboard.press('Escape'); t('Esc closes ghost dialog',await p.isHidden('#ghosts'));
}
if(part==='race'){
await p.click('label:has(#mode-race)'); await p.click('label:has(#opponents-5)'); await p.screenshot({path:require('./lib.cjs').OUT+'/f-menu.png'}); await p.click('#start'); s=await p.evaluate(()=>tougeNight.session.entries.length); t('6 cars on grid',s===6,s);
r=await drive('s.phase==="finished"'); await p.keyboard.down('Enter'); await p.waitForTimeout(700); for(let i=0;i<4;i++){await p.keyboard.down('Enter');} s=await S(); t('results screen stays while nitro is held',s.scr==='results',JSON.stringify([r,s.scr])); await p.keyboard.up('Enter'); await p.waitForTimeout(900); await p.screenshot({path:require('./lib.cjs').OUT+'/f-results.png'}); t('focus arrives later',(await S()).focus==='again');
await p.click('#again'); t('race again',(await S()).scr==='race'); await p.keyboard.press('Escape'); await p.click('#quit');
}
if(part==='rest'){
p.setDefaultTimeout(150000); // High takes seconds per picture without a graphics card
// checkpoint: idle -> eliminated
await p.click('label:has(#mode-checkpoint)'); await p.click('#start'); await p.evaluate(()=>{const s=tougeNight.session; let n=0; while(s.phase!=='finished'&&n++<120*60) s.step(1/120,{});}); await p.waitForTimeout(700); t('checkpoint timeout',/Out of time/.test(await p.textContent('#result-title')),await p.textContent('#result-title')); await p.click('#result-quit');
for(const id of ['nordwald','ardenne']){ await p.click(`label:has(#track-${id})`); await p.waitForTimeout(500); t('track '+id,await p.evaluate(i=>tougeNight.world.track.def.id===i,id)); }
for(const [k,v] of [['time','day'],['weather','rain'],['quality','high'],['quality','medium'],['quality','low'],['time','sunset']]){ await p.click(`label:has(#${k}-${v})`); await p.waitForTimeout(500); }
await p.click('#car-next'); await p.reload(); await p.waitForFunction(()=>window.tougeNight?.loop,null,{timeout:60000}); s=await p.evaluate(()=>tougeNight.settings); t('settings persist',s.track==='ardenne'&&s.time==='sunset'&&s.weather==='rain'&&s.car==='meridian'&&s.mode==='checkpoint');
}
if(part==='review'){
t('keys list has Esc',/Esc or P/.test(await p.textContent('#hud-keys')));
await p.keyboard.press('Enter'); await p.waitForTimeout(400); t('tip in countdown',/lights/.test(await p.textContent('#hud-tip')),await p.textContent('#hud-tip'));
await p.evaluate(()=>{const g=tougeNight; while(g.session.phase==='countdown') g.session.step(1/120,{});}); await p.waitForFunction(()=>/Hold W/.test(document.getElementById('hud-tip').textContent),null,{timeout:15000}).catch(()=>{}); t('tip: gas',/Hold W/.test(await p.textContent('#hud-tip')),await p.textContent('#hud-tip')); await p.screenshot({path:require('./lib.cjs').OUT+'/v-tip.png'});
await p.keyboard.press('KeyC'); await p.waitForTimeout(100); t('camera message',/Hood camera/.test(await p.textContent('#hud-message'))); await p.keyboard.press('KeyC'); await p.keyboard.press('KeyC');
await p.keyboard.press('Escape'); t('no finish button before a lap',await p.isHidden('#finish'));
await p.keyboard.press('KeyF'); await p.waitForFunction(()=>!!document.fullscreenElement,null,{timeout:8000}).catch(()=>{}); t('F enters full screen',await p.evaluate(()=>!!document.fullscreenElement)); await p.keyboard.press('KeyP'); t('racing in full screen',(await S()).scr==='race'); await p.evaluate(()=>document.exitFullscreen()); await p.waitForTimeout(400); t('leaving full screen pauses',(await S()).scr==='paused'); await p.click('#resume');
r=await drive('s.lapLog.length>=1&&s.player.lap===2'); await p.waitForTimeout(400); await p.evaluate(()=>{const g=tougeNight; for(let i=0;i<30;i++) g.session.step(1/120,{});}); await p.waitForTimeout(500); t('tips retire after a lap',await p.evaluate(()=>tougeNight.settings.tips===false&&document.getElementById('hud-tip').hidden&&!document.getElementById('opt-tips').checked));
await p.waitForFunction(()=>/Ghost saved/.test(document.getElementById('hud-message').textContent),null,{timeout:120000}).catch(()=>{}); t('ghost explained',/Ghost saved/.test(await p.textContent('#hud-message')),await p.textContent('#hud-message')); t('ghost owner in HUD',/ghost/.test(await p.textContent('#hud-delta')),await p.textContent('#hud-delta'));
await p.keyboard.press('Escape'); await p.screenshot({path:require('./lib.cjs').OUT+'/v-pause.png'}); await p.click('#finish'); await p.waitForTimeout(700); t('trial results',(await S()).scr==='results'&&/Time trial results/.test(await p.textContent('#result-title')),await p.textContent('#result-note')); t('one lap row',await p.locator('#result-table tbody tr').count()===1);
const ch=await p.textContent('#challenge-text'); t('challenge text',/^Kurokami Pass, wet, Kaze R: 1:\d\d\.\d{3}(, \w+ medal)?\. Can you beat it\?$/.test(ch),ch); await p.context().grantPermissions(['clipboard-read','clipboard-write']).catch(()=>{}); await p.click('#send-lap'); await p.waitForTimeout(400); t('send button answers',/Link copied|blocked/.test(await p.textContent('#send-status')),await p.textContent('#send-status')); t('blocked copying shows the link',!/blocked/.test(await p.textContent('#send-status'))||/#lap=z/.test(await p.evaluate(()=>String(getSelection())))); await p.screenshot({path:require('./lib.cjs').OUT+'/v-results.png'});
await p.click('#result-quit'); t('menu: your ghost',/Your ghost1:/.test(await p.textContent('#best')),await p.textContent('#best'));
await p.click('#ghost-open'); const c2=await p.inputValue('#ghost-export'); await p.fill('#ghost-import',c2); await p.click('#ghost-load'); await p.click('#ghost-close'); t('menu: imported ghost',/Imported ghost1:/.test(await p.textContent('#best')));
await p.click('label:has(#camera-hood)'); t('garage camera',(await S()).cam==='hood'); await p.click('label:has(#camera-chase)');
await p.click('label:has(#opt-assist)'); await p.click('label:has(#opt-fps)'); await p.click('#start'); t('assist reaches the race',await p.evaluate(()=>tougeNight.session.assist===true)); await p.waitForTimeout(1500); t('fps readout',/\d+ fps, \d+%, code \d+\.\d ms/.test(await p.textContent('#hud-fps'))&&await p.isVisible('#hud-fps'),await p.textContent('#hud-fps'));
}
t('no console errors',!errs.length,errs.join('|').slice(0,400)); console.log(ok,'ok',bad,'fail'); await b.close(); })().catch(e=>{console.error(e);process.exit(1);});
