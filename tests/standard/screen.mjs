import {readFileSync} from 'node:fs'
import {compileFunction} from 'node:vm'
const content=readFileSync('Standard.html','utf8')
const js=content.split('<script>')[1].split('</script>')[0]

export function screen(width,size){
  const nodes=new Map(),canvases=[],clicks={},events={},notices=[]
  let frame,now=0,output
  const canvas=()=>{const el={width:1,height:1}
    const c=new Proxy({canvas:el,createLinearGradient:grad,createRadialGradient:grad,measureText:()=>({width:40})},{get:(o,k)=>o[k]??(()=>{})})
    function grad(){return {addColorStop(){}}}
    el.getContext=()=>c
    canvases.push(el)
    return el
  }
  function get(id){
    if(!nodes.has(id))nodes.set(id,{...canvas(),id,dataset:{},style:{},classList:{toggle(){}},
      clientWidth:720,clientHeight:240,hidden:id==='play',value:id==='size'?String(size):'1',
      setAttribute(){},querySelector:()=>get(id+'-child'),querySelectorAll:()=>[],
      focus(){},click(){},showModal(){this.open=true},close(){this.open=false},addEventListener(){}})
    return nodes.get(id)
  }
  const doc={body:get('body'),getElementById:get,createElement:k=>k==='canvas'?canvas():get(k),addEventListener:(k,cb)=>clicks[k]=cb}
  const win={scrollTo(){},innerWidth:width,addEventListener:(k,cb)=>events[k]=cb}
  const context={crypto,TextEncoder,TextDecoder,structuredClone,setTimeout,clearTimeout,performance:{now:()=>now},AbortController,DOMException,Blob,
    URL:{createObjectURL:b=>{output=b;return 'unit-test'},revokeObjectURL(){}},
    document:doc,window:win,requestAnimationFrame:cb=>frame=cb,confirm:m=>{notices.push(m);return true}}
  context.setTimeout=(fn,ms)=>ms===10000?0:setTimeout(fn,ms)
  compileFunction(js,Object.keys(context))(...Object.values(context))
  const act=act=>clicks.click({target:{closest:()=>({dataset:{act}})}})
  const step=()=>frame(now+=100)
  const wait=async f=>{
    for(let i=0;i<6000;i++){if(f())return;await new Promise(r=>setTimeout(r,5))}
    throw Error('UI timeout '+get('modal').innerHTML+' '+get('error').textContent)
  }
  return {get,act,step,wait,events,canvases,notices,output:()=>output}
}
