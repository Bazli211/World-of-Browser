import {dist,open,bounded} from './regions.ts'
const dirs=[[0,-1],[1,0],[0,1],[-1,0]]
const point=p=>({x:p.x,y:p.y})
export const clock=z=>z.fighters?z.age:z.clock
const width=z=>z.fighters?15:z.width
const key=(z,p)=>p.y*width(z)+p.x
export const free=(z,p)=>z.fighters?p.x>=0&&p.x<15&&p.y>=0&&p.y<9:open(z,p)
const step=(p,i)=>({x:p.x+dirs[i][0],y:p.y+dirs[i][1]})
const enemies=(z,h)=>z.fighters?z.fighters.filter(f=>f.id!==h.id):z.beasts.filter(b=>!b.spawn)
export const context=z=>z.fighters?'trial-'+z.faction:z.id
export const same=(a,b)=>a.x===b.x&&a.y===b.y
export const order=(a,b)=>a.owner-b.owner||a.seq-b.seq
export function shape(z,p,n,aim,probe=free){
  if(!aim||!bounded(aim.dir,0,3))return []
  const bend=n.op==='bend'
  if(bend&&(!bounded(aim.pivot,1,3)||![1,-1].includes(aim.turn)))return []
  let a=point(p)
  const tiles=[]
  for(let i=1;i<=n.range;i++){
    a=step(a,bend&&i>aim.pivot?(aim.dir+4+aim.turn)%4:aim.dir)
    if(!probe(z,a))break
    tiles.push(a)
    if(n.op==='fan'&&i===2)for(const k of [1,3]){
      const side=step(a,(aim.dir+k)%4)
      if(free(z,side))tiles.push(side)
    }
  }
  return bend&&tiles.length<=aim.pivot?[]:tiles
}
export function contacts(z,h,cells){
  const seen=new Set(),hits=[]
  for(const b of enemies(z,h)){
    const i=cells.findIndex(p=>same(p,b))
    if(i<0||seen.has(b.id))continue
    seen.add(b.id)
    hits.push({b,i})
  }
  return hits.sort((a,b)=>a.i-b.i||key(z,a.b)-key(z,b.b)||a.b.id-b.b.id)
}
export function ash(z,h,aim,cells){
  return z.residue.find(m=>m.owner===h.id&&m.kind==='ash'&&m.id===aim.mark&&m.end>clock(z)&&cells.some(p=>same(p,m)))
}
export const cross=(z,a)=>[point(a),...dirs.map((_,i)=>step(a,i)).filter(p=>free(z,p)).sort((a,b)=>key(z,a)-key(z,b))]
export function aimFor(z,h,p,n,explicit){
  const found=[]
  const add=a=>{
    const cells=shape(z,p,n,a)
    if(!cells.length)return
    if(n.op==='detonate'){
      const mark=ash(z,h,a,cells)
      if(!mark)return
      const area=cross(z,mark)
      found.push({aim:a,cells:area,score:contacts(z,h,area).length?dist(p,mark):9,tile:key(z,mark)})
    }else{
      const hits=contacts(z,h,cells),first=hits[0]
      if(!explicit&&!first)return
      const line=first&&stops(n)
      found.push({aim:a,cells:line?cells.slice(0,first.i+1):cells,score:first?.i??9,tile:first?key(z,first.b):0})
    }
  }
  if(explicit!==undefined){
    if(!explicit||typeof explicit!=='object'||Array.isArray(explicit))return
    const keys=n.op==='bend'?['dir','pivot','turn']:n.op==='detonate'?['dir','mark']:['dir']
    if(Object.keys(explicit).length!==keys.length||!keys.every(k=>Object.hasOwn(explicit,k)))return
    add({...explicit})
  }else{
    for(let dir=0;dir<4;dir++){
      if(n.op==='bend'){
        for(let pivot=1;pivot<=3;pivot++)for(const turn of [1,-1])add({dir,pivot,turn})
      }else if(n.op==='detonate'){
        for(const m of z.residue)if(m.owner===h.id&&m.kind==='ash')add({dir,mark:m.id})
      }else add({dir})
    }
  }
  return found.sort((a,b)=>a.score-b.score||a.tile-b.tile)[0]
}

const stops=n=>['ray','bend','ember'].includes(n.op)
// A paid prefix describes contact at aim time. The opponent can move before
// release. Trace only public cells, treating the hidden part as unknown.
export function warning(z,h,p,n,c,visible=()=>true){
  // A committed detonation cannot hit once the actual mark has vanished.
  if(n.op==='detonate'&&c.due!==undefined&&!z.residue.some(m=>
    m.kind==='ash'&&m.id===c.aim.mark&&m.owner===h.id&&m.end>clock(z)))return []
  if(!stops(n))return c.cells.filter(visible)
  const cells=shape(z,p,n,c.aim,(area,q)=>!visible(q)||free(area,q)).filter(visible)
  const hit=contacts(z,h,cells)[0]
  return hit?cells.map((q,i)=>i>hit.i?{...q,beyond:true}:q):cells
}
export function previewAim(z,h,p,n,aim){
  const c=aimFor(z,h,p,n,aim)
  return c&&{...c,cells:warning(z,h,p,n,c)}
}
