import {project} from './view.mjs'
import {frame} from './wire.mjs'
import {stamp} from './pages.mjs'

export function split(m,now){
  const raw=JSON.stringify(m),bytes=Buffer.from(raw)
  if(bytes.length>262144||m.base!==null)throw Error('Oversize keyframe')
  const parts=bytes.toString('base64').match(/.{1,60000}/g)
  return {part:stamp(raw),parts,until:now+5000}
}
export function partAt(s,index){
  const {part,parts}=s.parts
  return {b:s.binding,part,index,count:parts.length,data:parts[index]}
}
export function respond(room,s,m,now,outcome){
  if(m.part&&s.parts?.part===m.part&&now<=s.parts.until&&m.index<s.parts.parts.length)
    return partAt(s,m.index)
  if(m.rev===s.pending?.rev){
    s.base=s.pending
    s.pending=null
    s.parts=null
  }
  if(!m.rev||m.rev!==s.base?.rev||m.part){
    s.base=null
    s.pending=null
  }else if(s.pending&&s.pending.view.ctx===s.ctx&&s.pending.rev===m.rev+1&&s.pending.tick===room.w.tick&&
      (!room.standard||s.pending.view.nav===s.nav)&&s.pending.packet.d===room.durable&&s.pending.packet.o===outcome&&s.pending.packet.n===(room.pause||room.notice||'')){
    return s.pending.packet
  }
  const view=project(room,s)
  const h=view.entities['h'+s.id]
  const events=s.events.filter(e=>e.i>m.cursor&&e.ctx===s.ctx&&e.t>=room.w.tick-15&&
    Math.abs((e.x>>5)-(h.x>>5))<=1&&Math.abs((e.y>>5)-(h.y>>5))<=1)
  const make=()=>frame(s,view,room.w.tick,room.durable,events,outcome,room.pause||room.notice||'')
  let packet=make()
  s.parts=null
  if(Buffer.byteLength(JSON.stringify(packet))>65536){
    s.base=null
    packet=make()
    s.parts=split(packet,now)
  }
  s.rev=packet.r
  s.pending={view,tick:room.w.tick,rev:s.rev,packet}
  return s.parts?partAt(s,0):packet
}
