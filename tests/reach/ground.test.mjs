import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {plan,page,cell} from '../../tools/f05c/region.mjs'
import {prepare,finish,shapes,fromRows} from './fixtures.mjs'
import known from './frozen/observations.json' with {type:'json'}
import original from './frozen/components.json' with {type:'json'}

// Offline oracle only. Compare the canonical minimum of every island, including
// islands outside playable land. No seam decisions or labelling code shared.
export function oracle(p){
  const n=p.width,ids=new Int32Array(n*n).fill(-2),q=new Uint32Array(n*n)
  for(let i=0;i<ids.length;i++)if('#~O'.includes(cell(p,i%n,Math.floor(i/n))))ids[i]=-1
  for(let start=0;start<ids.length;start++)if(ids[start]===-2){
    let head=0,tail=0
    const offer=i=>{if(ids[i]===-2){ids[i]=start;q[tail++]=i}}
    offer(start)
    while(head<tail){
      const i=q[head++]
      if(i%n)offer(i-1)
      if(i%n<n-1)offer(i+1)
      offer(i-n);offer(i+n)
    }
  }
  return ids
}
test('all components match cardinal oracle across map orders, sizes and holdouts',()=>{
  let cells=0,sites=0
  for(const seed of [7,21,42,31,47,83])for(const n of [64,256,1000]){
    const p=plan(seed,n),expected=oracle(p),m=Math.ceil(n/32)**2
    const ids=Array.from({length:m},(_,i)=>i)
    const frozen=original.find(a=>a.seed===seed&&a.n===n)
    const orders=[ids,ids.toReversed(),ids.toSorted((a,b)=>a*173%m-b*173%m)]
    for(const [index,order] of orders.entries()){
      const g=finish(prepare(p,['sparse','mask','local'][index],order))
      const mask=new Uint8Array(Math.ceil(n*n/8))
      // Page order keeps the local-label variant's one-page cache hot.
      for(const id of ids)for(let k=0;k<1024;k++){
        const x=id%Math.ceil(n/32)*32+k%32,y=Math.floor(id/Math.ceil(n/32))*32+(k>>5)
        if(x>=n||y>=n)continue
        const i=y*n+x,actual=g.component({x,y})
        if(actual!==expected[i])assert.fail(JSON.stringify({seed,n,index,x,y,actual,expected:expected[i]}))
        if(actual===expected[8*n+1])mask[i>>>3]|=1<<(i%8)
        cells++
      }
      assert.equal(g.component({x:n,y:1}),-1)
      assert.equal(g.component({x:1,y:n}),-1)
      if(frozen){
        assert.equal(g.stats.groups,frozen.localComponents)
        assert.equal(g.stats.excluded,frozen.excluded)
        assert.equal(createHash('sha256').update(mask).digest('hex'),frozen.maskHash)
      }
      for(const [,x,y] of p.sites){assert.ok(g.same({x,y}));sites++}
      if(n===1000)for(const q of known.cells.find(c=>c.seed===seed)?.cases??[])assert.ok(!g.same(q))
    }
  }
  console.log({cells,sites})
  assert.equal(cells,19253376)
})
test('dead ends, seam detour, diagonal corners, row wrap and enclosed open pairs',()=>{
  for(const mode of ['sparse','mask','local']){
    const rows=shapes(),g=fromRows(rows,undefined,[],1,mode)
    for(const [x,y] of [[2,9],[32,8],[31,14]])assert.ok(g.same({x,y}))
    for(const [x,y] of [[6,4],[31,4],[33,15]])assert.ok(!g.same({x,y}))
    for(const x of [6,31])assert.ok(g.same({x,y:4},{x:x+1,y:4}))
    assert.ok(!g.same({x:66,y:20},{x:0,y:21}))
    rows[13][32]='#'
    const next=fromRows(rows,undefined,[],2,mode)
    assert.notEqual(g.key,next.key)
    assert.ok(!next.same({x:31,y:14}))
    g.invalidate()
    assert.throws(()=>g.same({x:1,y:8}),/unavailable/)
    assert.throws(()=>fromRows(rows,undefined,[{x:31,y:14}]),/required/)
  }
})
test('one page per slice, incomplete seam never becomes a negative answer',()=>{
  const p=plan(7,64)
  let missing=true,requests=0
  const g=prepare(p,'sparse',undefined,undefined,(x,y)=>{
    requests++
    if(missing&&x===1)return
    return page(p,x,y)
  })
  assert.ok(!g.slice()&&!g.slice())
  assert.equal(requests,2)
  assert.equal(g.progress.completed,1)
  assert.throws(()=>g.same({x:1,y:8}),/unavailable/)
  missing=false
  finish(g)
  assert.equal(requests,9)
  assert.ok(g.same({x:1,y:8}))
})
