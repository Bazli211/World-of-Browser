// Read-only projections of the registry and the current hero. Pack labels are validated plain text.
import { eligible, lookup, nodes, bonus } from './skills.ts'
import type { Hero, World } from './engine.ts'
import type { NodeDef } from './skills.ts'

const marks:Record<string,[string,string,string]>={
  lance:['#ffae78','M3 17L16 4M10 4H16V10M4 12L8 16','Pierce enemies in a line up to 6 tiles. +4 damage per rank.'],
  wave:['#83dbe8','M2 8Q6 3 10 8T18 8M2 14Q6 9 10 14T18 14','Strike within 2 tiles and leave elemental ground. +3 damage per rank.'],
  block:['#b6dc90','M3 4L10 2L17 4V9Q17 14 10 18Q3 14 3 9Z','Halve damage for 1.2 / 1.5 / 1.8 seconds.'],
  edge:['#ffae78','M2 15L9 3L10 11L18 5L11 17L10 10Z','Add 2 damage per rank to direct hits.'],
  haste:['#83dbe8','M5 4L10 10L5 16M11 4L16 10L11 16','Shorten new skill cooldowns by 0.3 seconds per rank.'],
  hide:['#b6dc90','M3 4L10 8L17 4M3 9L10 13L17 9M3 14L10 18L17 14','Reduce each hit by 2 damage per rank, before Shelter.'],
  storm:['#ffc46e','M10 1L12 8L19 10L12 12L10 19L8 12L1 10L8 8Z','Strike within 3 tiles. +6 damage and +3 per rank.'],
  veil:['#c8b2ff','M2 10Q10 -2 18 10Q10 22 2 10ZM10 6V14','Avoid incoming hits for 0.6 / 0.8 / 1 second.']
}
function icon(n:NodeDef){
  const [color,path]=marks[n.effect]
  return '<svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="'+color+'" stroke-width="2"><path d="'+path+'"/></svg>'
}
export function hotkey(w:World,h:Hero,i:number){
  const id=h.build.slots[i],n=lookup(w,id),left=Math.max(0,(h.build.ready[id]||0)-w.tick)
  const key='<b>'+(i===3?'P':i+1)+'</b>'
  const tag=n?icon(n)+'<span>'+(left?(left/10).toFixed(1)+'s':n.name)+'</span>':'<span>'+(i===3?'Passive':'Empty')+'</span>'
  return {label:key+tag,disabled:!!left,title:n?n.name+' · Rank '+h.build.ranks[id]:'Open Skills'}
}
export function skillTree(w:World,h:Hero,selected:string){
  const list=nodes(w),current=lookup(w,selected)??list[0],build=h.build
  const levels=new Map<string,number>()
  function depth(n:NodeDef):number{
    if(!levels.has(n.id))levels.set(n.id,1+Math.max(-1,...Object.keys(n.requires).map(id=>depth(lookup(w,id)!))))
    return levels.get(n.id)!
  }
  const rows:NodeDef[][]=[]
  for(const n of list)(rows[depth(n)]??=[]).push(n)
  const positions=new Map<string,{x:number,y:number}>()
  let line=0
  for(const group of rows)for(let i=0;i<group.length;i+=3){
    const band=group.slice(i,i+3)
    band.forEach((n,j)=>positions.set(n.id,{x:150+(j-(band.length-1)/2)*100,y:line*108+44}))
    line++
  }
  let edges='',cards=''
  const rank=(n:NodeDef)=>build.ranks[n.id]||0
  for(const n of list){
    const {x,y}=positions.get(n.id)!
    for(const id of Object.keys(n.requires)){
      const p=positions.get(id)!,mid=p.y+54
      const lit=build.ranks[id]>=n.requires[id]
      edges+='<path class="'+(lit?'lit':'')+'" d="M'+p.x+' '+p.y+'V'+mid+'H'+x+'V'+y+'"/>'
    }
    const slot=build.slots.indexOf(n.id),r=rank(n)
    const tag=slot!==-1?'◆ '+(slot===3?'Passive':'Slot '+(slot+1)):r?'Learned':eligible(h,n)?'Open':n.path&&n.path!==h.path?n.path:'Locked'
    cards+='<button data-act="node:'+n.id+'" aria-pressed="'+(n===current)+'" class="rune '+(r?'known':eligible(h,n)?'open':'locked')+
      '" style="left:'+(x/3)+'%;top:'+y+'px">'+icon(n)+'<span>'+n.name+'</span><small>'+tag+' · '+r+'/'+n.costs.length+'</small></button>'
  }
  const n=current,r=rank(n),cost=n.costs[r],ready=eligible(h,n)
  const req=['Lv. '+n.level,...Object.entries(n.requires).map(([id,k])=>lookup(w,id)!.name+' '+k),n.path].filter(Boolean)
  const spend='<button class="learn" data-act="do-learn:'+n.id+'"'+(!ready||!cost||cost>h.points?' disabled':'')+'>'+
    (cost?(r?'Rank up':'Unlock')+' · '+cost+' pt'+(cost===1?'':'s'):'Max rank')+'</button>'
  const slots=(n.kind==='passive'?[3]:[0,1,2]).map(i=>{
    const equipped=build.slots[i],on=equipped===n.id,other=lookup(w,equipped)
    return '<button data-act="do-slot:'+i+':'+(on?'':n.id)+'"'+(!r?' disabled':'')+' class="'+(on?'known':'')+'">'+
      (on?'Remove':other?'Replace':'Equip')+' '+(i===3?'passive':i+1)+'<small>'+(other?.name??'Empty')+'</small></button>'
  }).join('')
  const cd=n.cooldown?' · '+((n.cooldown-bonus(w,h,'haste')*3)/10).toFixed(1)+'s cooldown':''
  return '<div class="grove"><div class="canopy"><div class="branches" style="height:'+(line*108-18)+'px">'+
    '<svg class="links" aria-hidden="true" viewBox="0 0 300 '+(line*108-18)+'" preserveAspectRatio="none">'+edges+'</svg>'+cards+'</div></div>'+
    '<section class="study" aria-live="polite"><small>'+n.kind+cd+'</small><h3>'+icon(n)+n.name+' · '+r+'/'+n.costs.length+'</h3>'+
    '<p>'+marks[n.effect][2]+'</p><small class="'+(ready?'met':'')+'">Requires '+req.join(' · ')+'</small>'+spend+
    '<div class="sockets">'+slots+'</div></section></div>'
}
