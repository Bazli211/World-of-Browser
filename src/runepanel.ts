// Projection only. The small hosted client supplies its own clipped terrain view.
export function panelFor(book,origins,aimFor){
 const item=id=>book.find(n=>n.id===id)
 const list=h=>book.filter(n=>n.owner===h.soul.id)
 const origin=h=>origins[h.race]
 const resource=h=>h.race?'Blight':'Mana'
 const pending=h=>h.soul.pending
 const time=(h,n,t)=>Math.max(h.soul[n.group]||0,h.soul.shared)-t
 const seconds=t=>(t/10).toFixed(1)+'s'
 const tag=(h,n,t)=>n.name+(n.cost?' · '+(time(h,n,t)>0?seconds(time(h,n,t)):n.cost):'')
 const hdr=h=>origin(h).glyph+' '+origin(h).name+' · '+resource(h)+' '+h.soul.channel+'/100'
 const state=(h,t,now)=>{
  const c=pending(h)
  return hdr(h)+(c?' · '+item(c.id).name+' in '+(c.due-now)+' ticks':h.soul.shared>t?' · Lock '+seconds(h.soul.shared-t):'')
 }
 const reason=(h,n,t)=>pending(h)?'Channel in progress':time(h,n,t)>0?'Recovering · '+seconds(time(h,n,t)):
  h.soul.channel<n.cost?'Need '+(n.cost-h.soul.channel)+' more '+resource(h):''
 const button=(id,label,off=false,active=false)=>'<button type="button" data-act="'+id+'"'+(off?' disabled':'')+(active?' aria-pressed="true"':'')+'>'+label+'</button>'
 // Suggestions are local to this page. They never issue a command or store a quest.
 function advice(){
   const hidden=new Set()
   let current=''
   function suggest(h,sight,camp='',menu='Skills'){
     const n=list(h)[1],slot=h.build.slots.indexOf(n.id)
     let message=''
     if(camp&&camp.startsWith('✓'))message=camp
     else if(h.level===1)message=sight?'Tap a creature to hunt, or move with WASD and hold Space.':'Explore the Vale to spot creatures. Tap a path to walk.'
     else if(h.level>=n.level&&h.points&&!h.build.ranks[n.id])message='You earned a point! Open '+menu+' (K) to learn '+n.name+' or pick another skill.'
     else if(h.build.ranks[n.id]&&slot<0)message='Open '+menu+' (K) and select '+n.name+' to equip it for free.'
     else if(slot>=0&&!h.soul.seq)message='Tap '+n.name+' or press '+(slot+1)+' to aim. Stand still while casting.'
     else message=camp
     current=message
     return hidden.has(current)?'':current
   }
   return {suggest,dismiss:()=>hidden.add(current)}
 }
 function tree(h,id){
  const rows=list(h),n=rows.find(n=>n.id===id)??rows[0],own=!n.parent||h.build.ranks[n.id],i=h.build.slots.indexOf(n.id)
  const parent=item(n.parent),locked=h.level<n.level?'Level '+n.level+' required':parent?.parent&&!h.build.ranks[n.parent]?'Learn '+parent.name+' first':!h.points?'No free point':''
  const slots=n.kind==='passive'?[3]:[0,1,2]
  const free=slots.find(k=>!h.build.slots[k])
  const attach=k=>button('do-slot:'+k+':'+(i===k?'':n.id),
    i<0&&k===free?'Equip in empty slot · '+(k===3?'P':k+1):(i===k?'Remove ':'Equip ')+(k===3?'P':k+1))
  return '<section class="inscription" style="--ink:'+origin(h).color+'"><div class="fork">'+[0,1,3,2,4].map(k=>{
   const a=rows[k]
   return button('node:'+a.id,(k?a.kind==='passive'?'◇ ':'↳ ':origin(h).glyph+' ')+a.name+'<small>'+(!a.parent?'Signature · Free':h.build.slots.includes(a.id)?'Equipped':h.build.ranks[a.id]?'Learned':'Lv '+a.level+' · 1 point')+'</small>',false,a===n)
  }).join('')+'</div><div class="etch"><b>'+n.name+'</b> · '+(n.parent?'Requires '+parent.name:'Level 1')+
   '<p>'+n.desc+'</p>'+(n.cost?'<small>'+n.cost+' '+resource(h)+' · '+n.group+' '+seconds(n.cooldown)+' · '+n.range+' tiles · Base '+n.base+'<br>Release after 2 ticks. A step interrupts without refund.</small>':'')+
   '<div class="runeRow">'+(!n.parent?'Use the signature key to aim.':!own?button('do-learn:'+n.id,locked||'Learn · 1 point',!!locked):
    (i<0?'<small>Learned · '+(free===undefined?'Choose a slot to replace':'Choose a slot')+'. Equipping is free.</small>':'')+slots.map(attach).join(''))+'</div></div></section>'
 }
 function ashHint(m,now,cost){
   if(!m||m.end<=now||m.end>now+3)return ''
   return m.end===now+1?'Ash expires before the next cast.':'Ash expires before impact. An accepted cast still costs '+cost+' Blight.'
 }
 function preview(z,h,p,n,aim,t){
  const target=aimFor(z,h,p,n,aim),bend=n.op==='bend',mark=n.op==='detonate'
  const ash=z.residue.filter(m=>m.kind==='ash'&&m.owner===h.id&&m.end>(z.age??z.clock))
  const chosen=target?.aim??aim??{dir:1,...(bend?{pivot:2,turn:1}:mark?{mark:ash[0]?.id}:{})}
  const path=target??aimFor(z,h,p,n,chosen)
  const issue=reason(h,n,t)||(!path?(mark?'No owned ash in reach along this ray':'Blocked direction'):'')
  let grid=''
  const occupied=b=>!b.spawn&&b.id!==undefined
  // Reignite can reach one tile beyond the four-tile ash selection range.
  const radius=5
  for(let y=p.y-radius;y<=p.y+radius;y++)for(let x=p.x-radius;x<=p.x+radius;x++){
   const at=b=>b.x===x&&b.y===y
   const hit=path?.cells.find(at),b=(z.fighters??z.beasts).find(b=>occupied(b)&&at(b))
   const m=ash.some(at)
   const glyph=at(p)?'@':b?'!':m?'*':hit?.beyond?'?':hit?'×':'·'
   grid+='<i'+(hit?.beyond?' data-tail':'')+(hit?' class="lit"':'')+'>'+glyph+'</i>'
  }
  const coord=q=>q.x+','+q.y
  const body='<section class="inscription" style="--ink:'+origin(h).color+'"><div class="sight" aria-hidden="true">'+grid+'</div>'+
    '<small>@ You · ! Target · * Ash · × Path</small>'+(path?.cells.some(c=>c.beyond)?'<small>? The line continues if the target moves.</small>':'')+'<div class="runeRow">'+['North','East','South','West'].map((v,d)=>button('face'+d,v,false,d===chosen.dir)).join('')+'</div>'+
    (bend?'<div class="runeRow">'+[1,2,3].map(k=>button('pivot'+k,'Bend '+k,false,chosen.pivot===k)).join('')+button('turnSide',chosen.turn===1?'↷ Right':'↶ Left')+'</div>':'')+
    (mark?'<div class="runeRow">'+ash.map(m=>button('ash'+m.id,'Ash '+coord(m),false,chosen.mark===m.id)).join('')+'</div>':'')+
    (mark&&!issue?'<small data-expiry aria-live="polite">'+ashHint(ash.find(m=>m.id===chosen.mark),z.age??z.clock,n.cost)+'</small>':'')+
    '<p role="status">'+(issue?issue+(!path?' · Turn or step into an open lane.':' · Close and try again when ready.')+' No point spent.':path.cells.map(coord).join(' → '))+'</p><div class="runeRow">'+button('release','Cast '+n.name+' · '+n.cost+' '+resource(h),!!issue)+button('close','Cancel')+'</div></section>'
  return {body,aim:chosen,issue}
 }
 function steer(a,key){
  if(/^face[0-3]$/.test(key))a.dir=Number(key[4])
  else if(/^pivot[1-3]$/.test(key))a.pivot=Number(key[5])
  else if(key==='turnSide')a.turn=-a.turn
  else if(key.startsWith('ash'))a.mark=key.slice(3)
  else return false
  return true
 }
 function draw(c,f,marks,tells,now,t,ascii){
  const s=f.size,motion=!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  c.save()
  c.font='bold '+Math.round(s*.68)+'px monospace'
  c.textBaseline='middle';c.textAlign='center';c.lineWidth=2
  for(const m of [...marks,...tells]){
   const x=Math.round((m.x-f.x+.5)*s),y=Math.round((m.y-f.y+.5)*s)
   const ice=m.kind==='frost',ash=m.kind==='ash',hot=ash||m.hot
   c.strokeStyle=c.fillStyle=hot?'#ffaf5e':'#a8fff1'
   const radius=s*(motion&&m.pulse?Math.min(.49,(m.pulse-now+2)/12):.38)
   if(ascii)c.fillText(ash?'*':ice?'+':m.beyond?'?':'!',x,y)
   else if(m.beyond)c.strokeRect(x-s*.3,y-s*.3,s*.6,s*.6)
   else if(hot){c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.stroke()}
   else{
    const q=motion&&!ice?Math.round(1.5*Math.sin(t/55)):0
    for(const a of [-1,1])c.fillRect(x-s*.32,y+a*(s*.31+q),s*.64,2)
    if(ice)c.fillRect(x-1,y-s*.25,2,s*.5)
   }
  }
  c.restore()
 }
 return {advice,ashHint,item,list,origin,resource,tag,hdr,state,reason,tree,preview,steer,draw}
}
