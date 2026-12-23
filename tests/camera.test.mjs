import {test} from 'node:test'
import assert from 'node:assert/strict'
import pack from '../content/packs/reedwater.json' with {type:'json'}
import {camera,pick} from '../src/camera.ts'
import {install,createWorld,player,region,tick,switchHero} from '../src/engine.ts'
import {decode} from '../src/storage.ts'
import {tile,open,bundled} from '../src/regions.ts'
import {paint,background} from '../src/world.ts'
import {createHash} from 'node:crypto'

function fresh(seed=42){
  const w=createWorld(seed,'Arden',0,0)
  install(w,pack)
  return w
}
const xy=(x,y)=>({x,y})
const rect={width:653.625,height:392.175,left:17.375,top:61.25}
function at(v,x,y){
  return pick(v,rect,{clientX:rect.left+(x+.5-v.x)*rect.width/v.cols,clientY:rect.top+(y+.5-v.y)*rect.height/v.rows})
}
test('fractional scales invert everywhere, including bars, map limits and odd padding',()=>{
  const w=fresh()
  install(w,bundled)
  for(const r of [...w.regions,{width:18,height:12,id:'test.map:tiny'}])for(const compact of [true,false])for(const z of [0,1,2]){
    for(const x of [1,Math.floor(r.width/2),r.width-2])for(const y of [1,Math.floor(r.height/2),r.height-2]){
      const v=camera(r,{id:1,x,y},compact,z)
      assert.equal(v.x*16%1===0&&v.y*16%1===0,true)
      for(let j=Math.ceil(v.y);j<v.y+v.rows-.25;j++)for(let i=Math.ceil(v.x);i<v.x+v.cols-.25;i++){
        const p=at(v,i,j)
        const valid=i>=0&&i<r.width&&j>=0&&j<r.height
        assert.deepEqual(p,valid?xy(i,j):undefined)
      }
      assert.deepEqual(at(v,x,y),xy(x,y))
      assert.equal(at(v,v.x-1,y),undefined)
      assert.equal(at(v,x,v.y+v.rows),undefined)
    }
  }
  const v=camera(pack.region,{id:1,x:40,y:25},false,0)
  assert.equal(camera(pack.region,{id:1,x:42,y:25},false,0,v).x,v.x)
  assert.equal(camera(pack.region,{id:1,x:43,y:25},false,0,v).x,v.x+1)
  assert.equal(camera(pack.region,{id:2,x:42,y:25},false,0,v).x,v.x+2)
  const r=w.regions[1]
  for(const x of [0,79])for(const y of [0,47]){
    const a=x?78:1,b=y?46:1,f=camera(r,{id:1,x:a,y:b},true,1)
    assert.ok(!open(r,at(f,x,y)))
    assert.ok(open(r,at(f,a,b)))
  }
})

test('a fresh traveller crosses Reedwater and hunts autonomously with the player idle',()=>{
  for(const seed of [7,21,42]){
    const w=fresh(seed),h=player(w)
    // Make the existing Ember map a downstream destination for this route test.
    // No forced journey, AI change, teleport or control after retirement.
    const through=structuredClone(bundled)
    through.requires[pack.id]=pack.version
    through.link.from=pack.region.id
    through.link.exit=xy(76,24)
    install(w,through)
    switchHero(w,{name:'Kara',race:0,affinity:1},'auto')
    let east=false,bridge=false,kill=false
    for(let i=0;i<12000;i++){
      const prev=h.kills
      tick(w)
      if(h.regionId!==pack.region.id)continue
      bridge||=tile(w.regions[1],h)==='='
      east||=h.x>65
      kill||=h.kills>prev
    }
    assert.ok(east&&bridge&&kill&&h.exploration.recent.includes(bundled.region.id)&&h.visits>1,'autonomous route seed '+seed)
    assert.equal(player(w).kills,0)
    console.log('Reedwater traveller',seed,h.level,h.kills,h.visits)
  }
})

test('same commands and replay with different terrain caches, zoom, frame cadence and render modes',t=>{
  const original=globalThis.document
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  const draws=[]
  function context(){
    const canvas={}
    const c=new Proxy({canvas,drawImage(...args){draws.push(args)},createRadialGradient:()=>({addColorStop(){}})},
      {get:(o,k)=>o[k]??(()=>{})})
    canvas.getContext=()=>c
    return c
  }
  globalThis.document={createElement:()=>context().canvas}
  const a=fresh()
  let b=decode(JSON.stringify(a)),v,seen=false,bridge=false
  const layers=new Map(),c=context()
  for(let i=0;i<200;i++){
    const input=i<12?{travel:pack.region.id}:{goal:xy(76,24),attack:true}
    tick(a,input);tick(b,input)
    const r=region(b),h=player(b)
    if(r.id===pack.region.id&&tile(r,h)==='=')bridge=true
    if(i%2||i%7===0){
      const ascii=i%3===0,key=r.id+ascii
      if(!layers.has(key))layers.set(key,background(b,ascii))
      v=camera(r,h,i%5===0,i%3,v)
      Object.assign(c.canvas,{width:v.cols*16,height:v.rows*16})
      paint(c,layers.get(key),b,v,ascii,i*100,[],input.goal)
      const [layer,x,y,width,height]=draws.at(-1)
      assert.ok(x>=0&&y>=0&&width<=c.canvas.width&&height<=c.canvas.height)
      assert.ok(x+width<=layer.width&&y+height<=layer.height)
      seen||=x>512
      assert.deepEqual(at(v,h.x,h.y),xy(h.x,h.y))
    }
    if([18,75,96,145].includes(i)){b=decode(JSON.stringify(b));v=undefined;layers.clear()}
    assert.deepEqual(b,a)
  }
  assert.ok(seen&&bridge&&player(a).kills>0&&player(a).x===76)
  console.log('Camera replay',createHash('sha256').update(JSON.stringify(a)).digest('hex'))
})
