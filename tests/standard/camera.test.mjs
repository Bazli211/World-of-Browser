import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {camera,pick} from '../../src/camera.ts'
import {landscape} from '../../src/landscape.ts'

test('G3 rendered window respects partial pages, centering, identity and zoom',()=>{
  const js=readFileSync('Standard.html','utf8').split('<script>')[1].split('modules["app"]=')[0]
  const {frontier,regions,engine,world}=Function(js+'\nreturn modules')()
  const draft=frontier.prepareFrontier(1,1000,'Rowan',0,0)
  while(!draft.stage.slice()){}
  const w=draft.finish(),h=engine.player(w),r=w.regions[1],index=landscape(1)
  h.regionId=r.id
  const last=index.chunk(31,31)
  assert.deepEqual([last.width,last.height],[8,8])
  assert.equal(last.bytes[231],regions.tile(r,{x:999,y:999}).charCodeAt(0))
  assert.equal(last.bytes[232],0)
  const original=r[regions.reader],calls=[]
  r[regions.reader]=Object.assign((x,y)=>{
    assert.ok(x>=0&&y>=0&&x<1000&&y<1000)
    calls.push([x,y]);return original(x,y)
  },{ground:original.ground})
  const rect={left:6.75,top:12.25,width:390.5,height:310.25}
  function project(v,x,y){
    return pick(v,rect,{clientX:rect.left+(x-v.x+.5)*rect.width/v.cols,clientY:rect.top+(y-v.y+.5)*rect.height/v.rows})
  }
  let frames=0
  for(const n of [31,32,63,64,991,992,999])for(const mobile of [false,true])for(const z of [0,1,2]){
    const v=camera(r,{id:1,x:n,y:n},mobile,z)
    assert.deepEqual(project(v,n,n),{x:n,y:n})
    assert.equal(project(v,1000,n),undefined)
    assert.equal(project(v,n,1000),undefined)
    for(const ascii of [true,false]){
      const trace=[]
      const ctx=new Proxy({},{get:(_,k)=>(...p)=>{trace.push([k,...p])}})
      const surface={getContext:()=>ctx}
      calls.length=0;world.background(w,ascii,v,surface)
      assert.ok(surface.width<=720&&surface.height<=432)
      assert.ok(calls.length>=v.cols*v.rows&&calls.length<=2*v.cols*(v.rows+1))
      const first=JSON.stringify(trace);trace.length=0
      world.background(w,ascii,v,surface)
      assert.equal(JSON.stringify(trace)===first,true)
      frames++
    }
    const small=camera({id:'bar',width:8,height:5},{x:0,y:0,id:2},mobile,z,v)
    assert.equal(project(small,-1,2),undefined)
    assert.deepEqual(project(small,0,0),{x:0,y:0})
  }
  console.log('G3_BOUNDS',JSON.stringify({frames,offset:231}))
})
