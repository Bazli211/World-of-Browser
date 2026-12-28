// Observe a second copy of the map. The harness snapshot helper itself issues a blur.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
const baseline=process.argv.includes('--control'),previewOnly=process.argv.includes('--preview')
const root=baseline?(process.env.WOB_F0511||'.f0511'):'.'
const use=file=>import(pathToFileURL(resolve(root,file)))
const {createWorld,player,command}=await use('src/engine.ts')
const {slots,load,save,decode}=await use('src/storage.ts')
const {harness}=await use('tests/ui-harness.mjs')
const hash=text=>createHash('sha256').update(text).digest('hex')
const intro=['normal','preview','continue','persistent','second']
const active=['blur','visibility','periodic','equal','file','empty','replace','control']
const counts=[0,0]
for(const [group,cases] of [intro,active].entries())for(const mode of cases){
  if(previewOnly&&group&&mode!=='equal')continue
  for(const width of [390,1280])for(const side of [0,1]){
    const m=new Map(),read=k=>Map.prototype.get.call(m,k)??null
    const db={getItem:read,setItem:(k,v)=>m.set(k,v)}
    const w=createWorld(2026,'Rowan',0,0),h=player(w)
    h.ore=14
    const buy=()=>assert(command(w,h,'forge'))
    buy();buy()
    function seed(){
      save(db,w)
      if(group===0&&mode!=='second'){if(!side)save(db,w);buy();save(db,w)}
      else if(side)save(db,w)
      assert.equal(load(db).i,side)
    }
    if(mode!=='empty')seed()
    const history=[],writes=[]
    let phase='preview',ui,errors=0
    const observe=()=>{
      const head=load(db),p=head&&player(head.w)
      history.push({phase,status:ui?.el('saved').textContent,hero:p?.name,rank:p?.reinforcement,ore:p?.ore,
        tick:head?.w.tick,selected:head?.i,slots:slots.map(key=>read(key)&&{key,rev:JSON.parse(read(key)).rev,hash:hash(read(key))})})
    }
    m.get=k=>{
      if(k===slots[side]&&(mode==='persistent'||mode==='preview'&&phase==='preview'||mode==='continue'&&['preview','action'].includes(phase))){
        errors++;throw Error('Simulated read interruption')
      }
      return read(k)
    }
    m.set=(k,v)=>{writes.push({phase,k,hash:hash(v)});return Map.prototype.set.call(m,k,v)}
    ui=harness(m,width);observe()
    assert.equal(writes.length,0)
    phase='prepare'
    if(['blur','visibility','periodic'].includes(mode))ui.click('resume')
    if(mode==='replace'){ui.click('replace');ui.click('create')}
    if(mode==='file'){
      const input=ui.el('import')
      input.files=[new Blob([JSON.stringify(createWorld(101,'Mira',1,1))])]
      await input.onchange()
      assert.match(ui.el('modal').innerHTML,/confirmImport/)
    }
    if(mode==='empty')seed()
    if(mode==='equal'){
      const packet=JSON.parse(read(slots[side])),edit=JSON.parse(packet.world)
      player(edit).gold++
      m.set(slots[side],JSON.stringify({...packet,world:JSON.stringify(edit)}))
    }else if(mode==='second'||group&&mode!=='control'){
      const other=harness(m,width)
      other.click('resume');other.key('j');other.click('do-forge:2')
      other.events['window:blur']();other.events['window:pagehide']()
      for(const k of slots)assert.equal(player(decode(JSON.parse(read(k)).world)).reinforcement,3)
    }
    observe()
    const before=load(db),boundary=writes.length,start=new Map(m)
    phase='action'
    if(mode==='file')ui.click('confirmImport')
    else if(['empty','replace'].includes(mode))ui.create('Mira')
    else if(mode==='periodic')ui.advance(56)
    else if(mode==='blur')ui.events['window:blur']()
    else if(mode==='visibility')ui.events['document:visibilitychange']()
    else ui.click('resume')
    observe()
    for(phase of ['blur','pagehide']){ui.events['window:'+phase]();observe()}
    const reopened=harness(new Map(m),width)
    reopened.click('resume');reopened.click('export')
    const output=decode(await reopened.downloads.at(-1).text())
    const healthy=['normal','control'].includes(mode),firstUnexpected=healthy?undefined:writes[boundary]
    const ok=JSON.stringify(output)===JSON.stringify(before.w)&&
      (healthy?load(db).rev>before.rev:!firstUnexpected&&slots.every(k=>read(k)===(start.get(k)??null)))
    console.log(JSON.stringify({mode,width,side,history,writes,firstUnexpected,errors,ok}))
    assert.equal(ok,!baseline||['normal','persistent','control'].includes(mode),mode+' '+side)
    if(ok)counts[group]++
  }
}
assert.deepEqual(counts,baseline?[8,4]:[20,previewOnly?4:32])
console.error('Verified',counts,baseline?'pinned':'candidate')
