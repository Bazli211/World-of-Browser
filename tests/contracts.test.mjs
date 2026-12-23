import {arrive} from '../src/exploration.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {address,step,districts,advance,resolveRecords} from '../tools/geography.mjs'
import {openStore,pack,unpack} from '../tools/checkpoints.mjs'
import {schema,receive,cast} from '../tools/views.mjs'
import {createWorld,tick,install} from '../src/engine.ts'
import {bundled,flood} from '../src/regions.ts'
import {decode} from '../src/storage.ts'
import {service} from '../src/civ.ts'

const r={id:'wob.test:wide',width:1000,height:1000}
const xy=(x,y)=>({x,y})
const fresh=()=>createWorld(42,'Rowan',0,0)
const copy=structuredClone
const json=JSON.stringify
test('region addresses are bounded before terrain reads, even beyond legacy queue range',()=>{
  let reads=0
  for(const x of [31,63,500,998])for(const vertical of [true,false]){
    const a=vertical?xy(500,x):xy(x,500),b=vertical?xy(500,x+1):xy(x+1,500)
    const pass=cell=>{reads++;return cell.cell<1024}
    assert.deepEqual(step(r,a,b,pass),b)
    assert.deepEqual(step(r,b,a,pass),a)
    assert.deepEqual(step(r,b,a,()=>false),b)
  }
  assert.equal(reads,16)
  assert.deepEqual(address(r,999,999),{region:r.id,cx:31,cy:31,u:7,v:7,cell:231,width:8,height:8})
  for(const n of [-1,1000,2.5,NaN])for(const p of [xy(n,999),xy(999,n)])assert.throws(()=>step(r,xy(999,999),p,()=>reads++))
  assert.equal(reads,16)
  assert.notDeepEqual(address(r,0,0),address(r,536,65))
  assert.throws(()=>flood({...r,get terrain(){assert.fail('must reject before reading')}},xy(0,0)),/queue/)
  assert.throws(()=>flood(fresh().regions[0],xy(35,1)),/queue/)
})

test('district service follows a stable site across seams and stops at its boundary',()=>{
  const sites=[{id:'wob.test:hill',x:27,y:5,w:8,h:10},{id:'wob.test:bay',x:35,y:5,w:6,h:10}]
  const d=districts(r,sites)
  assert.equal(d.credit(xy(31,6),'service'),'wob.test:hill')
  assert.equal(d.credit(xy(32,6),'defense'),'wob.test:hill')
  assert.equal(d.credit(xy(35,6),'service'),'wob.test:bay')
  assert.equal(d.credit(xy(500,500),'service'),undefined)
  assert.deepEqual(d.ledger.get('wob.test:hill'),{service:1,defense:1})
  assert.deepEqual(d.ledger.get('wob.test:bay'),{service:1,defense:0})
  assert.throws(()=>districts(r,[...sites,{...sites[0],id:'wob.test:conflict'}]))
  assert.throws(()=>districts(r,[...sites,{...sites[0],x:60}]))
  assert.throws(()=>districts(r,[{...sites[0],y:995}]))
  const w=fresh(),region=install(w,bundled)
  assert.equal(districts(region).credit(bundled.link.entry,'service'),region.id)
  service(w,w.heroes[0],1)
  assert.deepEqual(w.civ.sites.map(s=>s.service[0]),[0,1])
})

test('a seam projectile stays exact through departure, reload, guest arrival and impact',()=>{
  const seats=[{region:r.id}]
  const s={tick:80,clock:7,impacts:0,xp:[0,0],enemies:[{x:34,y:5,hp:1}],shot:{
    owner:1,expires:86,pos:xy(30,5),route:[31,32,33,34].map(x=>xy(x,5))}}
  advance(r,s,seats)
  advance(r,s,[])
  assert.equal(s.shot.pos.x,32)
  const b=JSON.parse(json(s)),expired=copy(b)
  expired.shot.expires=84
  for(let t=83;t<=95;t++){
    advance(r,b,seats);advance(r,s,seats);advance(r,expired,seats)
    assert.deepEqual(b,s)
    if(s.shot)assert.equal(s.shot.expires,86)
  }
  assert.deepEqual([s.impacts,s.xp,s.shot,s.clock],[1,[0,1],null,22])
  assert.deepEqual([expired.impacts,expired.xp,expired.shot],[0,[0,0],null])
})

