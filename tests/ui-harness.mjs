// Run a shipped HTML script with a controllable clock, storage and download sink.
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {load} from '../src/storage.ts'
export const page=readFileSync(new URL('../index.html',import.meta.url),'utf8')
export const script=page.split('<script>')[1].split('</script>')[0]
export function harness(memory=new Map(),width=1280,wobSession,code=script,locks) {
  const events={},nodes={},draws=[]
  const context={createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    fillRect(){},clearRect(){},beginPath(){},stroke(){},strokeRect(){},arc(){},fillText(){},
    save(){},restore(){},translate(){},clip(){},rect(){},drawImage(image){draws.push(image)}}
  function node(id=''){
    const n={id,style:{},dataset:{},classList:{toggle(){}},value:'',textContent:'',innerHTML:'',
      clientWidth:id==='map'||id==='field'?840:width,clientHeight:720,
      width:560,height:336,click(){},focus(){},setAttribute(){},querySelectorAll:()=>[],
      querySelector:()=>node(),addEventListener(k,f){events[id+':'+k]=f},
      getContext(){context.canvas=n;return context},showModal(){n.open=true},close(){n.open=false}}
    return n
  }
  const el=id=>nodes[id]??=node(id)
  const document={...node('document'),getElementById:el,body:node(),createElement:()=>node()}
  const window={...node('window'),wobSession,innerWidth:width,scrollTo(){}}
  const localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}
  let raf,now=0
  const math=Object.create(Math)
  math.random=()=>2026/4294967296
  const downloads=[]
  const URL={createObjectURL:blob=>{downloads.push(blob);return 'blob:test'},revokeObjectURL(){}}
  runInNewContext(code,{navigator:{locks},Blob,URL,DOMException,setTimeout:f=>f(),document,window,localStorage,structuredClone,Math:math,performance:{now:()=>now},requestAnimationFrame:f=>raf=f})
  const advance=n=>{for(let i=0;i<n;i++)raf(now+=100)}
  const key=k=>events['window:keydown']({key:k,preventDefault(){}})
  const release=k=>events['window:keyup']({key:k})
  const click=id=>events['document:click']({target:{closest:()=>({dataset:{act:id}})}})
  const create=name=>{
    el('heroName').oninput({target:{value:name}})
    el('creator').onsubmit({preventDefault(){}})
  }
  const snapshot=()=>{events['window:blur']();return load(localStorage).w}
  function point(x,y){
    el('map').getBoundingClientRect=()=>({width:767.5,height:460.5,left:1.25,top:32.5})
    events['map:click']({clientX:1.25+x*767.5,clientY:32.5+y*460.5})
  }
  return {downloads,events,el,advance,key,release,click,create,snapshot,memory,draws,document,point}
}
