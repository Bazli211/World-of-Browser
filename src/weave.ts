// One resolver for an advancing region or trial. All writes are in the tick draft.
import {dist} from './regions.ts'
import {soul,choice,rune,debit,gain} from './runes.ts'
import {clock,free,same,context,order,contacts,ash,cross,shape as path,aimFor as targetPlan} from './aim.ts'
export const shape=path
export const aimFor=targetPlan
export function forget(w,h){
  h.soul.pending=null
  for(const z of [...w.regions,...w.duels])if(z.residue)z.residue=z.residue.filter(m=>m.owner!==h.id)
}
export function strength(h,n,arena){
  return arena?Math.floor(n.base*4/5)+Math.min(4,h.power)*2+h.reinforcement+(h.path==='fury'?4:0):
    n.base+Math.min(12,h.power*3)+h.reinforcement*2+(h.path==='fury'?5:0)
}
export function racial(h,d,arena){
  return arena?(h.race?(d<=2?2:0):(d>=3?7:0)):(h.race?d<=2:d>=4)?3:0
}
function castStart(w,z,h,p,a){
  const n=choice(h,a,w.tick)
  if(!n)return
  const path=aimFor(z,h,p,n,a.aim)
  if(!path)return
  const balance=h.soul.channel,seq=debit(h,n,w.tick)
  h.soul.pending={owner:h.id,seq,balance,zone:context(z),id:n.id,origin:{x:p.x,y:p.y},aim:path.aim,cells:path.cells,
    guided:false,accepted:w.tick,due:clock(z)+2,base:strength(h,n,!!z.fighters),rank:h.reinforcement,
    power:h.power,path:h.path,refund:!!h.build.slots[3]}
}
function award(h,e){
  h.mastery++
  if(e.refund)gain(h)
}
function place(z,c,p,index,ice,pulse,hit){
  const all=z.residue,old=all.find(m=>same(m,p))
  if(old&&old.owner!==c.owner)return
  if(old)all.splice(all.indexOf(old),1)
  if(all.filter(m=>m.owner===c.owner).length>=3)all.splice(all.findIndex(m=>m.owner===c.owner),1)
  if(all.length>=32)return
  all.push({x:p.x,y:p.y,kind:ice?'frost':'ash',owner:c.owner,seq:c.seq,id:c.owner+'.'+c.seq+'.'+index,
    end:clock(z)+(ice?12:40),pulse:pulse?clock(z)+4:0,credit:pulse&&!hit,refund:pulse&&!hit&&c.refund,touched:[]})
}
export function frost(z,b){
  const now=clock(z)
  const m=z.residue.find(x=>x.kind==='frost'&&x.end>now&&same(b,x))
  if(!m)return
  const group=z.residue.filter(x=>x.owner===m.owner&&x.seq===m.seq)
  if(m.touched.length>=2||m.touched.includes(b.id))return
  for(const x of group)x.touched.push(b.id)
  b.move=Math.max(b.move,now+2)
}
function release(z,h,c,deal,fx){
  const n=rune(h,c.id),area=['fan','ash','ice','detonate'].includes(n.op)
  let cells=shape(z,c.origin,n,c.aim)
  if(n.op==='detonate'){
    const m=ash(z,h,c.aim,cells)
    if(!m)return
    cells=cross(z,m)
    z.residue.splice(z.residue.indexOf(m),1)
  }
  if(!cells.length)return
  const hits=contacts(z,h,cells).slice(0,area?2:1)
  if(!area&&hits.length)cells=cells.slice(0,hits[0].i+1)
  for(const p of cells)fx.push({...p,kind:'cast',label:'',tint:soul(h).color})
  if(n.op==='ember')place(z,c,cells.at(-1),0,false,true,!!hits.length)
  if(n.op==='ice'||n.op==='ash')cells.forEach((p,i)=>place(z,c,p,i,n.op==='ice',false,false))
  if(!hits.length)return
  const pool=c.base+racial(h,dist(c.origin,hits[0].b),!!z.fighters)
  for(const [i,{b}] of hits.entries()){
    if(n.op==='ice')frost(z,b)
    deal(h,b,Math.floor(pool/hits.length)+Number(i<pool%hits.length))
  }
  award(h,c)
}
export function expire(z){
  z.residue=z.residue.filter(m=>m.end>clock(z))
}
export function weave(w,z,turns,deal,fx,settle?){
  const now=clock(z),due=[],busy=new Set()
  for(const m of z.residue)if(m.pulse&&m.pulse<=now)due.push(m)
  for(const [h,p,a] of turns){
    const c=h.soul.pending
    if(!c)continue
    busy.add(h)
    if(!same(p,c.origin)||c.zone!==context(z)){h.soul.pending=null;continue}
    if(c.due<=now){due.push(c);h.soul.pending=null}
    else if(!c.guided&&c.aim.pivot&&a.guide===c.seq){
      const guided=aimFor(z,h,p,rune(h,c.id),{...c.aim,turn:-c.aim.turn})
      if(guided){c.aim=guided.aim;c.cells=guided.cells;c.guided=true}
    }
  }
  for(const c of due.sort(order)){
    const h=w.heroes[c.owner-1]
    if(c.pulse){
      if(!z.residue.includes(c))continue
      const target=free(z,c)&&contacts(z,h,[c])[0]
      if(target){
        deal(h,target.b,4)
        if(c.credit){
          // Record only a paid pulse that overlaps a different wind-up.
          // Resolution already detached any cast due on this same step.
          if(c.refund&&h.soul.pending)h.soul.pending.latePulse=c.id
          award(h,c)
        }
      }
      c.pulse=0;c.credit=false;c.refund=false
    }else release(z,h,c,deal,fx)
  }
  settle?.()
  for(const [h,p,a] of turns){
    if(busy.has(h)||p.hp<=0||a.guide!==undefined)continue
    if(a.slot!==undefined||a.burst)castStart(w,z,h,p,a)
    else if(a.attack||a.prey!==undefined)deal(h,null,0,a)
  }
}

export const arenaOrigin=(h,d)=>racial(h,d,true)
export function duelRunes(w,d,actions,defense){
  const turns=d.fighters.map((p,i)=>[w.heroes[p.id-1],p,actions[i]])
  const totals=[0,0]
  for(const p of d.fighters)frost(d,p)
  weave(w,d,turns,(h,b,n)=>{
    if(b){totals[d.fighters.indexOf(b)]+=defense(w,w.heroes[b.id-1],n);return}
    const side=d.fighters.findIndex(f=>f.id===h.id),a=d.fighters[side],enemy=d.fighters[1-side],len=dist(a,enemy)
    if(a.cast>d.age||len>10)return
    const path=[]
    for(let i=1;i<=len;i++)path.push({x:Math.round(a.x+(enemy.x-a.x)*i/len),y:Math.round(a.y+(enemy.y-a.y)*i/len)})
    d.shots.push({side,path});a.cast=d.age+8
  },[],()=>{for(const [i,p] of d.fighters.entries())p.hp-=totals[i]})
}
