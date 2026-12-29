// Validate the entire strict extension before checking the common v4 projection.
// No assignments to the candidate and no repair of rejected records.
import {only,ensure,bounded,dist,inside} from '../regions.ts'
import {policy,rune,soul,trained} from '../runes.ts'
import {strength,shape} from '../weave.ts'
import {freshBuild} from '../skills.ts'

export const catalogue='c1abc92b022c4ccc4b8e5868db591a670f2b0bdac1990807d38e5910898e93b9'
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const duel=(w,h)=>w.duels.find(d=>d.fighters.some(f=>f.id===h.id))
function zone(w,h){
  return duel(w,h)??w.regions.find(r=>r.id===h.regionId)
}
function point(z,p){
  only(p,'x y')
  ensure(inside(z.fighters?{width:15,height:9}:z,p))
}
function residue(w,z){
  const {residue:cells,...ordinary}=z
  const age=z.fighters?z.age:z.clock
  ensure(Array.isArray(cells)&&cells.length<=32)
  const seen=new Set()
  for(const m of cells){
    only(m,'x y kind owner seq id end pulse credit refund touched')
    const h=w.heroes[m.owner-1],ice=m.kind==='frost',xy=m.x+','+m.y
    point(z,{x:m.x,y:m.y})
    ensure(h&&h.id===m.owner&&zone(w,h)===z&&h.mode!=='dormant'&&!seen.has(xy)&&!seen.has(m.id))
    seen.add(xy);seen.add(m.id)
    ensure(cells.filter(t=>t.owner===m.owner).length<=3&&bounded(m.seq,1,h.soul.seq))
    ensure([0,1,2].some(i=>m.id===m.owner+'.'+m.seq+'.'+i))
    ensure((ice?h.race===0:m.kind==='ash'&&h.race===1)&&bounded(m.end,age+1,age+(ice?12:40)))
    ensure(typeof m.credit==='boolean'&&typeof m.refund==='boolean'&&(!m.refund||m.credit))
    ensure(m.pulse?!ice&&bounded(m.pulse,age+1,age+4)&&m.end===m.pulse+36:!m.credit&&!m.refund&&m.pulse===0)
    const peers=cells.filter(t=>t.owner===m.owner&&t.seq===m.seq)
    ensure(!m.pulse||peers.length===1)
    ensure(Array.isArray(m.touched)&&m.touched.length<=(ice?2:0)&&new Set(m.touched).size===m.touched.length)
    ensure(m.touched.every(id=>z.fighters?z.fighters.some(f=>f.id===id&&id!==m.owner):bounded(id,0,z.beasts.length-1)))
    ensure(peers.every(t=>equal(t.touched,m.touched)&&t.end===m.end))
  }
  if(!z.fighters)ensure(!z.fields.length&&!z.patches.length&&z.beasts.every(b=>!b.burned&&!b.chilled&&!b.rooted&&!b.source))
  return ordinary
}
function hero(w,h){
  const {soul:s,build:b,...ordinary}=h
  only(s,'id channel regen form ground shared seq pending')
  soul(h)
  ensure(h.skill===''&&h.affinity===0&&h.homeCamp===h.race&&h.burst===0)
  ensure(bounded(s.channel,0,100)&&bounded(s.seq,0,w.tick))
  ensure(s.channel===100?s.regen===0:bounded(s.regen,w.tick+1,w.tick+10))
  ensure(bounded(s.form,0,w.tick+30)&&bounded(s.ground,0,w.tick+36)&&bounded(s.shared,0,w.tick+8))
  only(b,'ranks slots ready block veil')
  ensure(b.ranks&&typeof b.ranks==='object'&&!Array.isArray(b.ranks)&&b.block===0&&b.veil===0&&equal(b.ready,{}))
  const ids=Object.keys(b.ranks)
  ensure(ids.every(id=>rune(h,id)?.parent&&trained(h,id)))
  ensure(Array.isArray(b.slots)&&b.slots.length===4&&b.slots.every((id,i)=>id===''||
    ids.includes(id)&&b.slots.indexOf(id)===i&&(rune(h,id).kind==='passive')===(i===3)))
  ensure(bounded(h.points,0,h.level-1)&&h.power+h.guard+h.points+ids.length===h.level-1)
  const c=s.pending
  if(c!==null){
    const paid=Object.hasOwn(c,'latePulse')
    only(c,'owner seq balance zone id origin aim cells guided accepted due base rank power path refund'+(paid?' latePulse':''))
    const z=zone(w,h),p=z.fighters?z.fighters.find(f=>f.id===h.id):h,age=z.fighters?z.age:z.clock,n=rune(h,c.id)
    ensure(n?.kind==='active'&&trained(h,c.id)&&c.owner===h.id&&c.seq===s.seq&&c.seq>0)
    ensure(h.mode!=='dormant'&&c.zone===(z.fighters?'trial-'+z.faction:z.id))
    point(z,c.origin)
    ensure(!dist(c.origin,p)&&bounded(c.accepted,1,w.tick)&&bounded(c.due,age+1,age+2))
    ensure(s[n.group]===c.accepted+n.cooldown&&s.shared===c.accepted+8&&bounded(c.balance,n.cost,100)&&s.regen===c.accepted+10)
    ensure(s.channel===c.balance-n.cost+(paid?3:0))
    if(paid){
      // Both ember forms pulse at local step six. Only a ground cast
      // accepted on step five can still be winding up at settlement.
      const previous=s.form-rune(h,'wob.runes:kindle')?.cooldown
      ensure(!z.fighters&&n.op==='ash'&&c.due===age+1&&trained(h,'wob.runes:banked-ember'))
      ensure(previous>0&&bounded(c.accepted-previous,8,15)&&bounded(w.tick-c.accepted,1,5))
      // An occupied region advances at least on multiples of three.
      // Ashwake starts on local step five. Only the pulse step has run since.
      ensure(Math.floor((c.accepted-1)/3)-Math.floor(previous/3)<5)
      ensure(Math.floor(w.tick/3)-Math.floor(c.accepted/3)<=1)
      const peers=z.residue.filter(m=>m.owner===h.id&&m.seq===c.seq-1)
      const m=peers[0]
      ensure(peers.length===1&&m.id===c.latePulse&&m.id===h.id+'.'+m.seq+'.0')
      ensure(m.kind==='ash'&&m.end===age+36&&m.pulse===0&&!m.credit&&!m.refund)
    }
    ensure(bounded(c.rank,0,h.reinforcement)&&bounded(c.power,0,h.power)&&(c.path===''||c.path===h.path))
    ensure(c.base===strength({power:c.power,reinforcement:c.rank,path:c.path},n,!!z.fighters))
    ensure(typeof c.refund==='boolean'&&typeof c.guided==='boolean'&&(!c.guided||n.op==='bend'))
    only(c.aim,n.op==='bend'?'dir pivot turn':n.op==='detonate'?'dir mark':'dir')
    ensure(bounded(c.aim.dir,0,3)&&Array.isArray(c.cells)&&c.cells.length>=1&&c.cells.length<=5)
    for(const cell of c.cells)point(z,cell)
    if(n.op==='detonate'){
      const a=String(c.aim.mark).split('.')
      ensure(a.length===3&&a[0]===String(h.id)&&bounded(+a[1],1,c.seq-1)&&bounded(+a[2],0,2)&&a.map(Number).join('.')===c.aim.mark)
      ensure(dist(c.cells[0],p)<=4&&c.cells.every(q=>dist(q,c.cells[0])<=1))
    }else{
      const cells=shape(z,p,n,c.aim)
      ensure(equal(c.cells,cells.slice(0,c.cells.length)))
    }
  }
  return {...ordinary,points:h.points+ids.length,build:freshBuild()}
}
export function projection(w){
  ensure(equal(w.progression,policy),'Incompatible Rune catalogue')
  const {progression,heroes,regions,duels,...world}=w
  return {...world,heroes:heroes.map(h=>hero(w,h)),regions:regions.map(r=>residue(w,r)),duels:duels.map(d=>residue(w,d))}
}
