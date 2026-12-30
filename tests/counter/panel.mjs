// One CSV row per fight. Field order also fixes the replay selector.
import {basis,open,advance,contract} from './lab.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const {N=259,LOCK='',GAP=10,ANGLE='',MIRROR='',PLAYER='NN',DELAY=1,ONE='',PERSONA='Explorer',CHANNEL=100,TRACE='',WOUNDED='',LAYOUT=''}=process.env
const control=PLAYER!=='NN'?(await import('./player.mjs')).order:null
const noop=new Map()
const cases={corner:[0,0,10,0],vertical:[7,0,7,8],wall:[0,4,10,4],off:[2,1,12,7]}
console.log('level,build,rank,path,offset,swap,role,mirror,hid,did,hp,dp,hcap,dcap,age,out,title,dispute,follow,pursuit,hShot,hSpell,hPulse,dShot,dSpell,dPulse,close,far,wall,reverse,first')
for(const rank of contract.ranks)for(const [level,build] of contract.builds)for(const path of contract.paths){
 const key=[level,build,rank,path||'-'].join('/')
 if(ONE&&!ONE.startsWith(key+'/'))continue
 const trained=basis(level,build,path,rank,PERSONA,+CHANNEL)
 if(WOUNDED)for(const h of trained)h.hp=45
 if(LAYOUT==='tier')trained[1]=basis(5,'1234',path,rank)[1]
 if(LAYOUT==='HH')trained[1]=trained[0]
 if(LAYOUT==='DD')trained[0]=trained[1]
 if(LAYOUT==='alt')trained.splice(0,2,...basis(level,level===3?'1p':level===5?'134p':'1234pppgggg',path,rank))
 for(let offset=0;offset<N;offset++)for(let flip=0;flip<2;flip++)for(let role=0;role<2;role++){
  if(ONE&&ONE!==[key,offset,flip,role].join('/'))continue
  const mirror=+(LOCK?Math.floor(offset/3)%2:!!MIRROR)
  let coords=cases[ANGLE]||[7-GAP/2,4,7+GAP/2,4]
  if(mirror)coords=[...coords.slice(2),...coords.slice(0,2)]
  const state=open(trained,offset,flip,role,coords,LOCK?contract.locked.ids[offset%3]:contract.development.ids)
  const {d,p,q,audit,pair}=state
  let win=0,close=0,far=0,wall=0,rev=0,first=0
  const tape=TRACE?[]:null
  const queue=[]
  let pp,qq,prior=-1,priorQ=-1
  while(!win){
   const a=p.y*15+p.x,b=q.y*15+q.x
   const input=control?control(state,PLAYER,+DELAY,queue):noop
   win=advance(state,input,tape)
   const gap=Math.max(Math.abs(p.x-q.x),Math.abs(p.y-q.y))
   close+=+(gap<=2);far+=+(gap>4)
   wall+=+(p.x===0||p.x===14||q.x===0||q.x===14||!p.y||p.y===8||!q.y||q.y===8)
   pp=p.y*15+p.x;qq=q.y*15+q.x
   if(pp!==a){rev+=+(prior===pp);prior=a}
   if(qq!==b){rev+=+(priorQ===qq);priorQ=b}
   if(!first&&(p.hp<p.cap||q.hp<q.cap))first=d.age
   assert(d.age<=240)
  }
  assert.equal(win,Math.max(p.hp,0)*q.cap>Math.max(q.hp,0)*p.cap?p.id:Math.max(q.hp,0)*p.cap>Math.max(p.hp,0)*q.cap?q.id:d.fighters[1].id)
  if(process.env.OBS!=='0'){
   assert.equal(p.cap-p.hp,audit.damage[0]+audit.damage[1]+audit.damage[2])
   assert.equal(q.cap-q.hp,audit.damage[3]+audit.damage[4]+audit.damage[5])
  }
  const result=p.hp<=0?q.hp<=0?'X':'D':q.hp<=0?'H':'T'
  console.log([level,build,rank,path||'-',offset,flip,role,mirror,p.id,q.id,p.hp,q.hp,p.cap,q.cap,d.age,result,win===p.id?'H':'D',audit.disputes,audit.follow,audit.pursuit,...audit.damage,close,far,wall,rev,first].join(','))
  if(tape)writeFileSync(TRACE,JSON.stringify(tape))
 }
}
