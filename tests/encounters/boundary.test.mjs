import test from 'node:test'
import assert from 'node:assert/strict'
import {prepareGround} from '../../src/ground.ts'
import {routes} from '../../src/routes.ts'
import {dist,reader,open,occupant} from '../../src/regions.ts'
import {steer} from '../../src/steering.ts'

// The adjacent tile and its next step are free. A beast farther inside
// the new page seals the upper corridor. The lower entrance still works.
function fork(turn,detour=true){
  function tile(x,y){
    for(let i=0;i<turn;i++)[x,y]=[63-y,x]
    return {x,y}
  }
  const pages=Array.from({length:4},()=>new Uint8Array(1024).fill(35))
  const source=(x,y)=>pages[y*2+x]
  const cell=(x,y)=>source(x>>5,y>>5)
  const at=(x,y)=>(y&31)*32+(x&31)
  const read=(x,y)=>String.fromCharCode(cell(x,y)[at(x,y)])
  function carve(p){cell(p.x,p.y)[at(p.x,p.y)]=46}
  for(let x=29;x<=45;x++)carve(tile(x,10))
  if(detour){
    for(let x=31;x<=38;x++)carve(tile(x,12))
    for(const x of [31,38])carve(tile(x,11))
  }
  const h={...tile(31,10),level:2,move:0},goal=tile(45,10)
  const b={...tile(34,10),spawn:0}
  const r={id:'test:fork',width:64,height:64,version:1,seed:1,beasts:[b],ranges:[],[reader]:read}
  const router=routes(64,64,source)
  const index=prepareGround(r,1,h,[goal],source,read,'sparse',undefined,router.observe)
  while(!index.slice()){}
  read.ground=Object.assign(index,{router})
  function next(){
    const input={goal,attack:false}
    const pick=steer({tick:1},r,h,input)
    assert.deepEqual(steer({tick:1},r,h,{goal,attack:true}),{...pick,attack:true})
    if(!pick.dx&&!pick.dy)return
    const p={x:h.x+pick.dx,y:h.y+pick.dy}
    assert.equal(Math.abs(pick.dx)+Math.abs(pick.dy),1)
    assert(open(r,p)&&!occupant(r,p))
    return p
  }
  return {next,tile,h,b,goal,router}
}

for(let turn=0;turn<4;turn++){
  test('Choose a viable page entrance, rotation '+turn,()=>{
    const {next,tile,h,b,goal,router}=fork(turn)
    assert.deepEqual(next(),tile(31,11))
    b.spawn=100
    assert.deepEqual(next(),tile(32,10))
    b.spawn=0
    const seen=new Set()
    for(let i=0;i<24&&dist(h,goal);i++){
      const p=next()
      router.evict()
      assert.deepEqual(next(),p)
      assert(p&&!seen.has(p.x+64*p.y))
      seen.add(p.x+64*p.y)
      Object.assign(h,p)
    }
    assert.equal(dist(h,goal),0)
    assert.equal(router.revision,0)
    assert(!router.restricted)
  })
}

test('A live blockade with no alternative stops at the entrance until clear',()=>{
  const {next,tile,b}=fork(0,false)
  assert.equal(next(),undefined)
  b.spawn=100
  assert.deepEqual(next(),tile(32,10))
})

test('A distant pass blocker cannot veto every entrance on the way home',async()=>{
  const {run}=await import('./transitions.mjs')
  const {modules}=await import('./stops.mjs')
  const result=await run(await modules(),311,20)
  assert(result.ok,JSON.stringify(result))
})
