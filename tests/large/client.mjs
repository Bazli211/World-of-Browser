import {manifest as original,runeManifest} from '../../host/large/room.mjs'
import {apply} from '../../host/large/wire.mjs'
export function client(room,i,now=0,join=''){
  const s=room.seats[i],protocol=room.protocol,manifest=room.w?.progression?runeManifest:original
  const {binding,control}=room.exchange(s,{protocol,manifest,join},now)
  if(!binding)throw Error('Conflict')
  let state
  function request(options={}){
    return {protocol,manifest,binding,control,rev:state?.rev??0,cursor:state?.cursor??0,part:'',index:0,input:null,order:null,...options}
  }
  const send=(now,m)=>JSON.parse(JSON.stringify(room.exchange(s,request(m),now)))
  const accept=m=>state=apply(state,m,binding)
  const poll=(n,m)=>accept(send(n,m))
  return {send,request,accept,poll,control,binding,get state(){return state}}
}
