// Pictures from chosen places. Usage: node view.cjs <name> <track> 'time:weather:where[:height:turn:metres back:pitch]',... [quality]
// `where` is a zone type (bridge, harbour, drivein ...) or metres along the road. Turn is in degrees. Rain is shown during a lightning strike; CALM=1 shows it between two.
(async()=>{ const [,,out,track,list,q]=process.argv; const {b,p}=await require('./lib.cjs').open({width:1280,height:720}); p.on('console',m=>/error|warn/i.test(m.type())&&!/KHR|GPU stall|swiftshader/i.test(m.text())&&console.log(m.text().slice(0,600)));
await p.addInitScript(([t,q])=>localStorage.setItem('touge-night:settings',JSON.stringify({quality:q||'medium',tips:false,line:false,track:t,mode:'trial'})),[track,q]);
await p.goto('http://game.test/'); await p.waitForFunction(()=>window.tougeNight?.loop,null,{timeout:80000}); await p.addStyleTag({content:'#menu,#hud{visibility:hidden!important}'});
await p.evaluate(()=>{const g=tougeNight; g.startRace(); g.loop.paused=true;});
let i=0; for(const item of list.split(',')){ const [time,weather,what,h=1.6,turn=0,back=0,pitch=0]=item.split(':');
 await p.evaluate(([time,weather,what,h,turn,back,pitch,calm])=>{ const g=tougeNight,w=g.world,t=g.session.track; g.settings.time=time; g.settings.weather=weather; g.onSetting('time'); 
  const z=t.zones.find(z=>z.type===what); const s=z? z.s0+t.deltaS(z.s0,z.s1)/2+back : +what; const c=t.toWorld(s,0,{}); const sd=z?(z.side==='left'?1:-1):1; const pl=g.session.player.car; pl.placeAt?.(s);
  w.rig.update=()=>{ const cam=w.rig.camera; cam.position.set(c.x,c.y+h,c.z); const a=c.heading+(z&&back===0?sd*Math.PI/2:0)+turn*Math.PI/180; cam.lookAt(c.x+Math.sin(a)*10,c.y+h+pitch,c.z+Math.cos(a)*10); cam.updateMatrixWorld(); }; if(weather==='rain'&&what!=='shed'&&!calm){ const st=w.environment.storm; st.update=()=>{ st.flash=.75; st.bolt=1; st.azimuth=c.heading+(turn-14)*Math.PI/180; st.seed=st.fix??=(c.x*7%60+60)%60; }; } w.renderScale=1; g.applySize(); },[time,weather,what,+h,+turn,+back,+pitch,!!process.env.CALM]);
 await p.waitForTimeout(2500); await p.evaluate(()=>{tougeNight.world.renderScale=1; tougeNight.applySize();}); await p.waitForTimeout(1200); await p.screenshot({path:`${require('./lib.cjs').OUT}/${out}-${i++}.png`}); }
await b.close(); })().catch(e=>{console.error(String(e).slice(0,600));process.exit(1)})
