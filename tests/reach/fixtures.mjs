import {createWorld} from '../../src/engine.ts'
import {reader} from '../../src/regions.ts'
import {backing,plan} from '../../tools/f05c/region.mjs'

export function air(limit){
  const p=plan(21,1000),w=createWorld(21,'Ira',0,3),r=w.regions[0]
  for(const h of w.heroes.slice(1))h.mode='dormant'
  const h=w.heroes[0],b=r.beasts[15]
  Object.assign(r,{width:1000,height:1000,terrain:[]})
  r[reader]=backing(p,limit).read
  Object.assign(h,{x:58,y:47})
  for(const a of r.beasts)if(a!==b)Object.assign(a,{hp:0,spawn:100})
  Object.assign(b,{x:59,y:46,spawn:0,move:50,strike:50})
  return {w,p,r,b,h}
}

// A short dead end and a sealed pair, both within and straddling pages.
// The route between (31,12) and (31,14) must enter page 1 and come back.
export function shapes(){
  const rows=Array.from({length:40},() => Array(67).fill('#'))
  for(let x=1;x<=31;x++)rows[8][x]='.'
  for(let y=8;y<=12;y++)rows[y][31]='.'
  for(const [x,y] of [[2,9],[32,8],[6,4],[7,4],[31,4],[32,4],[32,12],[32,13],[32,14],[31,14],[33,15],[66,20],[0,21]])rows[y][x]='.'
  return rows
}
