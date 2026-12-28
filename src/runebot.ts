import {dist} from './regions.ts'
import {options,choice,canStudy} from './runes.ts'
import {aimFor} from './weave.ts'

// Only permitted nodes enter the planner. Earlier ancestors precede upgrades.
export function practice(w,h,command,remember){
  const order=h.persona==='Warden'?[3,4,1,2]:h.persona==='Hunter'?[1,3,2,4]:[1,2,3,4]
  const list=options(h)
  for(const k of order){
    const n=list[k]
    if(!canStudy(h,n)||!command(w,h,'learn:'+n.id))continue
    remember(h,'Learned '+n.name+' for '+['','a clear shot','a change of angle','area control','channel recovery'][k]+'.')
    break
  }
  for(const [id,rank] of Object.entries(h.build.ranks)){
    if(!rank||h.build.slots.includes(id))continue
    const n=list.find(n=>n.id===id)
    const i=n.kind==='passive'?3:h.build.slots.slice(0,3).indexOf('')
    if(i>=0&&!h.build.slots[i])command(w,h,'slot:'+i+':'+id)
  }
}
export function consider(w,z,h,p,move){
  const basic={...move,slot:undefined,burst:false}
  if(h.soul.pending||h.soul.shared>w.tick||h.soul.channel<20)return basic
  const nearby=(z.fighters??z.beasts).filter(b=>!b.spawn&&(!z.fighters||b.id!==h.id)&&dist(b,p)<=5)
  if(!nearby.length)return basic
  let intent,best=0
  for(let i=-1;i<3;i++){
    const a=i<0?{burst:true}:{slot:i,expected:h.build.slots[i]}
    const n=choice(h,a,w.tick)
    if(!n)continue
    const target=aimFor(z,h,p,n)
    if(!target)continue
    const hits=nearby.filter(b=>target.cells.some(cell=>!dist(b,cell)))
    if(!hits.length)continue
    const health=hits.reduce((sum,b)=>sum+b.hp,0)
    if(health<=8&&h.cooldown<=w.tick&&!z.fighters)continue
    const control=n.group==='ground',pressure=h.hp<55||hits.length>1
    const score=Math.min(n.base,health)-n.cost/5+(control&&(pressure||h.persona==='Warden')?16:0)+
      (n.op==='detonate'?9:0)+(n.op==='bend'&&h.persona==='Explorer'?4:0)
    if(score>best){intent={...basic,...a,aim:target.aim};best=score}
  }
  return intent??basic
}
