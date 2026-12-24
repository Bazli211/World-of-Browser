import assert from 'node:assert/strict'
import test from 'node:test'
import {Room} from '../../host/large/room.mjs'
import {frontier} from '../../host/large/world.mjs'
import {project} from '../../host/large/view.mjs'
import {cellAt,visible,fit} from '../../host/large/pages.mjs'
import {checkLocal} from './oracle.mjs'
import {command} from '../../src/engine.ts'
import {tile} from '../../src/regions.ts'
import {editSurface} from '../../src/persistence/surface.ts'
import {camera,pick} from '../../src/camera.ts'
test('F2 exact pages and six cameras, including stride 231 and sparse changes',()=>{
  const w=frontier(),room=new Room(w),s=room.seats[1],r=w.regions[1],h=w.heroes[3]
  h.regionId=r.id
  const edges=[0,31,32,79,80,500,501,991,992,999]
  for(const x of edges)for(const y of edges){
    Object.assign(h,{x,y})
    const v=project(room,s)
    checkLocal(w,h.id,v.entities)
    assert(Object.keys(v.pages).length<=9)
    for(const mobile of [false,true])for(const z of [0,1,2]){
      const f=fit(camera(v.area,h,mobile,z),h)
      for(const i of [0,f.cols-1])for(const j of [0,f.rows-1]){
        const p=pick(f,{left:0,top:0,width:f.cols,height:f.rows},{clientX:i+.5,clientY:j+.5})
        if(p&&visible(r,h,p))assert.equal(cellAt(v,p.x,p.y),tile(r,p))
        else if(p)assert.equal(cellAt(v,p.x,p.y),undefined)
      }
    }
    assert.equal(cellAt(v,x,y),tile(r,h))
  }
  assert.equal(project(room,s).pages['31,31'].cells[231],tile(r,h))
  for(const x of [-1,999.1,1000,1023,2**32])assert(!visible(r,h,{x,y:999}))
  Object.assign(h,{x:500,y:500})
  const prior=project(room,s)
  for(let x=500;x<520;x++)if(tile(r,{x,y:500})==='.'){
    editSurface(w,r,[{x,y:500,tile:':'}])
    assert.equal(cellAt(prior,x,500),'.')
    assert.equal(cellAt(project(room,s),x,500),':')
    return
  }
  assert.fail('missing surface fixture')
})
test('F2 remote private data cannot alter a local packet and an arena clears the map',()=>{
  const w=frontier(21,128),room=new Room(w),[a,b]=room.seats,h=w.heroes[3]
  h.regionId=w.regions[1].id
  const before=project(room,a)
  h.x=89;h.gold++;h.memories.push('private');h.journey='secret'
  assert.deepEqual(project(room,a),before)
  assert(!/seed|rng|memories|journey|path|terrain|private|secret/.test(JSON.stringify(project(room,b))))
  assert(command(w,w.heroes[0],'trial'))
  const arena=project(room,a)
  assert(arena.area.arena)
  assert.deepEqual(Object.keys(arena.entities),['h1','h3'])
  assert.deepEqual(arena.pages,{})
  assert(!project(room,b).area.arena)
})
