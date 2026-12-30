// Use the production file importer and both clients of a local room.
// Control the clock so that a short wind-up is observable even on slow runners.
import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile,mkdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import {chrome} from '../large/chrome.mjs'
import {encode,decode} from '../../src/persistence/codec.ts'
import {Room} from '../../host/large/room.mjs'
import {serve} from '../../host/large/server.mjs'
import {start} from '../runes/world.mjs'
import {command} from '../../src/engine.ts'
import {challenge,fight} from '../../src/arena.ts'
import {options,replenish} from '../../src/runes.ts'

function scene(outer,shared){
 const w=start(1,shared),h=w.heroes[0]
 Object.assign(h,{level:3,points:2})
 for(const i of [1,2]){
   const n=options(h)[i]
   assert(command(w,h,'learn:'+n.id))
   assert(command(w,h,'slot:'+(i-1)+':'+n.id))
 }
 if(shared)w.duels=[{...challenge(h,w.heroes[3]),residue:[]}]
 else {
   const rival=w.heroes.find(q=>!q.owned&&q.faction===h.faction)
   Object.assign(rival,{level:3,points:2})
   assert(command(w,rival,'trial'))
   assert(command(w,h,'trial'))
 }
 const d=w.duels[0],[p,q]=d.fighters
 Object.assign(p,{x:7,y:4})
 Object.assign(q,{x:outer?12:9,y:4})
 do{
   w.tick++
   for(const a of w.heroes)replenish(a,w.tick)
   const act=w.tick===1?{slot:0,expected:options(h)[1].id,aim:{dir:1}}:{}
   assert.equal(fight(w,d,new Map([[p.id,act],[q.id,{}]])),0)
 }while(outer&&w.tick<25)
 if(outer)assert(d.residue.some(m=>m.x===11&&m.y===4))
 else assert.equal(h.soul.pending.cells.length,2)
 return w
}
const solo=[]
for(const mode of [false,true]){
 const raw=await encode(scene(mode,false))
 assert.equal((await decode(raw)).tick,mode?25:1)
 solo.push(raw)
 if(mode)assert.equal((await decode(raw)).duels[0].residue[0].x,11)
 const room=new Room(scene(mode,true),undefined,true)
 assert.equal(room.seats.length,2)
}

const trace=`
window.proof={tails:0,boxes:0}
for(const op of ['fillText','strokeRect']){
 const proto=CanvasRenderingContext2D.prototype,paint=proto[op]
 proto[op]=function(...a){
  if(op==='fillText'&&a[0]==='?')proof.tails++
  if(op==='strokeRect'&&this.strokeStyle==='#ffaf5e'&&a[2]===a[3])proof.boxes++
  return paint.apply(this,a)
 }
}
`
const preload=trace+`
window.confirm=()=>true
let frame,now=0;performance.now=()=>now
window.requestAnimationFrame=fn=>{frame=fn;return 1}
window.pump=()=>frame(now+=100)
window.clickOn=q=>document.querySelector(q).click()
`
async function wait(t,expr){
 for(let k=0;k<400;k++){
   if(await t.evaluate('!!('+expr+')'))return
   await sleep(40)
 }
 throw Error(expr+' · '+await t.evaluate('document.body.innerText.slice(-580)'))
}
async function capture(t,name){
 const {data}=await t.invoke('Page.captureScreenshot',{format:'png'})
 await writeFile('rune-images/'+name+'.png',Buffer.from(data,'base64'))
}
async function grid(t,name){
 await wait(t,'document.querySelector(".sight .lit")')
 for(const zoom of [1,1.5]){
   const check=await t.evaluate(`(()=>{
    document.documentElement.style.zoom=${zoom}
    const g=document.querySelector('.sight'),frame=g.getBoundingClientRect()
    const lit=[...g.querySelectorAll('.lit')]
    return {count:g.children.length,lit:lit.length,last:g.children[65].className,
      visible:lit.every(e=>{const r=e.getBoundingClientRect()
       return r.left>=frame.left&&r.right<=frame.right&&r.width>0&&r.left>=0&&r.right<=innerWidth+1}),
      status:g.parentElement.querySelector('[role=status]').textContent}
   })()`)
   console.log(name,zoom,check)
   assert.equal(check.count,121)
   assert.equal(check.lit,5)
   assert.equal(check.last,'lit')
   assert(check.visible)
   assert.match(check.status,/12,4/)
   await capture(t,name+'-'+zoom)
 }
}
const root=await mkdtemp(join(tmpdir(),'wob-lens-'))
async function local(mode){
 const path=join(root,'trial-'+mode+'.json')
 await writeFile(path,solo[mode])
 await chrome(join(root,'local-'+mode),async tab=>{
   const t=await tab(pathToFileURL(resolve('Standard.html')).href,
      {offline:true,selector:'#creator',mobile:!!mode,preload})
   await t.evaluate('pump();clickOn("#strict")')
   const doc=await t.invoke('DOM.getDocument')
   const {nodeId}=await t.invoke('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#import'})
   await t.invoke('DOM.setFileInputFiles',{nodeId,files:[path]})
   await wait(t,'document.querySelector("#title").hidden&&document.querySelector("#saved").textContent.startsWith("Saved")')
   await t.evaluate('clickOn("[data-act=ready]")')
   if(!mode){
     await wait(t,'proof.boxes>0')
     await capture(t,'brand-pixel')
     await t.evaluate(`clickOn('#menuButton');clickOn('[data-act="view"]')`)
     await wait(t,'proof.tails>0')
     await capture(t,'brand-text')
   }else{
     await t.evaluate('clickOn("#hot1")')
     await grid(t,'reignite-mobile')
   }
 })
}
async function hosted(outer){
 const room=new Room(scene(outer,true),undefined,true),server=serve(room)
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 try{
  await chrome(join(root,'host-'+outer),async tab=>{
   const seats=[]
   for(const [i,s] of room.seats.entries()){
     const t=await tab('http://127.0.0.1:'+server.address().port+'/#'+s.token,{mobile:!!i,preload:trace})
     await wait(t,"el('status').textContent==='Connected'")
     seats.push(t)
     if(!outer){
       await wait(t,'proof.tails>0')
       await capture(t,'brand-seat-'+i)
     }
   }
   if(outer){
     const [t]=seats
     await t.evaluate('el("s1").click()')
     await grid(t,'reignite-room')
     const d=room.w.duels[0]
     await t.evaluate("window.focusBefore=document.activeElement")
     for(const [age,word] of [[40,'still costs 25 Blight'],[42,'before the next cast']]){
       while(d.age<age)assert(room.step(performance.now()))
       await wait(t,'document.querySelector("#ink [data-expiry]")?.textContent.includes('+JSON.stringify(word)+')')
       assert(await t.evaluate('document.activeElement===window.focusBefore && !!document.querySelector("#ink [data-expiry][aria-live=polite]") && !document.querySelector("#ink [data-act=release]").disabled'))
       await capture(t,'expiry-'+age)
     }
     while(d.residue.length&&d.age<150)assert(room.step(performance.now()))
     await wait(t,'document.querySelector("#ink [data-act=release]:disabled")')
     assert.equal(await t.evaluate('document.querySelectorAll(".sight .lit").length'),0)
     await capture(t,'expired-ash')
   }
  })
 }finally{server.close();server.closeAllConnections()}
}
try{
 await mkdir('rune-images',{recursive:true})
 for(const i of [0,1]){
   await local(i)
   await hosted(Boolean(i))
 }
 console.log('Combat warning and ash previews passed')
}finally{await rm(root,{recursive:true,force:true})}
