// The preview reads the same clipped neighbourhood the canvas already shows.
const glyphs=(()=>{
 const bounded=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi
 const dist=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
 const open=(z,p)=>'.,:='.includes(cellAt(z.view,p.x,p.y))
/*aim*/
 return panelFor(runeList,runeOrigins,previewAim)
})()
const ink=el('ink'),tips=glyphs.advice()
el('hideTip').onclick=()=>{tips.dismiss();el('lesson').hidden=true}
let preview,treeNode
function glyphZone(v){
 const units=Object.entries(v.entities).filter(([key])=>key.startsWith(v.area.arena?'h':'b')).map(([key,a])=>({...a,id:+key.slice(1)}))
 return {...v.area,view:v,age:v.age,clock:v.magic.clock,residue:v.magic.marks,[v.area.arena?'fighters':'beasts']:units}
}
function refreshGlyphs(v,h){
 text('signature','Tap '+glyphs.list(h)[0].name+' or press B to aim.')
 const p=v.entities['h'+h.id],f=frameView
 const foes=Object.entries(v.entities).filter(([k,b])=>k[0]==='b'&&b.x>=f.x&&b.x<f.x+f.cols&&b.y>=f.y&&b.y<f.y+f.rows)
 const safe=!v.area.arena&&!ink.open&&!attacking&&!goal&&!dir&&!recovery&&!state.notice&&
   p.hp>p.cap/2&&!h.soul.pending&&h.cooldown<=state.tick&&!v.shots.length&&!v.magic.tells.length&&
   !foes.some(([,b])=>Math.max(Math.abs(b.x-p.x),Math.abs(b.y-p.y))<=2)
 const camp=v.signs?.find(s=>s.name==='Ash Camp')
 const trail=camp&&!camp.closed?(camp.visited?'✓ Ash Camp visited. Explore or head home to the workshop.':'Select Walk to Ash Camp.'):
   v.gates?.some(g=>g.to==='wob.frontier:basin')?'Choose To basin and meet at Ash Camp.':''
 const tip=safe&&!el('joining').open?tips.suggest(h,foes.length,trail,'Rune tree'):''
 el('lesson').hidden=!tip
 text('nudge',tip)
 const c=h.soul.pending
 const guide=c?.aim.pivot&&!c.guided
 const label=glyphs.state(h,state.tick,v.magic.clock)
 const bar=el('channel')
 if(bar.dataset.label!==label+!!guide){
   bar.dataset.label=label+!!guide;bar.textContent=label
   if(guide){
    const b=document.createElement('button')
    b.textContent='Reverse · R';b.onclick=reverseBend;bar.append(b)
   }
 }
 for(const [i,n] of [glyphs.list(h)[0],...h.build.slots.slice(0,3).map(glyphs.item)].entries()){
   const b=el(i?'s'+(i-1):'burst')
   b.disabled=!n
   b.textContent=(i||'B')+' · '+(n?glyphs.tag(h,n,state.tick):'Empty')
 }
 // A live room can consume the selected ash while the dialog is open.
 if(ink.open&&preview?.aim.mark&&!preview.issue){
   const mark=v.magic.marks.find(m=>m.id===preview.aim.mark&&m.kind==='ash'&&m.owner===h.id&&m.end>v.magic.clock)
   if(!mark)openGlyph(preview.i,preview.aim)
   else{
     const hint=ink.querySelector('[data-expiry]'),s=glyphs.ashHint(mark,v.magic.clock,preview.n.cost)
     if(hint&&hint.textContent!==s)hint.textContent=s
   }
 }
 const passive=glyphs.item(h.build.slots[3])
 text('glyph','Rune tree · K · '+(passive?.name??'No passive'))
}
function reverseBend(){
 const c=state.view.self.soul.pending
 if(c?.aim.pivot&&!c.guided)once('guide:'+c.seq+':'+c.aim.pivot)
}
function openGlyph(i,aim){
 if(!active())return
 clearMotion();el('lesson').hidden=true
 const v=state.view,h=v.self,p=v.entities['h'+h.id]
 const n=i===-1?glyphs.list(h)[0]:glyphs.item(h.build.slots[i])
 if(!n&&i!==undefined)return
 preview=n?{...glyphs.preview(glyphZone(v),h,p,n,aim,state.tick),i,n}:null
 ink.innerHTML='<small>Live room · Time continues</small><h2>'+glyphs.hdr(h)+'</h2>'+
  (n?preview.body:'<p>'+h.points+' free points · Lv '+h.level+' · '+h.xp+' / '+needed(h)+' XP</p>'+glyphs.tree(h,treeNode)+'<button data-act="close">Back</button>')
 if(!ink.open)ink.showModal()
 ink.querySelector('[data-act=release]:enabled')?.focus()
}
el('glyph').onclick=()=>openGlyph()
ink.onclick=event=>{
 const id=event.target.closest('button')?.dataset.act
 if(!id)return
 if(id==='close'){ink.close();return}
 if(!active())return
 if(id.startsWith('node:')){treeNode=id.slice(5);openGlyph();return}
 if(id.startsWith('do-')){
   if(!ink.open)return
   if(head||queue.length||waiting){text('note','Waiting for the previous action. Try again in a moment.');ink.close();return}
   once(id.slice(3))
   ink.close()
   return
 }
 if(!preview)return
 const {n,i,aim,issue}=preview
 if(glyphs.steer(aim,id)){openGlyph(i,aim);return}
 if(id!=='release'||issue)return
 const a=aim.dir+(aim.pivot?','+aim.pivot+','+aim.turn:aim.mark?','+aim.mark:'')
 once((i<0?'burst':'cast:'+i+':'+n.id)+'@'+a)
 ink.close()
}
function glyphKey(e,k){
 if(ink.open){
  const d=['arrowup','arrowright','arrowdown','arrowleft'].indexOf(k)
  if(preview&&d>=0){e.preventDefault();openGlyph(preview.i,{...preview.aim,dir:d})}
  return true
 }
 if(k==='b'||k==='k'||k==='r'){
  e.preventDefault()
  if(k==='r')reverseBend()
  else openGlyph(k==='b'?-1:undefined)
  return true
 }
 return false
}