test('live engine keeps existing quiet, autonomous and guest region clocks on reload',()=>{
  const w=fresh(),a=install(w,bundled)
  for(let i=0;i<12;i++)tick(w)
  assert.equal(a.clock,3)
  const h=w.heroes[1]
  Object.assign(h,{regionId:a.id,...bundled.link.entry})
  arrive(w,h)
  for(let i=0;i<12;i++)tick(w)
  assert.equal(a.clock,7)
  const v=decode(json(w))
  for(let i=0;i<12;i++)for(const state of [w,v])tick(state,{},new Map([[h.id,{}]]))
  assert.deepEqual(v,w)
  assert.equal(a.clock,19)
})

test('forked imports of the same world recover independently after interrupted page and root writes',()=>{
  const db=new Map(),w=fresh(),v=fresh()
  tick(w,{dx:1});tick(v,{dy:1})
  assert.equal(w.worldId,v.worldId)
  const a=openStore(db),b=openStore(db)
  assert.notEqual(a.instance,b.instance)
  const one=pack(w,{route:['α']}),two=pack(v,{route:['β']})
  assert.notDeepEqual(one,two)
  a.commit(one);b.commit(two)
  const set=db.set.bind(db)
  for(const [i,instance] of [a,b].entries())for(const cut of [0,1,2]){
    let writes=0
    db.set=(k,v)=>{if(writes++===cut)throw Error('quota');set(k,v)}
    assert.throws(()=>instance.commit(i?one:two),/quota/)
    db.set=set
    assert.deepEqual(openStore(db,a.instance).recover(),one)
    assert.deepEqual(openStore(db,b.instance).recover(),two)
  }
  const second=a.commit(two)
  a.compact()
  assert.deepEqual(a.recover(),two)
  db.delete(a.instance+'/'+second+'/route')
  assert.deepEqual(a.recover(),one)
  const bad=a.commit(two)
  db.set(a.instance+'/'+bad+'/world','bad')
  assert.deepEqual(a.recover(),one)
  assert.deepEqual(b.recover(),two)
  const corrupt=copy(two)
  corrupt.files[1].body='["λ"]'
  for(const invalid of [corrupt,{...two,files:two.files.slice(0,1)},{...two,files:[...two.files,two.files[0]]},{...two,world:'other'},pack(w,{x:'a'.repeat(512001)})])
    assert.throws(()=>a.commit(invalid))
  assert.deepEqual(unpack(a.recover()),w)
  assert.deepEqual(unpack(b.recover()),v)
})

const seat={schema,session:'room-A',world:'world-42',seat:2,kind:'region',area:r.id}
test('partial views isolate seats, accept equal ticks, reject reordering and resync after loss',()=>{
  const client={...seat,rev:0,tick:0,cells:new Map()}
  const first={...seat,base:null,rev:1,tick:10,cells:[[500500,3]]}
  assert.throws(()=>decode(json(first)))
  assert.equal(receive(client,first),'ok')
  const second={...first,base:1,rev:2,cells:[[500501,4]]}
  for(const bad of [{seat:1},{session:'room-B'},{world:'new'},{schema:'save'},{tick:9}])
    assert.equal(receive(client,{...second,...bad}),'stale')
  assert.equal(receive(client,second),'ok')
  assert.equal(client.cells.size,2)
  assert.equal(receive(client,first),'stale')
  const next={...second,rev:4,base:3}
  assert.equal(receive(client,next),'resync')
  const arena={...second,rev:3,base:2,kind:'arena',area:'wob.test:ring'}
  assert.equal(receive(client,arena),'resync')
  assert.equal(receive(client,{...arena,base:null,rev:4}),'ok')
  assert.equal(client.cells.size,1)
  assert.equal(receive(client,next),'stale')
  assert.throws(()=>receive(client,{...arena,base:4,rev:5,cells:[[3,5],[7,-1]]}))
  assert.equal(client.rev,4)
  assert.equal(client.cells.size,1)
})

