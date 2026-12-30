// Run the served entry with controlled polls. Only transport and the DOM are
// simulated here. The independent Chrome suite exercises real HTTP and input.
import assert from 'node:assert/strict'
import {createContext,Script} from 'node:vm'
import {entry} from '../../host/large/entry.mjs'
export function page(room,i){
  const script=new Script(entry(room.protocol).split('<script>')[1].split('</script>')[0])
  const seat=room.seats[i],requests=[],timers=[]
  const pen=new Proxy({},{get:()=>()=>{}})
  const nodes=new Map()
  function el(id){
    if(!nodes.has(id))nodes.set(id,{dataset:{},close(){this.open=false},showModal(){this.open=true},querySelector(){return null},disabled:id==='controls',getContext:()=>pen,replaceChildren(){},
      getBoundingClientRect:()=>({left:0,top:0,width:700,height:420})})
    return nodes.get(id)
  }
  let loseReply=false
  const env=createContext({
    document:{getElementById:el,querySelector:el,querySelectorAll:()=>[],createElement:()=>({})},
    window:{},innerWidth:1360,location:{hash:'#'+seat.token,pathname:'/'},history:{replaceState(){}},
    sessionStorage:{getItem(){},setItem(){}},performance,AbortController,TextDecoder,atob,
    setTimeout(fn,ms){if(ms!==3000)timers.push(fn)},clearTimeout(){},
    async fetch(path,{body}){
      assert.equal(path,'/sync')
      const m=JSON.parse(body)
      requests.push({order:m.order,input:m.input})
      try{
        const reply=room.exchange(seat,m,room.w.tick*100)
        if(loseReply){loseReply=false;throw Error("Lost response")}
        return {ok:true,text:async()=>JSON.stringify(reply)}
      }catch(e){
        if(!e.status)throw e
        return {ok:false,status:e.status,text:async()=>e.message}
      }
    }
  })
  const key=(key,props={})=>env.window.onkeydown({key,preventDefault(){},...props})
  const start=()=>script.runInContext(env)
  const poll=async()=>{
    assert.equal(timers.length,1,'expected one scheduled poll')
    await timers.shift()()
    return requests.at(-1)
  }
  return {el,key,start,poll,requests,env,drop:()=>{loseReply=true},read:expr=>new Script(expr).runInContext(env)}
}
