// Only presentation owns a follower. No pet data is read by the engine or sent to the host.
import { sprite } from './art.ts'
import { ensure } from './regions.ts'
import type { World, Hero } from './engine.ts'
const key='wob.pet.1'
const moth=['.22...22.','2132.2312','213303312','.2204022.','..30103..','.23.0.32.','..2...2..']
let sheet:HTMLImageElement|undefined
let selected='none',frames=1,rows=1
const packPet=(w:World)=>w.addons.flatMap(a=>a.companions).find(p=>p.id===selected)
export const petName=(w?:World)=>selected.includes(':')?(w&&packPet(w)?.name||'none'):selected
function store(value:string){
  try{localStorage.setItem(key,value);return true}catch{return false}
}
export function selectPet(id:string,w?:World){
  ensure(['none','Moon moth'].includes(id)||w?.addons.some(a=>a.companions.some(p=>p.id===id)))
  selected=id;sheet=undefined
  return store(JSON.stringify({id}))
}
export function validGrid(width:number,height:number,cols:number,n:number){
  return Number.isInteger(cols)&&cols>0&&cols<=16&&Number.isInteger(n)&&n>=1&&n<=16&&
    width<=4096&&height<=4096&&width>=cols&&height>=n&&width%cols===0&&height%n===0
}
async function useSheet(url:string,cols:number,n:number){
  ensure(/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(url)&&url.length<600000)
  const image=new Image()
  image.src=url;await image.decode()
  ensure(image.width===cols*32&&image.height===n*32&&validGrid(image.width,image.height,cols,n))
  sheet=image;frames=cols;rows=n;selected='Custom'
}
export function restorePet(){
  try{
    const v=JSON.parse(localStorage.getItem(key)||'null')
    if(v?.id==='Moon moth'||typeof v?.id==='string'&&v.id.includes(':'))selected=v.id
    else if(v?.id==='Custom')useSheet(v.url,v.cols,v.n).catch(()=>{})
  }catch{ /* Cosmetics are optional. */ }
}
async function loadSheet(file:File,cols:number,n:number){
  ensure(file.size<=2*1024*1024&&['image/png','image/webp'].includes(file.type))
  const src=await createImageBitmap(file)
  try{
    ensure(validGrid(src.width,src.height,cols,n))
    const canvas=document.createElement('canvas')
    canvas.width=cols*32;canvas.height=n*32
    const c=canvas.getContext('2d')!
    c.drawImage(src,0,0,canvas.width,canvas.height)
    const url=canvas.toDataURL('image/png')
    await useSheet(url,cols,n)
    return store(JSON.stringify({id:'Custom',url,cols,n}))
  }finally{src.close()}
}
export function follower(c:CanvasRenderingContext2D,h:Hero,ascii:boolean,now:number,tick:number,w:World){
  if(selected==='none')return
  const pet=selected.includes(':')?packPet(w):null
  if(pet===undefined)return
  const moving=h.move>tick,frame=Math.floor(now/(moving?100:210))
  const x=h.x*16-h.face*14+8,y=h.y*16+7+frame%3
  if(ascii){c.textAlign='center';c.font='bold 13px monospace';c.fillStyle='#99f3ee';c.fillText('&',x,y+4)}
  else if(pet)sprite(c,pet.frames[frame%pet.frames.length],x-4,y-4,pet.palette)
  else if(sheet){
    c.imageSmoothingEnabled=false
    c.drawImage(sheet,(frame%frames)*32,moving&&rows>1?32:0,32,32,x-8,y-8,16,16)
  }else sprite(c,moth,x-4,y-4,['#271833','#b7ffec',frame%2?'#6494c8':'#6266bb','#88e9de','#ffdc6f'])
}
export const importPet=loadSheet
