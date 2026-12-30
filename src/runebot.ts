import {dist} from './regions.ts'
import {options,choice,canStudy,rune} from './runes.ts'
import {warning,same} from './aim.ts'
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
    const control=n.group==='ground',pressure=p.hp<55||hits.length>1
    const score=Math.min(n.base,health)-n.cost/5+(control&&(pressure||h.persona==='Warden')?16:0)+
      (n.op==='detonate'?9:0)+(n.op==='bend'&&h.persona==='Explorer'?4:0)
    if(score>best){intent={...basic,...a,aim:target.aim};best=score}
  }
  return intent??basic
}

// Five legal choices against a single snapshot. Keep the old approach on ties,
// then prefer holding, stepping toward the opponent in X, away, north or south.
export function footwork(t,d,h,p,b,old,threat=[]){
  if(h.soul.pending||p.move>d.age)return {}
  const side=Math.sign(b.x-p.x);let dx=old.dx??(old.goal?side:0)
  let dy=old.dy??(old.goal&&!dx?Math.sign(b.y-p.y):0)
  if(p.x+dx<0||p.x+dx>14||p.y+dy<0||p.y+dy>8)dx=dy=0
  const s=h.soul,ready=s.form<=t&&s.shared<=t&&s.channel>=20
  const trained=h.build.slots.some(id=>id&&(id.endsWith(':focus')||id.endsWith(':brand')))
  let best=-Infinity,move={}
  for(const [x,y] of [[0,0],[side||1,0],[-side||-1,0],[0,-1],[0,1]]){
    const q={x:p.x+x,y:p.y+y},r=dist(q,b)
    if(q.x<0||q.y<0||q.x>14||q.y>8||!r)continue
    const line=q.x===b.x||q.y===b.y
    let value=-2*Math.abs(r-(h.race?1:3))
    if(!q.x||q.x===14||!q.y||q.y===8)value-=2
    if(line&&r<5)value+=2
    if(ready){
      if(line&&r<=(trained?4:3)||!h.race&&r===2&&Math.abs(q.x-b.x)!==Math.abs(q.y-b.y))value+=2
      if(h.race&&s.channel>=25&&h.build.slots.includes('wob.runes:reignite')&&d.residue.some(m=>
        m.owner===h.id&&m.kind==='ash'&&m.end>d.age+2&&dist(m,q)>0&&dist(m,q)<=4&&
        (q.x===m.x||q.y===m.y)&&Math.abs(m.x-b.x)+Math.abs(m.y-b.y)<=1))value+=4
    }
    // A voluntary step spends the next move too. A setup is quiet until
    // it actually pulses. Never infer a shot's future line or a Turn guide.
    if(threat.some(v=>same(v,q)))value-=7
    if(d.residue.some(m=>same(m,q)&&(m.kind==='frost'||m.owner!==h.id&&m.pulse>=d.age&&m.pulse<=d.age+1)))value-=3
    const preferred=x===dx&&y===dy
    if(preferred)value+=6
    if(value>best||preferred&&value===best){best=value;move={dx:x,dy:y}}
  }
  return move
}

// Same projection as the host. No opponent resources enter the planner.
export function trialWarning(d,other){
  const c=other.soul.pending
  return c?warning(d,other,c.origin,rune(other,c.id),c):[]
}
