import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {landscape} from '../../src/landscape.ts'
import {prepareGround} from '../../src/ground.ts'
import {data} from '../../src/regions.ts'
import {address,contentId,resolveRecords} from '../../tools/geography.mjs'

test('reject incompatible plans and coordinates before aliasing clipped page padding',()=>{
  for(const args of [[-1],[2**32],[7.2],[7,127],[7,200,1001],[7,200,200,'bad'],
    [7,200,200,'test.map',1],[7,200,200,'test.map',3]])assert.throws(()=>landscape(...args))
  const p=landscape(21)
  assert.equal(p.read(999,999),'#')
  assert.equal(p.page(31,31)[7*32+7],35)
  assert.equal(p.page(31,31)[7*32+8],0)
  for(const i of [-1,NaN,1.5,1000,'2',2**32]){
    assert.throws(()=>p.read(i,1))
    assert.throws(()=>p.read(1,i))
  }
  for(const i of [-1,NaN,1.5,32,'2',2**32]){
    assert.throws(()=>p.chunk(i,0))
    assert.throws(()=>p.page(0,i))
  }
  const page=p.page(3,4)
  for(const other of [landscape(22),landscape(21,1000,1000,'test.map')])assert.notDeepEqual(other.page(3,4),page)
  page.fill(0)
  assert.notDeepEqual(p.page(3,4),page)
  assert.throws(()=>{p.sites[0].x=8})
  assert.throws(()=>p.habitats[0].links.push('extra'))
})

// Offline oracle only. Reassemble the canonical pages, then walk every group
// from its first row-major cell without using the engine's traversal helpers.
function oracle(bytes,width){
  const queue=new Int32Array(bytes.length),groups=new Int32Array(bytes.length).fill(-1)
  const open=i=>[46,44,58,61].includes(bytes[i])
  let count=0
  for(let i=0;i<bytes.length;i++){
    if(!open(i)||groups[i]!==-1)continue
    count++
    let end=0
    function visit(k){
      if(groups[k]===-1&&open(k)){
        queue[end++]=k
        groups[k]=i
      }
    }
    visit(i)
    for(let j=0;j<end;j++){
      const k=queue[j]
      if(k%width)visit(k-1)
      if(k%width!==width-1)visit(k+1)
      if(k>=width)visit(k-width)
      if(k+width<bytes.length)visit(k+width)
    }
  }
  return {groups,count,open}
}

