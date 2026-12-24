// Every car, driven by the autopilot, in a one-lap race against nine rivals. No browser. Contacts of the player's car less than a second apart count as one. Usage: node sim.mjs <circuit id>
import {RaceSession} from '../../src/race/session.js';import {Track} from '../../src/track/track.js';import {TRACKS} from '../../src/track/trackData.js';import {CARS} from '../../src/physics/carSpecs.js';
const t=new Track(TRACKS.find(x=>x.id===process.argv[2]));const W=['dry','wet','rain'];
CARS.forEach((c,k)=>{const weather=W[k%3];const s=new RaceSession({track:t,mode:'race',carId:c.id,opponents:9,laps:1,weather,difficulty:'street',seed:5+k});
 s.keyboard.update=(dt)=>s.autopilot.update(dt,s.cars);s.autopilot.skill=.93;let hits=0,last=-9,slow={},maxSlow=0,n=0;const lim=120*330;
 while(s.phase!=='finished'&&n++<lim){s.step(1/120,{});for(const e of s.drainEvents())if(e.type==='impact'){if(s.time-last>1)hits++;last=s.time;}
  if(s.phase==='racing'&&s.time>8)for(const e of s.entries){if(!e.finished&&e.car.speed<4){slow[e.name]=(slow[e.name]||0)+1/120;}}}
 const st=Object.entries(slow).filter(([,v])=>v>4).map(([a,v])=>{const e=s.entries.find(q=>q.name===a);return `${a}/${e.spec.id} ${v.toFixed(0)}s`});
 const p=s.player;console.log(t.id.padEnd(9),c.id.padEnd(9),weather.padEnd(5),s.phase,'time',Number.isFinite(p.finishTime)?p.finishTime.toFixed(1):'-','place',p.place,'contacts',hits,'resets',s.resets,'unfinished',s.entries.filter(e=>!e.finished).length,st.length?'STUCK '+st.join(', '):'');});
