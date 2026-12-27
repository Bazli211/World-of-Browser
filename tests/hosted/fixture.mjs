import {Room} from '../../host/large/room.mjs'
import {sharedGame} from '../../host/large/standard.mjs'
import {client} from '../large/client.mjs'
import assert from 'node:assert/strict'

export const neutral={dx:0,dy:0,attack:false}
export const target=(i=0)=>({x:i?29:15,y:8})
export const walk=(n,i=0,walk=1,goal=target(i))=>({input:{ctx:1,n,walk,a:{goal}}})

// Two stationary, harmless road blockers. No changes to movement cooldowns.
export function road(size=128){
  const w=sharedGame(1,size),r=w.regions[1],room=new Room(w,undefined,true)
  for(const b of r.beasts)Object.assign(b,{move:60,strike:30})
  const heroes=[w.heroes[0],w.heroes[3]]
  for(const [i,h] of heroes.entries()){
    Object.assign(h,{regionId:r.id,x:target(i).x-1,y:8})
    h.exploration.recent.push(r.id);h.visits++
    Object.assign(r.beasts[i],target(i))
  }
  return {room,w,r,heroes}
}
export function pair(size){
  const f=road(size),{room}=f
  const cs=room.seats.map((s,i)=>client(room,i))
  cs.forEach(c=>c.poll(0))
  const run=(a=walk,b=walk,dt=100)=>{
    const n=f.w.tick+1,t=dt*n
    cs[0].poll(t,a(n,0))
    cs[1].poll(t,b(n,1))
    assert(room.step(t))
  }
  return {...f,cs,run}
}
