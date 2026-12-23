// Plays a release that is still spreading, with files missing or replaced. Usage: node release.cjs normal|late|old|lost (needs npm run build; `old` needs a copy of an earlier dist in OLD_DIST)
const fs=require('fs'),path=require('path'); const NEW=path.join(__dirname,'../../dist'), OLD=(process.env.OLD_DIST||NEW); const which=process.argv[2];
(async()=>{ const {b,p,ctx}=await require('./lib.cjs').open({width:640,height:360}); const T={'.webp':'image/webp','.json':'application/json','.html':'text/html'}; const seen={}; let pages=0, retries=0;
 await ctx.route('http://game.test/**',r=>{ const u=new URL(r.request().url()); const n=u.pathname; seen[n]=(seen[n]||0)+1; if(u.search.includes('retry')) retries++;
  let root=NEW, file=n==='/'?'/index.html':n;
  if(n==='/') { pages++; if(which==='old'&&pages===1) root=OLD; }
  let gone=false;
  if(which==='late'&&/houses|asphalt|car-hyper|range/.test(n)&&seen[n]<3) gone=true;      // not there yet on this server
  if(which==='old'&&pages===1&&/houses|asphalt/.test(n)) gone=true;                        // replaced by the new release
  if(which==='lost'&&/houses\.|asphalt/.test(n)) gone=true;                                // never comes back
  const f=path.join(root,file); if(gone||!fs.existsSync(f)) return r.fulfill({status:404,body:''}); r.fulfill({body:fs.readFileSync(f),contentType:T[path.extname(f)]||'text/plain'}); });
 await p.addInitScript(()=>{ if(!localStorage.getItem('touge-night:settings')) localStorage.setItem('touge-night:settings',JSON.stringify({quality:'low',track:'shiomi'})); });
 const t=Date.now(); await p.goto('http://game.test/'); await p.waitForFunction(()=>window.tougeNight?.loop,null,{timeout:80000}); const s=((Date.now()-t)/1000).toFixed(0);
 await p.click('#start'); await p.waitForTimeout(1500); console.log(which,'started after',s,'s; pages loaded',pages,'; repeated downloads',retries,'; screen',await p.evaluate(()=>tougeNight.screen),'; shader programs',await p.evaluate(()=>tougeNight.world.renderer.info.programs.length)); await b.close(); })().catch(e=>{console.error(which,String(e).slice(0,300));process.exit(1)})
