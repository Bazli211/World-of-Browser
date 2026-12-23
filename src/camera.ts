import type { XY } from './regions.ts'

type Area={width:number,height:number}
export type Frame=XY & Area & {cols:number,rows:number,size:number,area:string,actor:number}

// Negative origins are centred bars. Half tiles are still whole backing pixels.
export function camera(r:Area & {id:string},h:XY & {id:number},mobile:boolean,z:number,previous?:Frame):Frame{
  const cols=(mobile?[21,15,27]:[35,25,45])[z],rows=mobile?cols:[21,15,27][z]
  const {width,height}=r
  const keep=previous?.area===r.id&&previous.actor===h.id&&previous.cols===cols
  function axis(n:number,count:number,hero:number,old=0){
    if(n<=count)return (n-count)/2
    const mid=hero-(count-1)/2
    return Math.max(0,Math.min(n-count,keep?Math.min(mid+2,Math.max(mid-2,old)):mid))
  }
  return {width,height,cols,rows,size:16,actor:h.id,area:r.id,x:axis(width,cols,h.x,previous?.x),y:axis(height,rows,h.y,previous?.y)}
}

export function pick(v:Frame,rect:DOMRect,e:MouseEvent){
  const u=(e.clientX-rect.left)/rect.width,t=(e.clientY-rect.top)/rect.height
  if(!(u>=0&&u<1&&t>=0&&t<1))return
  const x=Math.floor(v.x+u*v.cols),y=Math.floor(v.y+t*v.rows)
  if(x>=0&&x<v.width&&y>=0&&y<v.height)return {x,y}
}
