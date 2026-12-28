// Test-only comparison in the historical writer's vocabulary. Never used to load a game.
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const sha=s=>createHash('sha256').update(s).digest('hex')
export function legacy(w){
  if(w.v!==4)return w
  return {...w,v:3,heroes:w.heroes.map(h=>{
    assert(!Object.hasOwn(h,'blade')&&[0,1,2,3].includes(h.reinforcement))
    return Object.fromEntries(Object.entries(h).map(([k,v])=>[k==='reinforcement'?'blade':k,v]))
  })}
}
export function historical(raw){
  const p=JSON.parse(raw),m=p.manifest
  assert.equal(JSON.stringify(p),raw)
  assert.equal(p.checksum,sha(JSON.stringify(m)))
  assert.equal(m.files.length,p.bodies.length)
  m.files.forEach((f,i)=>{
    assert.equal(f.hash,sha(p.bodies[i]))
    assert.equal(f.bytes,Buffer.byteLength(p.bodies[i]))
  })
  const w=JSON.parse(p.bodies[0])
  assert.equal(w.v,m.schemas.simulation)
  if(w.v===3)return raw
  assert.equal(w.v,4)
  p.bodies[0]=JSON.stringify(legacy(w))
  m.schemas.simulation=3
  Object.assign(m.files[0],{bytes:Buffer.byteLength(p.bodies[0]),hash:sha(p.bodies[0])})
  p.checksum=sha(JSON.stringify(m))
  return JSON.stringify(p)
}