test('host checks context, ownership, bounds and target before one spend across reconnect',()=>{
  const server={...seat,bounds:r,rev:9,tick:50,ack:6,pending:[],
    hero:{id:7,x:500,y:500,energy:8,skills:[{cost:4,reach:6,ready:50},{cost:3,reach:6,ready:51}]},
    targets:new Map([[3,{x:501,y:500,hp:2}],[4,{x:999,y:500,hp:1}],[5,{x:1000,y:500,hp:1}]])}
  const p={...seat,seq:7,base:9,actor:7,slot:0,target:3,x:501,y:500}
  for(const bad of [{schema:'wob-coop-2'},{seat:1},{base:8},{seq:8},{actor:6},{session:'other'},
    {area:'wob.other:vale'},{kind:'arena'},{x:500},{target:1},{target:4,x:999},{target:5,x:1000},{slot:1}]){
    const before=copy(server)
    assert.notEqual(cast(server,{...p,...bad}),'ok')
    assert.deepEqual(server,before)
  }
  assert.equal(cast(server,p),'ok')
  const resumed=copy(server)
  assert.equal(cast(resumed,p),'duplicate')
  assert.deepEqual([resumed.ack,resumed.rev,resumed.hero.energy,resumed.pending.length],[7,10,4,1])
})

test('stable names retain missing references and pin exact pack revisions',()=>{
  const records=['habitat','recipe','rune','creator'].map(kind=>({kind,id:'wob.sample:'+kind,pack:'wob.sample',version:3}))
  for(const version of [undefined,2,3,4]){
    const map=resolveRecords(records,new Map([['wob.sample',version]]))
    for(const rec of records)assert.deepEqual(map.get(rec.id),{...rec,available:version===3})
  }
  assert.throws(()=>resolveRecords([...records,records[0]],new Map()))
  for(const bad of [{version:1.1},{version:'3'},{pack:'wob.other'},{kind:'script'},{id:'wob.sample:bad:id'}])
    assert.throws(()=>resolveRecords([{...records[1],...bad}],new Map()))
})

test('measure two scoped resyncs and repeated checkpoint rotation with Unicode data',()=>{
  const db=new Map(),store=openStore(db),w=fresh(),t=performance.now()
  let snapshot
  for(let n=0;n<12;n++){
    tick(w)
    snapshot=pack(w,{edits:Array.from({length:n*100},(_,i)=>[i,'雪'])})
    store.commit(snapshot)
    store.compact()
    assert.deepEqual(store.recover(),snapshot)
  }
  assert.equal(db.size,6)
  const raw=json(snapshot),ms=+(performance.now()-t).toFixed(2)
  assert.ok(Buffer.byteLength(raw)>raw.length)
  console.log('Checkpoint prototype',json({ms,units:raw.length,bytes:Buffer.byteLength(raw),resident:db.size}))
  for(const split of [false,true]){
    const clients=[1,2].map(i=>({...seat,seat:i,tick:0,rev:0,cells:new Map()}))
    const sizes=[]
    for(let n=0;n<2;n++){
      const pair=[0,0],t=performance.now()
      for(const client of clients){
        const start=split&&client.seat===2?800:32
        const cells=Array.from({length:n?8:96*96},(_,i)=>[(start+Math.floor(i/96))*1000+start+i%96,(i+client.seat)%7])
        const raw=json({...seat,seat:client.seat,rev:n+1,base:n||null,tick:1,cells})
        pair[0]+=Buffer.byteLength(raw);pair[1]+=gzipSync(raw,{level:1}).length
        assert.equal(receive(client,JSON.parse(raw)),'ok')
      }
      sizes.push([...pair,+(performance.now()-t).toFixed(2)])
    }
    console.log('Paired views',split?'distant':'shared',json(sizes))
  }
})
