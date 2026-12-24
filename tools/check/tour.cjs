// A whole lap in 12 pictures with the panels on; car, time of day and weather change on the way. Usage: node tour.cjs <circuit id> (2 to 4 minutes)
(async()=>{const T=process.argv[2];const lib=require('./lib.cjs');const {b,p}=await lib.open({width:960,height:540});
await p.addInitScript(T=>localStorage.setItem('touge-night:settings',JSON.stringify({quality:'high',track:T,weather:'dry',time:'day',mode:'race',opponents:7,car:'kaze',tips:false})),T);
await p.goto('http://game.test/');await p.waitForFunction(()=>window.tougeNight?.loop,null,{timeout:80000});
const C=[['day','dry'],['sunset','rain'],['night','wet'],['sunrise','dry'],['day','rain'],['night','rain'],['sunset','dry'],['sunrise','rain'],['night','dry'],['day','wet'],['sunset','wet'],['sunrise','wet']];
const cars=['kaze','falke','outlaw','raiden'];
for(let part=0;part<4;part++){await p.evaluate(([car,part])=>{const g=tougeNight;g.settings.car=car;g.onSetting('car');g.loop.paused=true;g.startRace();const s=g.session;s.keyboard.update=(dt)=>s.autopilot.update(dt,s.cars);s.autopilot.skill=.93;},[cars[part],part]);
 for(let k=0;k<3;k++){const i=part*3+k;await p.evaluate(([time,weather,i])=>{const g=tougeNight,s=g.session,w=g.world;const want=s.track.length*(i+.5)/12;let n=0;while(s.player.car.progress<want&&n++<40000)s.step(1/120,{});for(const e of s.drainEvents())if(e.type!=='impact')g.hud.handle(e);g.settings.time=time;g.settings.weather=weather;g.onSetting('time');w.environment.storm.flash=0;w.rig.fresh=true;w.renderScale=1;g.adapt=0;g.applySize();},[...C[i],i]);
  await p.waitForTimeout(1500);await p.screenshot({path:`${lib.OUT}/t-${T}-${i}.png`,timeout:60000});}
 await p.evaluate(()=>tougeNight.showMenu());}
await b.close();})().catch(e=>{console.error(String(e).slice(0,500));process.exit(1)})
