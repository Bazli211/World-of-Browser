import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,tick} from '../../src/engine.ts'
import {arrive} from '../../src/exploration.ts'
import {stagePack,decode} from '../../src/storage.ts'
import {stageRegion} from '../../src/generated.ts'
import {ground,landing,live,occupant,reader} from '../../src/regions.ts'
import moon from '../../content/packs/moonrise.json' with {type:'json'}
import ember from '../../content/packs/ember.json' with {type:'json'}

const lair={x:22,y:5}
function world(seed=21){
  const w=stagePack(stagePack(createWorld(seed,'Ira',0,3),ember),moon)
  for(const h of w.heroes.slice(1))h.mode='dormant'
  return w
}
function load(w,initial,rows=w.regions[0].terrain,read=(x,y)=>rows[y][x]){
  const old=w.regions[0]
  const d=stageRegion(w,old,{seed:old.seed,version:1,revision:1,
    width:old.width,height:old.height,entry:{x:5,y:10},sites:[],read,
    page:(cx,cy)=>Uint8Array.from({length:1024},(_,i)=>rows[cy*32+(i>>5)]?.charCodeAt(cx*32+i%32)||0)
  },initial)
  while(!d.slice()){}
  return d.commit()
}
function kill(seed,mode){
  const w=world(seed),h=w.heroes[0],boss=w.regions[0].beasts[16]
  Object.assign(h,{x:20,y:5})
  boss.hp=1
  const blocker=occupant(w.regions[0],{x:21,y:5}),hp=blocker?.hp
  tick(w,{prey:16,attack:true})
  if(w.regions[0].bolts[0]?.target!==16){
    assert.ok(blocker&&blocker.hp<hp)
    assert.deepEqual([boss.hp,boss.spawn,h.mastery],[1,0,1])
    return
  }
  if(mode!=='authored')load(w,mode==='rebuild')
  tick(w)
  assert.equal(boss.spawn,602)
  return w
}
function returned(r){
  const boss=r.beasts[16]
  assert.deepEqual([r.clock,boss.hp,boss.spawn,boss.x,boss.y],[602,180,0,22,5])
  assert.deepEqual(live(r,lair).map(b=>b.id),[16])
  assert.equal(occupant(r,lair),boss)
}
for(const [mode,seeds] of [['authored',[4,46]],['retain',[13]],['rebuild',[28,55]]]){
  test('Howler returns alone at local clock 602, '+mode,()=>{
    const valid=[],overlaps=[]
    for(let seed=1;seed<=64;seed++){
      const w=kill(seed,mode)
      if(!w)continue
      valid.push(seed)
      const r=w.regions[0],boss=r.beasts[16]
      while(r.clock<601)tick(w)
      assert.deepEqual([boss.hp,boss.spawn],[0,602])
      tick(w)
      if(occupant(r,lair,boss))overlaps.push(seed)
      else returned(r)
    }
    console.log('Howler',mode,{kills:valid.length,overlaps})
    assert.deepEqual(overlaps,[])
    assert.deepEqual(Array.from({length:64},(_,i)=>i+1).filter(s=>!valid.includes(s)),[29,37])
    for(const seed of seeds)assert.ok(valid.includes(seed))
  })
}

test('seed 28, walk back from camp and shoot the newly returned Howler',()=>{
  const w=kill(28,'rebuild'),r=w.regions[0],h=w.heroes[0],other=r.beasts[1]
  while(w.tick<532)tick(w)
  assert.deepEqual([h.x,h.y],[5,10])
  for(let i=0;i<21;i++){
    tick(w,i<16?{dx:1}:{dy:-1})
    tick(w);tick(w)
  }
  while(w.tick<601)tick(w)
  assert.equal(occupant(r,lair),other)
  tick(w)
  assert.deepEqual([h.x,h.y],[21,5])
  const hp=other.hp
  const hits=tick(w,{prey:16,attack:true}).filter(f=>f.kind==='hit')
  assert.deepEqual([hits.length,r.beasts[16].hp,hp-other.hp,h.kills,h.mastery],[1,168,0,1,2])
  assert.equal(occupant(r,r.beasts[16],r.beasts[16]),undefined)
})

test('new boss installations make room without rerolling a creature or changing the source',()=>{
  for(const seed of [20,35]){
    const original=stagePack(createWorld(seed,'Ira',0,3),ember),old=original.regions[0]
    const before=JSON.stringify(original),visitor=occupant(old,lair)
    assert.ok(visitor)
    const installed=stagePack(original,moon),r=installed.regions[0],b=r.beasts[visitor.id]
    assert.equal(JSON.stringify(original),before)
    assert.equal(occupant(r,lair),r.beasts[16])
    assert.ok(landing(r,b))
    assert.equal(occupant(r,b,b),undefined)
    assert.deepEqual({...b,...lair},visitor)
    assert.equal(r.rng,old.rng)
    assert.deepEqual(decode(JSON.stringify(installed)),installed)
  }
})

