import {requireThat,exact,natural} from './schema.mjs'
import {respond} from './stream.mjs'
import {resetWalk} from './walk.mjs'
import {admit,transact} from './actions.mjs'
import {randomBytes,createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {ensure,ground} from '../../src/regions.ts'
import {region} from '../../src/engine.ts'
import {catalogue} from '../../src/persistence/souls.ts'
export const runeProtocol='wob-coop-7'
export const protocol='wob-frontier-4'
export const standardProtocol='wob-coop-6'
const hash=createHash('sha256').update('Classic/E2:wob-generated-1:basin-2:rules-1:wire-1')
for(const path of ['base','skills','packs/ember','packs/moonrise','packs/wayfarer'])
  hash.update(readFileSync(new URL('../../content/'+path+'.json',import.meta.url)))
export const manifest=hash.digest('base64url')
export const runeManifest=createHash('sha256').update(manifest+catalogue+runeProtocol).digest('base64url')
export const nonce=()=>randomBytes(18).toString('base64url')
export function bindings(w){
  const ids=[1,4]
  ensure(ids.every((id,i)=>{
    const h=w.heroes[id-1]
    return h?.id===id&&h.owned&&h.mode===(i?'auto':'active')
  }),'Incompatible room seats')
  return ids
}
export class Room {
  constructor(w,id=nonce(),standard=false){
    this.standard=standard
    ensure(!w.progression||standard,'Runescript requires Standard')
    this.protocol=w.progression?runeProtocol:standard?standardProtocol:protocol
    this.manifest=w.progression?runeManifest:manifest
    this.w=w
    this.lives=new Map(w.regions.map(r=>[r.id,r.beasts.map(()=>1)]))
    this.id=id
    this.epoch=nonce()
    this.durable=null
    this.seats=bindings(w).map(id=>({id,token:nonce(),last:-Infinity,gen:0,ctx:0,rev:0,ack:0,head:null,history:[]}))
    // The guest is reserved even before joining. Its stored mode stays
    // auto for solo exports, but a human can now leave the trip's region.
    // Reclaim once on the admitted world, never during inspection or polling.
    const guest=w.heroes[this.seats[1].id-1]
    if(guest.trip){
      const r=region(w,guest)
      ensure(r&&guest.trip.region===r.id,'Expedition in the wrong region.')
      const index=ground(r)
      ensure(index?.cancelTrip,'Expedition cannot be reclaimed.')
      index.cancelTrip(w,guest,'reclaimed')
    }
  }
  exchange(s,m,now=performance.now()){
    requireThat(this.seats.includes(s),403,'Expired invitation')
    requireThat(m?.protocol===this.protocol&&m.manifest===this.manifest,409,'Incompatible content. Reload or update both clients.')
    if('join' in m){
      requireThat(exact(m,'protocol manifest join')&&typeof m.join==='string')
      if(s.gen&&now-s.last<2500&&m.join!==s.control&&m.join!==s.offer){
        s.offer??=nonce()
        return {conflict:true,offer:s.offer}
      }
      Object.assign(s,{last:now,control:nonce(),offer:null,gen:s.gen+1,ctx:s.ctx+1,held:null,
        sample:0,base:null,pending:null,parts:null,events:[],cursor:0})
      resetWalk(s)
      s.binding=[this.protocol,this.manifest,this.id,this.epoch,s.id,s.gen].join('/')
      return {binding:s.binding,control:s.control,id:s.id,ack:s.ack,waiting:!!s.head,tick:this.w.tick,durable:this.durable}
    }
    requireThat(s.gen&&m.binding===s.binding&&m.control===s.control,403,'Controller replaced. Rejoin explicitly.')
    return this.poll(s,m,now)
  }
  poll(s,m,now){
    requireThat(exact(m,'protocol manifest binding control rev cursor part index input order')&&
      natural(m.rev)&&natural(m.cursor)&&typeof m.part==='string'&&m.part.length<=32&&natural(m.index)&&
      m.index<6)
    const outcome=admit(this,s,m,now)
    s.last=now
    return respond(this,s,m,now,outcome)
  }
  step(now=performance.now()){
    if(this.pause||this.seats.every(s=>now-s.last>=2500))return false
    try{transact(this,now)}
    catch(e){
      if(!/unavailable terrain|Connectivity unavailable/i.test(e.message))throw e
      this.retries=(this.retries??0)+1
      if(this.retries>=3)this.pause='Terrain unavailable. Host must retry.'
      return false
    }
    this.retries=0
    return true
  }
}
