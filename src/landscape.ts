// Experimental basin v2. The v1 stress fixture remains in tools/f05c/region.mjs.
// Every page, border sample and direct read uses the same world-coordinate rule.
import {bounded,ensure,namespace} from './regions.ts'
import type {XY} from './regions.ts'

type Site=Readonly<XY & {id:string,kind:string,name:string}>
function mix(n:number){
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return (n^(n>>>16))>>>0
}
export function landscape(seed:number,width=1000,height=1000,pack='wob.frontier',version=2){
  ensure(version===2&&namespace(pack)&&bounded(seed,0,0xffffffff)&&
    bounded(width,128,1000)&&bounded(height,128,1000),'Unsupported basin plan')
  const id=pack+':basin'
  let salt=mix(seed^version)
  for(const c of id)salt=mix(salt^c.charCodeAt(0))
  const hash=(channel:number,x:number,y=0)=>mix(salt^Math.imul(channel,0x9e3779b1)^
    Math.imul(x,0x85ebca6b)^Math.imul(y,0xc2b2ae35))
  // Integer interpolation. A change of at most one column per row keeps the
  // three-wide river and ridge continuous, including at a page boundary.
  function curve(n:number,center:number,radius:number,channel:number){
    const span=2*radius+1
    const sample=(i:number)=>center+hash(channel,i)%span-radius
    return Uint16Array.from({length:n},(_,i)=>{
      const a=Math.floor(i/span),r=i%span
      return Math.floor((sample(a)*(span-r)+sample(a+1)*r)/span)
    })
  }
  const river=curve(height,Math.floor(width*.44),Math.floor(width*.055),1)
  const ridge=curve(height,Math.floor(width*.66),Math.floor(width*.045),2)
  const treeline=curve(width,Math.floor(height*.5),Math.floor(height*.14),3)
  const west=Math.max(32,Math.floor(width*.2)),east=width-1-west
  const sites:Site[]=[]
  function add(key:string,kind:string,name:string,x:number,y:number){
    const s=Object.freeze({id:pack+':'+key,kind,name,x,y})
    sites.push(s)
    return s
  }
  const entry=add('vale-gate','gate','Vale Gate',14,8)
  add('ash-camp','camp','Ash Camp',5,10)
  add('elm-camp','camp','Elm Camp',29,10)
  const lanes=['North','Central','South'].map((name,i)=>{
    const shift=Math.floor(height/24)
    const y=Math.floor(height*(22+28*i)/100)+hash(4,i)%(2*shift+1)-shift
    add('bridge-'+i,'bridge',name+' Bridge',river[y],y)
    add('pass-'+i,'pass',name+' Pass',ridge[y],y)
    return y
  })
  add('dawn-gate','gate','Dawn Gate',width-2,lanes[1])
  add('alder','settlement','Alderwick',west,lanes[1])
  add('hollow','settlement','High Hollow',east,lanes[0])
  add('spire','landmark','Sun Spire',east,lanes[2])
  add('quarry','landmark','Amber Quarry',west,lanes[2])
  const habitats=['Moss Hollow','Dusk Pines','Wolf Run'].map((name,i)=>{
    const anchor=i===1?east:west
    const s=add('habitat-'+i,'habitat',name,anchor+(i===1?10:-10),lanes[i]+8)
    return Object.freeze({...s,pack,version:1,radius:2,capacity:6+hash(5,i)%7,
      species:Object.freeze(i===0?['wob.base:mossling','wob.base:nightwing']:
        ['wob.base:nightwing','wob.base:briar-wolf']),
      foodPressure:i+1,recovery:3-i,links:Object.freeze([pack+':habitat-'+((i+1)%3)])})
  })
  // Short spurs connect each 5x5 legal spawn area to its road. Habitat and
  // settlement metadata have one owner even if their footprint straddles pages.
  const roads=new Uint8Array(height)
  for(const [i,y] of lanes.entries())roads[y]=i+1
  const spurs=new Int16Array(height).fill(-1)
  for(const s of habitats)spurs.fill(s.x,s.y-7,s.y+3)
  const planBuffers=river.byteLength+ridge.byteLength+treeline.byteLength+roads.byteLength+spurs.byteLength
  function moistureAt(u:number,v:number,a:number){
    return (hash(6,u,v)&255)*(32-a)+(hash(6,u+1,v)&255)*a
  }
  function cell(x:number,y:number){
    if(!x||!y||x===width-1||y===height-1)return '#'
    const road=roads[y]===2?x>=west:roads[y]&&x>=west-10&&x<=east
    const water=Math.abs(x-river[y])<=1
    if(road)return water?'=':':'
    if(water)return '~'
    const altitude=Math.abs(x-ridge[y])
    if(altitude<=1)return '#'
    if(x===west&&y>=8&&y<=lanes[2]||x===east&&y>=lanes[0]&&y<=lanes[2]||
      y===8&&x>=5&&x<=west||y===10&&x>=5&&x<=west)return ':'
    if(spurs[y]>=0&&Math.abs(x-spurs[y])<=2){
      if(habitats.some(h=>Math.abs(y-h.y)<=2))return ','
      if(x===spurs[y])return ':'
    }
    // Coherent vegetation patches with a dry rain shadow east of the pass.
    const u=x>>5,v=y>>5,a=x&31,b=y&31
    const moisture=(moistureAt(u,v,a)*(32-b)+moistureAt(u,v+1,a)*b)>>10
    const roll=hash(7,x,y)%100
    if(roll<(altitude<width/20?30:4))return '#'
    const woods=moisture+(y<treeline[x]?30:0)-(x>ridge[y]?45:0)>139
    return roll<(woods?19:6)?'O':woods?',':'.'
  }
  function read(x:number,y:number){
    ensure(bounded(x,0,width-1)&&bounded(y,0,height-1),'Tile outside basin')
    return cell(x,y)
  }
  function page(cx:number,cy:number){
    ensure(bounded(cx,0,(width-1)>>5)&&bounded(cy,0,(height-1)>>5),'Page outside basin')
    const x=cx*32,y=cy*32,w=Math.min(32,width-x),h=Math.min(32,height-y)
    const bytes=new Uint8Array(1024)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)bytes[32*j+i]=cell(x+i,y+j).charCodeAt(0)
    return bytes
  }
  function chunk(cx:number,cy:number){
    const bytes=page(cx,cy)
    const x=cx*32,y=cy*32,w=Math.min(32,width-x),h=Math.min(32,height-y)
    // Each bit requires a walkable pair. Outside the clipped rectangle all
    // bits are zero. Bit 31 is unsigned on both sides of the same crossing.
    function edge(dx:number,dy:number){
      let mask=0
      for(let i=0;i<(dx?h:w);i++){
        const a=dx?(dx>0?w-1:0):i,b=dy?(dy>0?h-1:0):i
        if('.,:='.includes(String.fromCharCode(bytes[32*b+a]))&&
          '.,:='.includes(cell(x+a+dx,y+b+dy)))mask|=1<<i
      }
      return mask>>>0
    }
    return {id,seed,version,regionWidth:width,regionHeight:height,cx,cy,width:w,height:h,bytes,
      edges:{north:edge(0,-1),east:edge(1,0),south:edge(0,1),west:edge(-1,0)},
      owners:sites.filter(s=>(s.x>>5)===cx&&(s.y>>5)===cy).map(s=>s.id)}
  }
  return Object.freeze({id,seed,version,width,height,revision:0,entry,
    sites:Object.freeze(sites),habitats:Object.freeze(habitats),planBuffers,read,page,chunk})
}
