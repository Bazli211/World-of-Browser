import {test} from 'node:test'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {allowedLanRequest,lanInterfaces,privateIPv4,selectLan} from '../host/lan.mjs'
import {room} from '../host/server.mjs'
import {decode} from '../src/storage.ts'
import {player} from '../src/engine.ts'

const nic=(address,netmask='255.255.255.0',extra={})=>({address,netmask,family:'IPv4',internal:false,...extra})
const example={WiFi:[nic('192.168.3.12')],VPN:[nic('10.1.0.8','255.255.0.0')],
  Public:[nic('203.0.113.1')],Bad:[nic('192.168.3.13','255.0.255.0')],
  Loopback:[nic('127.0.0.1','255.0.0.0',{internal:true})],IPv6:[nic('fd00::1','',{family:'IPv6'})]}

test('LAN-test selection permits assigned private IPv4 only and never guesses between interfaces',()=>{
  assert.deepEqual(lanInterfaces(example).map(n=>n.address),['192.168.3.12','10.1.0.8'])
  for(const ip of ['10.0.0.1','172.16.0.1','172.31.255.255','192.168.0.1'])assert.ok(privateIPv4(ip))
  for(const ip of ['127.0.0.1','0.0.0.0','172.15.0.1','172.32.0.1','100.64.0.1','8.8.8.8','169.254.0.1','::1','192.168.3.999','192.168.03.12'])assert.equal(privateIPv4(ip),false)
  assert.deepEqual(selectLan(undefined,{WiFi:example.WiFi}),{name:'WiFi',address:'192.168.3.12',netmask:'255.255.255.0'})
  assert.equal(selectLan('10.1.0.8',example).name,'VPN')
  assert.throws(()=>selectLan(undefined,{}),/No private IPv4/)
  assert.throws(()=>selectLan(undefined,example),/Choose the Wi-Fi or Ethernet IPv4 address/)
  for(const ip of ['127.0.0.1','0.0.0.0','203.0.113.1','192.168.3.99','192.168.3.13'])assert.throws(()=>selectLan(ip,example),/assigned private IPv4/)
})

test('LAN requests require the selected local address, host header and actual same-subnet peer',()=>{
  const lan=selectLan('192.168.3.12',example)
  const request=(remoteAddress,host='192.168.3.12:8787',localAddress=lan.address,localPort=8787)=>({
    socket:{localAddress,localPort,remoteAddress},headers:{host,'x-forwarded-for':'192.168.3.55'}
  })
  assert.ok(allowedLanRequest(request('192.168.3.55'),lan))
  assert.ok(allowedLanRequest(request('192.168.3.12'),lan))
  assert.ok(allowedLanRequest(request('192.168.3.55','192.168.3.12',lan.address,80),lan))
  for(const req of [request('192.168.4.55'),request('10.0.0.1'),request('8.8.8.8'),request('127.0.0.1'),
    request('192.168.3.55','other.example:8787'),request('192.168.3.55','192.168.3.12:9999'),
    request('192.168.3.55','192.168.3.12:8787','192.168.3.13')])assert.equal(allowedLanRequest(req,lan),false)
  assert.throws(()=>room({cert:'x',key:'y',lanTest:lan}),/separate options/)
})

test('a private interface serves two authenticated seats only in explicit LAN-test mode',async t=>{
  let lan
  try{lan=lanInterfaces()[0]}catch(err){
    if(err.code!=='ERR_SYSTEM_ERROR')throw err
    return t.skip('OS does not expose network interfaces in this environment')
  }
  if(!lan)return t.skip('No private IPv4 interface available')
  const address=lan.address
  const defaultRoom=room()
  defaultRoom.server.listen(0,address);await once(defaultRoom.server,'listening')
  t.after(()=>defaultRoom.server.close())
  const plain='http://'+address+':'+defaultRoom.server.address().port
  assert.equal((await fetch(plain)).status,403)
  assert.equal((await fetch(plain,{headers:{Host:'localhost:8787'}})).status,403)

  const game=room({lanTest:lan})
  t.after(()=>game.server.close())
  game.server.listen(0,address);await once(game.server,'listening')
  const origin='http://'+address+':'+game.server.address().port
  assert.match(await (await fetch(origin)).text(),/window.wobSession=/)
  const send=(seat,action={},extra={})=>fetch(origin+'/sync',{
    method:'POST',headers:{origin,authorization:'Bearer '+game.seats[seat]?.token,'content-type':'application/json',...extra},
    body:JSON.stringify({protocol:'wob-coop-2',content:'wob.base@1+wob.ember@1+world@4',action})
  })
  assert.equal((await send(2)).status,401)
  assert.equal((await send(1,{}, {origin:'http://wrong.example'})).status,403)
  const a=decode(await (await send(0,{dx:1})).text()),b=decode(await (await send(1,{dx:-1})).text())
  game.step()
  const afterA=decode(await (await send(0)).text()),afterB=decode(await (await send(1)).text())
  assert.equal(player(afterA).x,player(a).x+1)
  assert.equal(player(afterB).x,player(b).x-1)
  assert.equal(afterA.worldId,afterB.worldId)
  assert.equal(afterA.tick,afterB.tick)
})
