import {respond} from './stream.mjs'
import {context} from './view.mjs'
import {randomBytes,createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {tick} from '../../src/engine.ts'
import {ensure} from '../../src/regions.ts'
export const protocol='wob-coop-3'
const hash=createHash('sha256').update('Classic/E2:wob-generated-1:basin-2:rules-1:wire-1')
for(const path of ['base','skills','packs/ember','packs/moonrise','packs/wayfarer'])
  hash.update(readFileSync(new URL('../../content/'+path+'.json',import.meta.url)))
export const manifest=hash.digest('base64url')
export const nonce=()=>randomBytes(18).toString('base64url')
export function requireThat(ok,status=400,message='Malformed request'){
  if(!ok)throw Object.assign(Error(message),{status})
}
export const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(' ' )===keys.split(' ').sort().join(' ')&&Object.keys(o).every(k=>!k.includes(' '))
export const natural=x=>Number.isSafeInteger(x)&&x>=0
export function bindings(w){
  const ids=[1,4]
  ensure(ids.every((id,i)=>{
    const h=w.heroes[id-1]
    return h?.id===id&&h.owned&&h.mode===(i?'auto':'active')
  }),'Incompatible room seats')
  return ids
}
export class Room {
  constructor(w,id=nonce()){
    this.w=w
    this.lives=new Map(w.regions.map(r=>[r.id,r.beasts.map(()=>1)]))
    this.id=id
    this.epoch=nonce()
    this.durable=null
    this.seats=bindings(w).map(id=>({id,token:nonce(),last:-Infinity,gen:0,ctx:0,rev:0,ack:0,head:null,history:[]}))
  }
  exchange(s,m,now=performance.now()){
    requireThat(this.seats.includes(s),403,'Expired invitation')
    requireThat(m?.protocol===protocol&&m.manifest===manifest,409,'Incompatible content. Reload or update both clients.')
    if('join' in m){
      requireThat(exact(m,'protocol manifest join')&&typeof m.join==='string')
      if(s.gen&&now-s.last<2500&&m.join!==s.control&&m.join!==s.offer){
        s.offer??=nonce()
        return {conflict:true,offer:s.offer}
      }
      Object.assign(s,{last:now,control:nonce(),offer:null,gen:s.gen+1,ctx:s.ctx+1,held:null,
        sample:0,base:null,pending:null,parts:null,events:[],cursor:0})
      s.binding=[protocol,manifest,this.id,this.epoch,s.id,s.gen].join('/')
      return {binding:s.binding,control:s.control,id:s.id,ack:s.ack,waiting:!!s.head,tick:this.w.tick,durable:this.durable}
    }
    requireThat(s.gen&&m.binding===s.binding&&m.control===s.control,403,'Controller replaced. Rejoin explicitly.')
    return this.poll(s,m,now)
  }
  poll(s,m,now){
    requireThat(exact(m,'protocol manifest binding control rev cursor part index input order')&&
      natural(m.rev)&&natural(m.cursor)&&typeof m.part==='string'&&m.part.length<=32&&natural(m.index)&&
      m.index<6&&m.input===null&&m.order===null)
    s.last=now
    return respond(this,s,m,now,null)
  }
  step(now=performance.now()){
    if(this.pause||this.seats.every(s=>now-s.last>=2500))return false
    const prior=this.seats.map(s=>context(this.w,this.w.heroes[s.id-1]))
    tick(this.w,{},new Map([[4,{}]]))
    this.seats.forEach((s,i)=>{
      if(prior[i]!==context(this.w,this.w.heroes[s.id-1])){
        s.ctx++
        s.held=s.base=s.pending=s.parts=null
        s.events=[]
      }
    })
    return true
  }
}