function inspect(p){
  const {width:w,height:h,seed,entry,sites,habitats}=p
  const cols=Math.ceil(w/32),rows=Math.ceil(h/32)
  const ids=Array.from({length:cols*rows},(_,i)=>i)
  const chunks=ids.map(i=>p.chunk(i%cols,Math.floor(i/cols)))
  const bytes=new Uint8Array(w*h),owners=[]
  let seams=0
  for(const c of chunks){
    const {cx,cy,width,height}=c
    assert.deepEqual([width,height],[Math.min(32,w-32*cx),Math.min(32,h-32*cy)])
    for(const name of c.owners){
      const s=sites.find(s=>s.id===name),a=address(p,s.x,s.y)
      assert.deepEqual([a.cx,a.cy],[cx,cy])
      owners.push(name)
    }
    for(let k=0;k<1024;k++){
      const u=k%32,v=k>>5,x=cx*32+u,y=cy*32+v
      if(x>=w||y>=h){assert.equal(c.bytes[k],0);continue}
      const b=c.bytes[k]
      if(![46,44,58,61,35,79,126].includes(b)||p.read(x,y).charCodeAt(0)!==b)assert.fail('Tile '+[x,y])
      bytes[y*w+x]=b
    }
  }
  assert.deepEqual(owners.sort(),sites.map(s=>s.id).sort())
  assert.equal(new Set(owners).size,sites.length)
  assert.equal(new Set(sites.map(s=>s.y*w+s.x)).size,sites.length)
  const {groups,count,open}=oracle(bytes,w)
  // Compare both faces against the actual neighboring tiles, including high
  // mask bits, map edges and unused rows of a clipped page.
  for(const {cx,cy,width,height,edges} of chunks){
    const start=cy*32*w+cx*32
    function mask(i,length,stride,d){
      let bits=0
      for(let j=0;j<length;j++,i+=stride)if(open(i)&&open(i+d))bits+=2**j
      return bits
    }
    assert.deepEqual(edges,{
      north:cy?mask(start,width,1,-w):0,
      south:cy+1<rows?mask(start+(height-1)*w,width,1,w):0,
      west:cx?mask(start,height,w,-1):0,
      east:cx+1<cols?mask(start+width-1,height,w,1):0
    })
    seams+=Number(cx>0)+Number(cy>0)
  }
  const group=groups[entry.y*w+entry.x]
  assert.ok(group>=0)
  assert.equal(sites.length,17)
  for(const s of sites){
    assert.ok(contentId(s.id))
    assert.equal(groups[s.y*w+s.x],group,s.name)
    if(s.kind==='bridge'||s.kind==='pass'){
      const glyph=s.kind==='bridge'?'=':':'
      for(let x=s.x-1;x<=s.x+1;x++)assert.equal(p.read(x,s.y),glyph)
      for(const y of [s.y-1,s.y+1])assert.equal(p.read(s.x,y),s.kind==='bridge'?'~':'#')
    }
  }
  const records=resolveRecords(habitats.map(({id,pack,kind,version})=>({id,pack,kind,version})),
    new Map([[habitats[0].pack,1]]))
  let spawnCells=0
  for(const s of habitats){
    assert.ok(records.get(s.id).available&&s.links.every(id=>records.has(id)&&id!==s.id))
    assert.ok(s.species.length&&s.species.every(id=>data.beasts.some(b=>b.id===id)))
    assert.ok(s.capacity>0&&s.capacity<=(2*s.radius+1)**2&&s.foodPressure>0&&s.recovery>0)
    for(let x=s.x-s.radius;x<=s.x+s.radius;x++)for(let y=s.y-s.radius;y<=s.y+s.radius;y++){
      assert.equal(groups[y*w+x],group)
      assert.equal(p.read(x,y),',')
      spawnCells++
    }
  }
  const shuffled=ids.slice()
  let rng=seed
  for(let i=ids.length-1;i>0;i--){
    rng=(Math.imul(rng,1664525)+1013904223)>>>0
    const j=rng%(i+1)
    ;[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]
  }
  const timings=[]
  let retained=0
  for(const order of [ids,ids.toReversed(),shuffled]){
    const q=landscape(seed,w,h)
    assert.deepEqual(q.sites,sites)
    assert.deepEqual(q.habitats,habitats)
    for(const i of order)assert.deepEqual(q.chunk(i%cols,Math.floor(i/cols)),chunks[i])
    const start=performance.now()
    const g=prepareGround(q,q.revision,q.entry,q.sites,q.page,q.read,'sparse',order)
    for(let i=0;i<2*ids.length;i++)g.slice()
    timings.push(Math.round(performance.now()-start))
    assert.ok(g.ready)
    retained=g.stats.retainedBuffers
    for(let i=0;i<groups.length;i++){
      const x=i%w,y=Math.floor(i/w)
      if(g.component({x,y})!==groups[i])assert.fail('Component '+[seed,x,y])
    }
  }
  const sha256=createHash('sha256').update(bytes).digest('hex')
  return {seed,w,h,sha256,orders:3,tiles:w*h*3,seams,sites:sites.length,spawnCells,
    groups:count,chunks:ids.length,planBuffers:p.planBuffers,retained,timings}
}
const cases=[...[7,21,42,31,47,83].map(seed=>[seed,1000,1000]),[0,128,128],
  [0xffffffff,129,997],[28,999,135],[1,287,513],[9,256,160]]
for(const args of cases)test('basin '+args.join(' / '),()=>{
  const result=inspect(landscape(...args))
  if(args[0]===21)assert.equal(result.sha256,'bb6a271a36ed2f929034f9d17fa333682821ea48c73a954bc32f6588fc77898b')
  console.log('BASIN '+JSON.stringify(result))
})
