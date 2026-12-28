import {legacy as asOld,historical} from '../forge/compare.mjs'
// Recreate the reviewed portable save using only normal solo ticks.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
import {prepareFrontier} from '../../src/frontier.ts'
import {tick} from '../../src/engine.ts'
import {encode} from '../../src/persistence/codec.ts'
import {client} from '../large/client.mjs'

export function solo(size=256,seed=1){
  const d=prepareFrontier(seed,size,'Rowan',0,0,false,'legacy')
  while(!d.stage.slice()){}
  return d.finish()
}
export async function arden(){
  const w=solo()
  while(w.tick<282)tick(w)
  assert.equal(w.heroes[3].trip.phase,'out')
  const raw=await encode(w)
  assert.equal(createHash('sha256').update(historical(raw)).digest('hex'),'87281b6d7e85355e4fe040babd45a866145d060b8a751b0ae2e6925088e58148')
  return raw
}
export async function fixture(t,raw){
  const root=await mkdtemp(join(tmpdir(),'wob-handoff-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const restore=join(root,'solo.json')
  await writeFile(restore,raw??await arden())
  return {root,dir:join(root,'room'),options:{standard:true,restore,approve:async()=>true}}
}
export async function prior(){
  assert.ok(process.env.WOB_G0,'Point WOB_G0 at an unmodified dcab72c checkout')
  return import(pathToFileURL(resolve(process.env.WOB_G0,'host/large/vault.mjs')))
}
export async function settle(room,deadline){
  for(let i=0;i<500&&!room.pause&&room.durable!==deadline;i++)await sleep(10)
  assert.ok(room.pause||room.durable===deadline,'Timed out waiting for scheduled publication')
}
export async function cross(v,{stay=false,manual=false}={}){
  const {room}=v,{w}=room,guest=w.heroes[3]
  // Reproduce the pre-repair host with its own version of the viewer.
  const viewer=w.v===3?(await import(pathToFileURL(resolve(process.env.WOB_G0,'tests/large/client.mjs')))).client:client
  const a=viewer(room,0),b=viewer(room,1)
  a.poll(0);b.poll(0)
  const home=w.regions[0].id
  assert.ok(b.state.view.gates.some(g=>g.to===home))
  let arrived
  const deadline=w.tick+50-w.tick%50
  for(let n=1;manual?n<=60:w.tick<deadline;n++){
    const now=n*100
    const input={n,ctx:b.state.view.ctx,a:stay||arrived?{dx:0,dy:0,attack:false}:{travel:home}}
    a.poll(now);b.poll(now,{input})
    assert.ok(manual?room.step(now):v.step(now));b.poll(now)
    if(guest.regionId===home)arrived??=w.tick
    if(manual&&(stay?n===5:arrived))break
  }
  assert.equal(guest.regionId,stay?w.regions[1].id:home)
  if(!stay)assert.ok(arrived)
  if(!manual)await settle(room,deadline)
  return {arrived,deadline}
}