// Only (22,5) connects the left and right halves of this fixture.
function corridor(fault=()=>false){
  const w=world(),old=w.regions[0]
  const rows=old.terrain.map((row,y)=>Array.from(row,(_,x)=>
    !x||!y||x===old.width-1||y===old.height-1||x===22&&y!==5?'#':'.').join(''))
  const r=load(w,true,rows,(x,y)=>fault(x,y)?undefined:rows[y][x])
  for(const b of r.beasts)Object.assign(b,{hp:0,spawn:900,move:900,strike:900})
  const [b,c]=r.beasts,boss=r.beasts[16]
  Object.assign(b,{...lair,spawn:0,hp:24,rooted:80,chilled:60})
  boss.spawn=1
  return {w,r,b,c,boss,h:w.heroes[0]}
}
test('the empty lair remains a walkable bottleneck, including for a roaming creature',()=>{
  const {w,r,b,boss,h}=corridor()
  Object.assign(h,{x:25,y:5})
  Object.assign(b,{x:21,move:0,rooted:0,chilled:0})
  boss.spawn=200
  tick(w)
  assert.equal(occupant(r,lair),b)
  while(r.clock<30&&b.x===22)tick(w)
  assert.equal(b.x,23)
  assert.equal(ground(r).same({x:21,y:5},{x:23,y:5}),true)
})
test('a blocked exit, live heroes, multiple occupants and a pending shot leave a deterministic exit',()=>{
  const {w,r,b,c,boss,h}=corridor()
  Object.assign(h,{x:21,y:5})
  Object.assign(c,{...lair,hp:24,spawn:0})
  Object.assign(r.beasts[2],{x:23,y:5,hp:24,spawn:0})
  r.bolts.push({path:[{x:26,y:5},{x:25,y:5},{x:24,y:5}],origin:{x:27,y:5},owner:1,target:2})
  const rng=r.rng
  tick(w)
  assert.equal(occupant(r,lair),boss)
  assert.equal(occupant(r,lair,boss),undefined)
  for(const a of [b,c]){
    assert.equal(occupant(r,a,a),undefined)
    assert.ok(landing(r,a))
    assert.ok(![h,...r.bolts[0].path].some(p=>p.x===a.x&&p.y===a.y))
  }
  assert.deepEqual([b.hp,b.rooted,b.chilled,c.hp,r.rng],[24,80,60,24,rng])
  assert.deepEqual([r.beasts[2].x,r.beasts[2].y],[23,5])
})
test('ordinary approach through the corridor still intercepts an earlier shot tile',()=>{
  const {w,r,b,boss,h}=corridor()
  tick(w)
  Object.assign(b,{x:21,y:5})
  Object.assign(h,{x:20,y:5})
  tick(w,{attack:true,prey:16})
  assert.deepEqual([b.hp,boss.hp,h.mastery,r.bolts.length],[12,180,1,0])
  assert.equal(occupant(r,lair),boss)
})
test('Air cannot stack a creature with the boss, but still hits once in both directions',()=>{
  for(const target of [0,16]){
    const {w,r,b,boss,h}=corridor()
    tick(w)
    Object.assign(b,{x:target?23:21,y:5})
    Object.assign(h,{x:target?21:20,y:5})
    tick(w,{prey:target,attack:true})
    assert.deepEqual([b.x,boss.x,b.hp,boss.hp,h.mastery],[target?23:21,22,target?24:12,target?168:180,1])
  }
})
test('missing terrain at separation rolls back the shot, both clocks and identities before retry',()=>{
  let fail=false
  const {w,r,b,c,boss,h}=corridor((x,y)=>fail&&x===23&&y===5)
  Object.assign(h,{x:10,y:5})
  Object.assign(c,{x:11,y:5,hp:1,spawn:0})
  const snapshot=JSON.stringify(w),view=r[reader],index=ground(r)
  const reference=JSON.parse(snapshot)
  reference.regions[0][reader]=view
  const cmd={attack:true,prey:1},fx=tick(reference,cmd)
  fail=true
  assert.throws(()=>tick(w,cmd),/unavailable terrain/)
  assert.equal(JSON.stringify(w),snapshot)
  assert.equal(ground(r),index)
  assert.equal(r.beasts[0],b)
  assert.equal(r.beasts[16],boss)
  fail=false
  assert.deepEqual(tick(w,cmd),fx)
  assert.equal(JSON.stringify(w),JSON.stringify(reference))
  assert.deepEqual([h.kills,h.mastery,boss.hp,b.x,b.y],[1,1,180,23,5])
})
test('offscreen respawn and authored reload separate the same visitor at the same deadline',()=>{
  const w=world(),r=w.regions[0]
  for(const h of w.heroes){
    if(!h.owned)h.mode='auto'
    Object.assign(h,{regionId:ember.region.id,...ember.link.entry})
    arrive(w,h)
  }
  Object.assign(r.beasts[16],{spawn:1,hp:0})
  Object.assign(r.beasts[0],lair)
  const copy=decode(JSON.stringify(w))
  for(let i=1;i<=4;i++){
    assert.deepEqual(tick(w),tick(copy))
    assert.equal(JSON.stringify(w),JSON.stringify(copy))
    if(i<4)assert.equal(r.beasts[16].spawn,1)
  }
  assert.deepEqual([r.clock,r.beasts[16].spawn,occupant(r,lair).id],[1,0,16])
  assert.deepEqual(decode(JSON.stringify(w)),w)
})

