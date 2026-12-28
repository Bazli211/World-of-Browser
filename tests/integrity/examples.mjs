import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {engine} from '../forge/control.mjs'

export const from=(root,file)=>import(pathToFileURL(resolve(root,file)))
export const packet=(rev,world)=>JSON.stringify({rev,world})
export const store=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)})
export const prior=process.env.WOB_ACCEPTED||'.accepted'
export async function paid(root,rank=3){
  const e=await engine(root)
  const w=e.createWorld(91,'Rowan',0,0)
  const h=e.player(w)
  h.ore=rank*3+5
  for(let i=0;i<rank;i++)assert(e.command(w,h,'forge'))
  const raw=JSON.stringify(w)
  assert.deepEqual(e.storage.decode(raw),w)
  return raw
}

export function scenarios(world){
  const h=JSON.parse(world),key=h.v===3?'blade':'reinforcement'
  const member='"'+key+'":3',zero='"'+key+'":0'
  const escaped='"\\u00'+key.charCodeAt(0).toString(16)+key.slice(1)+'"'
  assert.equal(world.split(member).length,2)
  const down=world.replace(member,zero),q=JSON.stringify
  h.heroes[0].memories=['"'+key+'":1, {a:b} \\ "rev":7 · 雪']
  return [
    ['clean',true,packet(9,world)],
    ['formatted',true,q({world:q(JSON.parse(world),null,2),rev:9},null,2)],
    ['text',true,packet(9,q(h))],
    ['invalid',false,packet(9,world.replace(member,'"'+key+'":4'))],
    ['down',false,packet(9,world.replace(member,member+','+zero))],
    ['up',false,packet(9,world.replace(member,zero+','+member))],
    ['same',false,packet(9,world.replace(member,member+','+member))],
    ['escaped',false,packet(9,world.replace(member,member+', '+escaped+' : 0'))],
    ['revision',false,'{"rev":2,"rev":9,"world":'+q(down)+'}'],
    ['world',false,'{"rev":9,"world":'+q(world)+',"world":'+q(down)+'}'],
    ['wrapper escape',false,'{"rev":9,"world":'+q(world)+',"w\\u006frld":'+q(down)+'}'],
    ['equal revisions',false,'{"rev":9,"rev":9,"world":'+q(world)+'}']
  ]
}
