// Offline control policy. Project one opportunity, without hypothetical refunds.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
export function project(s,n,t,dt){
 let value=s.channel-(n?.cost??0),next=n?t+10:s.regen
 while(next&&next<=t+dt&&value<100){value=Math.min(100,value+2);next+=5}
 return value
}
export function preserve(w,z,h,p,n,mode,all,hit){
 if(!z.fighters||!n)return false
 const s=h.soul
 if(mode==='floor')return s.channel-n.cost<20
 const opp=z.fighters.find(f=>f.id!==p.id)
 if(opp.hp<=n.base*0.8||s.channel>=n.cost+25||z.age+8>=240)return false
 for(const alt of all(h)){
  if(!alt.cost||alt.group===n.group||alt.parent&&!h.build.slots.includes(alt.id))continue
  if(s[alt.group]>w.tick+8||project(s,null,w.tick,8)<alt.cost||project(s,n,w.tick,8)>=alt.cost)continue
  const path=hit(z,h,p,alt)
  if(!path?.cells.some(c=>c.x===opp.x&&c.y===opp.y))continue
  if(alt.op==='detonate'&&!z.residue.some(m=>m.id===path.aim.mark&&m.end>z.age+10))continue
  if(alt.base>n.base||alt.cost<n.cost)return true
 }
 return false
}
if(process.env.SPEND){
 globalThis.__reserve=preserve
 registerHooks({load(url,ctx,next){
  const m=next(url,ctx)
  if(!url.endsWith('/src/runebot.ts'))return m
  const s=String(m.source),marker='return intent??basic'
  assert.equal(s.split(marker).length,2)
  return {...m,source:s.replace(marker,"if(intent&&globalThis.__reserve(w,z,h,p,choice(h,intent,w.tick),process.env.SPEND,options,aimFor))return basic;"+marker)}
 }})
}
