// Shared pure coordinate functions. Partial rows keep their 32-cell stride.
export function visible(area,focus,p){
  return Number.isInteger(p?.x)&&Number.isInteger(p?.y)&&p.x>=0&&p.x<area.width&&p.y>=0&&p.y<area.height&&
    Math.abs((p.x>>5)-(focus.x>>5))<=1&&Math.abs((p.y>>5)-(focus.y>>5))<=1
}
export function neighborhood(area,focus){
  const result=[]
  for(let y=Math.max(0,(focus.y>>5)-1);y<=1+(focus.y>>5)&&y*32<area.height;y++)
    for(let x=Math.max(0,(focus.x>>5)-1);x<=1+(focus.x>>5)&&x*32<area.width;x++)
      result.push({key:x+','+y,x:x*32,y:y*32,width:Math.min(32,area.width-32*x),height:Math.min(32,area.height-32*y)})
  return result
}
// Corruption check, independent of authorization. Never used to authenticate inputs.
export function stamp(str){
  let a=2166136261,b=5381
  for(let i=0;i<str.length;i++){
    a=Math.imul(a^str.charCodeAt(i),16777619)
    b=Math.imul(b,33)^str.charCodeAt(i)
  }
  return (a>>>0).toString(36)+'.'+(b>>>0).toString(36)
}
export function cellAt(view,x,y){
  if(!visible(view.area,view.entities['h'+view.self.id],{x,y}))return
  return view.pages[(x>>5)+','+(y>>5)]?.cells[(y%32)*32+x%32]
}
// At a partial edge the Classic camera can reach past the third page.
// Center a smaller authorized area with bars instead of adding a fourth page.
export function fit(f,h){
  for(const [pos,len,count] of [['x','width','cols'],['y','height','rows']]){
    const start=Math.max(0,((h[pos]>>5)-1)*32),end=Math.min(f[len],((h[pos]>>5)+2)*32)
    f[pos]=end-start<f[count]?(start+end-f[count])/2:Math.max(start,Math.min(f[pos],end-f[count]))
  }
  return f
}
