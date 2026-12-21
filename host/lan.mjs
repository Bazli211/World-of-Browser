// Explicit development-only HTTP hosting on one private IPv4 interface.
import {networkInterfaces} from 'node:os'
import {isIPv4} from 'node:net'

function ipv4Number(value){
  if(typeof value!=='string'||!isIPv4(value))return
  return value.split('.').reduce((sum,part)=>sum*256+Number(part),0)>>>0
}
export function privateIPv4(value){
  if(ipv4Number(value)===undefined)return false
  const [a,b]=value.split('.').map(Number)
  return a===10||a===172&&b>=16&&b<=31||a===192&&b===168
}
function validMask(value){
  const mask=ipv4Number(value)
  if(mask===undefined||mask<0xff000000)return false
  const inverse=(~mask)>>>0
  return (inverse&(inverse+1))===0
}
export function lanInterfaces(interfaces=networkInterfaces()){
  const candidates=new Map()
  for(const [name,entries] of Object.entries(interfaces)){
    for(const entry of entries??[]){
      if(entry.internal||!privateIPv4(entry.address)||!validMask(entry.netmask))continue
      if(entry.family!=='IPv4'&&entry.family!==4)continue
      candidates.set(entry.address,{name,address:entry.address,netmask:entry.netmask})
    }
  }
  return [...candidates.values()]
}
export function selectLan(address,interfaces=networkInterfaces()){
  const choices=lanInterfaces(interfaces)
  if(address){
    const selected=choices.find(c=>c.address===address)
    if(!selected)throw Error('Choose an assigned private IPv4 address from your LAN interfaces.')
    return selected
  }
  if(choices.length===1)return choices[0]
  if(!choices.length)throw Error('No private IPv4 LAN interface found. Connect to an authorized trusted network first.')
  throw Error('Choose the Wi-Fi or Ethernet IPv4 address explicitly: --lan-test <address>\n'+
    choices.map(c=>c.name+': '+c.address).join('\n'))
}
export function allowedLanRequest(req,lan){
  // Never rely on X-Forwarded-For, hostname resolution, or the request Origin alone.
  const {localAddress,localPort,remoteAddress}=req.socket
  if(localAddress!==lan.address||!privateIPv4(lan.address)||!privateIPv4(remoteAddress)||!validMask(lan.netmask))return false
  const expected=lan.address+':'+localPort
  if(req.headers.host!==expected&&!(localPort===80&&req.headers.host===lan.address))return false
  const mask=ipv4Number(lan.netmask)
  return (ipv4Number(remoteAddress)&mask)===(ipv4Number(lan.address)&mask)
}
