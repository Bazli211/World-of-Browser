import { W, H, MAX, data, maxHP, needed, validName, open } from './engine.ts'
import type { World } from './engine.ts'

export const slots=['wob.vale.v1.a','wob.vale.v1.b']
const uint=(n:number,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
function check(ok:unknown){if(!ok)throw Error('Invalid or incompatible world. No save was changed.')}
export function decode(raw:string):World {
  check(typeof raw==='string' && raw.length<=256000)
  const w:World=JSON.parse(raw)
  const xy=(p:{x:number,y:number})=>uint(p.x,W-1)&&uint(p.y,H-1)
  check(w.v===1 && w.pack===data.id+'@'+data.version && uint(w.tick,1e12)&&uint(w.seed,4294967295)&&uint(w.rng,4294967295))
  check(Array.isArray(w.terrain)&&w.terrain.length===H&&w.terrain.every(r=>typeof r==='string'&&r.length===W&&/^[#O~.,:=]+$/.test(r)))
  // The Vale has no exits in v1. Use the same walkability rule as pathfinding.
  for(let x=0;x<W;x++)check(!open(w,{x,y:0})&&!open(w,{x,y:H-1}))
  for(let y=1;y<H-1;y++)check(!open(w,{x:0,y})&&!open(w,{x:W-1,y}))
  check(Array.isArray(w.heroes)&&w.heroes.length>=3&&w.heroes.length<=MAX+2)
  check(w.heroes.filter(h=>h.mode==='active').length===1)
  check(new Set(w.heroes.map(h=>h.name.toLowerCase())).size===w.heroes.length)
  const owner=(id:number)=>uint(id,w.heroes.length)&&id>0&&w.heroes[id-1].mode!=='dormant'
  w.heroes.forEach((h,i)=>{
    check(xy(h)&&open(w,h)&&h.id===i+1&&validName(h.name)&&uint(h.faction,1)&&uint(h.race,1)&&uint(h.affinity,3))
    check(['active','auto','dormant'].includes(h.mode)&&h.owned===(i!==1&&i!==2)&&(h.owned||h.mode==='auto'))
    check([h.points,h.power,h.guard,h.level,h.hp,h.kills,h.falls,h.trial,h.xp,h.move,h.cooldown,h.burst,h.wins].every(n=>uint(n)))
    check(h.hp>0&&h.hp<=maxHP(h)&&h.level>=1&&h.level<=1e7&&h.points+h.guard+h.power===h.level-1&&h.xp<needed(h)&&[1,-1].includes(h.face)&&h.power<=4)
  })
  check(Array.isArray(w.crowns)&&w.crowns.length===2&&w.crowns.every((n,i)=>n===0||owner(n)&&w.heroes[n-1].faction===i&&w.heroes[n-1].level>=3))
  check(Array.isArray(w.beasts)&&w.beasts.length===16)
  w.beasts.forEach((b,i)=>{
    check(xy(b)&&open(w,b)&&b.id===i&&uint(b.kind,data.beasts.length-1)&&uint(b.hp,data.beasts[b.kind].hp))
    check([b.move,b.strike,b.spawn,b.rooted,b.chilled,b.burned].every(n=>uint(n)) && (!!b.spawn===(b.hp===0)))
    check(b.source===0||owner(b.source))
  })
  check(Array.isArray(w.bolts)&&w.bolts.length<64&&w.bolts.every(b=>owner(b.owner)&&uint(b.target,w.beasts.length-1)&&Array.isArray(b.path)&&b.path.length>0&&b.path.length<=6&&b.path.every(xy)))
  check(Array.isArray(w.patches)&&w.patches.length<=W*H&&w.patches.every(p=>xy(p)&&uint(p.end)&&owner(p.owner)))
  check(Array.isArray(w.news)&&w.news.length<=80&&w.news.every(n=>uint(n.time,w.tick)&&typeof n.msg==='string'&&n.msg.length<=200))
  return w
}
// Two complete snapshots. Write the older slot, never the only good copy.
type Store = Pick<Storage,'getItem'|'setItem'>
export function load(store:Store) {
  const values=slots.map((key,i)=>{
    try {
      const raw=store.getItem(key)
      if(!raw)return
      const {rev,world}=JSON.parse(raw)
      if(uint(rev))return {rev,w:decode(world),i}
    }catch{ /* try the other slot */ }
  })
  return values.sort((a,b)=>(b?.rev||0)-(a?.rev||0))[0]
}
export function save(store:Store,w:World){
  const world=JSON.stringify(w)
  decode(world)
  const last=load(store)
  const raw=JSON.stringify({rev:(last?.rev||0)+1,world})
  const slot=slots[last?.i===0?1:0]
  store.setItem(slot,raw)
  if(store.getItem(slot)!==raw)throw Error('Write interrupted')
}