test('a full corridor holds the original deadline and moves nobody until both visitors fit',()=>{
  const map=structuredClone(ember),addon=structuredClone(moon)
  Object.assign(map.region,{width:14,height:9,layout:Array(9).fill('#'.repeat(14)),capacity:4,
    camps:[{x:1,y:4},{x:12,y:4}]})
  map.region.layout[4]='#............#'
  map.link.entry={x:4,y:4}
  addon.requires[map.id]=1
  Object.assign(addon.bosses[0],{region:map.region.id,x:6,y:4})
  const w=stagePack(stagePack(createWorld(10,'Ira',0,3),map),addon)
  const r=w.regions[1],[a,b,,,boss]=r.beasts
  for(const [i,m] of r.beasts.entries())Object.assign(m,{x:[6,6,7,8,6][i],move:90,strike:90})
  Object.assign(boss,{hp:0,spawn:1})
  for(const [i,h] of w.heroes.entries()){
    Object.assign(h,{regionId:r.id,x:[3,5,9][i],y:4})
    arrive(w,h)
  }
  const guests=new Map([[2,{}],[3,{}]])
  tick(w,{},guests)
  assert.deepEqual([a.x,b.x,boss.hp,boss.spawn],[6,6,0,1])
  const saved=decode(JSON.stringify(w))
  assert.deepEqual(tick(w,{dx:-1},guests),tick(saved,{dx:-1},guests))
  assert.deepEqual(w,saved)
  assert.deepEqual([a.x,b.x,boss.x,boss.hp,boss.spawn],[3,10,6,180,0])
})
test('a paid shot resolves before the monster phase and before a conflicting pack install',()=>{
  const source=stagePack(createWorld(20,'Ira',0,3),ember),area=source.regions[0]
  const target=occupant(area,lair)
  area.bolts.push({owner:1,target:target.id,path:[lair],origin:{x:21,y:5}})
  const raw=JSON.stringify(source)
  assert.throws(()=>stagePack(source,moon),/shot/)
  assert.equal(JSON.stringify(source),raw)
  tick(source)
  assert.equal(source.heroes[0].mastery,1)
  assert.equal(occupant(stagePack(source,moon).regions[0],lair).id,16)

  const {w,r,b,boss,h}=corridor()
  Object.assign(h,{x:21,y:5})
  const fx=tick(w,{prey:0,attack:true})
  assert.deepEqual([fx.filter(f=>f.kind==='hit').length,b.hp,b.x,boss.hp,h.mastery],[1,12,23,180,1])
})
test('Air can enter an empty lair and a lethal landing keeps its original hit and reward',()=>{
  for(const lethal of [false,true]){
    const {w,r,b,boss,h}=corridor()
    boss.spawn=2
    Object.assign(h,{x:20,y:5})
    Object.assign(b,{x:21,hp:lethal?1:24})
    if(lethal)Object.assign(boss,{spawn:0,hp:180})
    const fx=tick(w,{attack:true,prey:0})
    assert.deepEqual(fx.filter(f=>f.kind==='hit').map(f=>[f.x,f.y]),[[22,5]])
    assert.deepEqual([b.x,b.y,b.hp,h.kills,h.mastery],[22,5,lethal?0:12,Number(lethal),1])
    tick(w)
    assert.deepEqual(live(r,lair).map(b=>b.id),[16])
  }
})

test('successive arrivals keep other lairs clear and preserve the visiting boss',()=>{
  const add=structuredClone(moon)
  add.bosses.push({...add.bosses[0],id:'wob.moonrise:stag',name:'Dusk Stag',x:23,y:5})
  const w=stagePack(createWorld(21,'Ira',0,3),add),r=w.regions[0]
  const [boss,visitor]=r.beasts.slice(16)
  for(const b of r.beasts.slice(0,16))Object.assign(b,{hp:0,spawn:30})
  Object.assign(boss,{hp:0,spawn:1})
  Object.assign(visitor,{...lair,hp:71,move:80,strike:80,burned:7,source:1})
  const before={...visitor}
  tick(w)
  assert.equal(occupant(r,lair),boss)
  assert.equal(occupant(r,visitor),visitor)
  assert.equal(occupant(r,add.bosses[1]),undefined)
  assert.deepEqual({...visitor,...lair},before)
  assert.equal(r.beasts[17],visitor)
})
