// Render local data only. No simulation, combat rules or save decoder.
const el=id=>document.getElementById(id),map=document.querySelector('canvas'),pen=map.getContext('2d')
const say=t=>el('status').textContent=t
const text=(id,t)=>{if(el(id).textContent!==String(t))el(id).textContent=t}
const fresh=location.hash.slice(1)
history.replaceState(null,'',location.pathname)
const recall=k=>{try{return sessionStorage.getItem(k)||''}catch{return ''}}
const remember=(k,v)=>{try{sessionStorage.setItem(k,v)}catch{}}
const invite=fresh||recall('room')
if(fresh){remember('room',fresh);remember('controller','')}
let controller=fresh||performance.getEntriesByType('navigation')[0]?.type!=='reload'?'':recall('controller')
let binding,state,frameView,z=0,queue=[],head,goal,dir,attacking=false,joining=true,waiting=0,number=0,cache={},sync=true
let walkNumber=0,recovery
const messages={
  occupied:'A creature is on that tile.',
  blocked:'Choose another route or retry.',
  closed:'The route is closed. Choose a visible destination.',
  outside:'Choose a visible destination.',
  expired:'Movement input expired. Choose a destination or retry.'
}
function dismissWalk(){
  if(!recovery)return
  recovery=null
  const focused=[el('dismiss'),el('retry')].includes(document.activeElement)
  el('walkStop').hidden=true
  if(focused)map.focus?.({preventScroll:true})
}
function canRetry(v){
  if(!recovery||v.ctx!==recovery.ctx||v.area.arena||['outside','closed'].includes(recovery.reason))return false
  const {x,y}=recovery.goal,c=cellAt(v,x,y)
  return !!c&&!'#~O'.includes(c)&&!v.signs?.some(s=>s.closed&&s.x===x&&s.y===y)
}
function navigation(v){
  const nav=v.nav
  if(nav&&goal?.goal&&nav.id===walkNumber&&nav.ctx===v.ctx){
    if(nav.status==='stopped'){
      recovery={...nav,goal:goal.goal}
      text('walkWhy',messages[nav.reason])
      el('walkStop').hidden=false
    }
    goal=null
  }
  if(recovery)el('retry').disabled=!canRetry(v)
}
el('retry').onclick=()=>{
  if(active()&&canRetry(state.view))select({goal:recovery.goal})
}
el('dismiss').onclick=dismissWalk
function select(to){
  dismissWalk()
  goal=to
  if(to.goal)walkNumber++
}
let flashes=[],message='',lastRoutes='',lastKit='',stopped=false
const active=()=>!el('controls').disabled
function cancelGoal(){goal=null;dismissWalk()}
function clearMotion(){dir=null;cancelGoal();attacking=false}
// Keep the matching ground selection through frame assembly. No input
// gets sent while disabled. A disconnect or a changed context cancels it.
function resync(){
  if(!goal?.goal||!['wob-coop-6','wob-coop-7'].includes(protocol))return disable('Synchronizing…')
  dir=null;attacking=false;el('controls').disabled=true;say('Synchronizing…')
}
function disable(label){
  clearMotion();el('controls').disabled=true;say(label)
  if(protocol==='wob-coop-7')el('lesson').hidden=true
  text('returnHelp',label==='Already in use'?'This seat is active. Return to your first tab. Take control only to replace it.':
   label.startsWith('Reconnecting')?'Trying again. Check the connection and ask if the host stopped. After a restart use the new Friend or Host link.':
   label.includes('recovery')?'The host needs to retry or export the save.':'')
}
function once(cmd){
  if(!active()||waiting)return
  if(queue.length+(head?1:0)>=32)return text('note','Action queue full')
  queue.push(cmd)
}
function aim(e){
  if(!active())return
  const p=pick(frameView,map.getBoundingClientRect(),e),v=state.view
  if(!p||!visible(v.area,v.entities['h'+v.self.id],p))return
  const target=Object.entries(v.entities).find(([id,o])=>id.startsWith('b')&&o.x===p.x&&o.y===p.y)
  const gate=v.gates?.find(g=>g.x===p.x&&g.y===p.y)
  select(target?{prey:+target[0].slice(1),life:target[1].life}:gate?{travel:gate.to}:{goal:p})
}
function draw(){
  if(!state)return
  const {view:v}=state,h=v.entities['h'+v.self.id]
  const f=frameView=fit(camera(v.area,{...h,id:v.self.id},innerWidth<=760,z,frameView),h)
  const size=24
  if(map.width!==size*f.cols||map.height!==size*f.rows){map.width=size*f.cols;map.height=size*f.rows}
  pen.fillStyle='#081314';pen.fillRect(0,0,map.width,map.height)
  pen.font='bold 21px monospace';pen.textAlign='center';pen.textBaseline='middle'
  const X=x=>(x-f.x)*size,Y=y=>(y-f.y)*size
  function paint(p,bg,fg,glyph){
    const x=X(p.x),y=Y(p.y)
    if(bg){pen.fillStyle=bg;pen.fillRect(x,y,size,size)}
    if(glyph){pen.fillStyle=fg;pen.fillText(glyph,x+12,y+13)}
  }
  for(let y=Math.max(0,Math.floor(f.y));y<Math.min(f.height,f.y+f.rows);y++)
    for(let x=Math.max(0,Math.floor(f.x));x<Math.min(f.width,f.x+f.cols);x++){
      const c=v.area.arena?':':cellAt(v,x,y)
      if(!c)continue
      const wall=c==='#'||c==='O',water=c==='~',road=c===':'||c==='='
      const bg=wall?'#25483d':water?'#103d50':v.area.arena?'#30252a':road?'#3f4030':(x*13+y*7)%5?'#132c29':'#16302c'
      paint({x,y},bg,wall?'#548470':water?'#5caecc':road?'#928268':'#38554b',c==='.'?'·':c)
    }
  for(const f of v.fields??[])paint(f,'#684031','#ffbc78','*')
  for(const p of v.signs??[])paint(p,null,p.closed?"#ef9385":"#fcd382",p.closed?"×":p.visited?"✓":"◆")
  for(const g of v.gates??[])paint(g,'#214b50','#99eefe','◇')
  for(const [k,a] of Object.entries(v.entities))if(a!==h)paint(a,null,k[0]==='h'?'#dfc491':'#ff9586',a.glyph||'+')
  for(const q of v.shots)paint(q,null,'#fff4a1','•')
  paint(h,'#92edc4','#072820','@')
  if(v.magic)glyphs.draw(pen,{...f,size},v.magic.marks,v.magic.tells,v.magic.clock,performance.now(),true)
  flashes=flashes.filter(e=>e.end>performance.now())
  for(const e of flashes){
    pen.strokeStyle=e.kind==='hit'?'#ff8871':'#fcd382';pen.lineWidth=3
    pen.beginPath();pen.arc(X(e.x)+12,Y(e.y)+12,e.kind==='burst'?56:14,0,2*Math.PI);pen.stroke()
  }
}
function buttons(id,list,act){
  el(id).replaceChildren(...list.map(([label,cmd])=>{
    const b=document.createElement('button')
    b.textContent=label;b.onclick=()=>{if(active())act(cmd)}
    return b
  }))
}
function slotInfo(i){
  const build=state.view.self.build,node=build.slots[i]
  const remaining=node?(build.ready[node]??0)-state.tick:0
  return {node,remaining,enabled:!!node&&remaining<=0}
}
function render(next){
  const v=next.view,h=v.entities['h'+v.self.id],a=v.self
  if(state?.view.ctx!==v.ctx){
    if(v.magic)el('ink').close()
    clearMotion();frameView=null;flashes=[];queue=[]
  }
  navigation(v)
  if(goal?.prey!==undefined&&v.entities['b'+goal.prey]?.life!==goal.life||goal?.goal?.x===h.x&&goal.goal.y===h.y)goal=null
  if(next.outcome&&next.ack!==(state?.ack??0))message='Action '+next.outcome.seq+' · '+next.outcome.status
  if(head&&head.seq<=next.ack){
    if(v.magic&&next.outcome?.seq===head.seq&&head.cmd.startsWith('learn:')&&next.outcome.status==='applied')
      message='Learned '+glyphs.item(head.cmd.slice(6)).name+' · Open Rune tree (K) to equip for free.'
    if(v.magic&&next.outcome?.status==='rejected'&&/^(cast:|burst)/.test(head.cmd))
      message='Cast stopped. Check recovery and aim down an open lane.'
    head=null
  }
  if(waiting&&waiting<=next.ack)waiting=0
  if(!v.magic&&next.effects.some(e=>e.kind==='burst'))message='Burst · tick '+next.tick
  flashes.push(...next.effects.map(e=>({...e,end:performance.now()+340})))
  state=next
  text('returnHelp','')
  text('seat',(a.id===1?'Host':'Friend')+' · '+h.name)
  text('name',v.area.name);text('hero',h.name+' · Lv '+a.level);text('hp',h.hp+' / '+h.cap+' HP')
  text('coord','X '+h.x+'  Y '+h.y);text('time','Tick '+next.tick+' · Saved '+(next.durable??'—'))
  text('stats',a.kills+' kills · '+a.gold+' gold · '+a.points+' points · '+a.xp+' / '+needed(a)+' XP')
  el('health').max=h.cap;el('health').value=h.hp
  text('note',message);text('notice',next.notice)
  el('trial').disabled=!a.trial
  function cool(id,label,t,enabled=t<=0){
    el(id).disabled=!enabled
    text(id,label+(t>0?' '+(t/10).toFixed(1):''))
  }
  cool('burst','Burst',v.area.arena?v.pulse-v.age:a.burst-next.tick)
  for(let i=0;i<3;i++){
    const {node,remaining,enabled}=slotInfo(i)
    cool('s'+i,node?node.split(':').at(-1):'—',remaining,enabled)
  }
  const routes=(v.gates??[]).map(g=>['To '+g.to.split(':').at(-1),g.to])
  for(const [id,o] of Object.entries(v.entities))if(o.glyph==='E')routes.push(['Hunt '+o.name,{prey:+id.slice(1),life:o.life}])
  for(const p of v.signs??[])if(!p.closed)routes.push([(p.visited?'✓ ':'Walk to ')+p.name,{goal:{x:p.x,y:p.y}}])
  text('trail',(v.signs??[]).filter(p=>p.closed).map(p=>p.name+' closed').join(' · '))
  text('path',a.path?'Mastery · '+a.path:'')
  if(json(routes)!==lastRoutes){lastRoutes=json(routes);buttons('routes',routes,to=>select(typeof to==='string'?{travel:to}:to))}
  const {rank,cost,reason}=a.workshop,n=rank+1,button=el('forge')
  const why={full:'Fully reinforced',ore:'Need '+(cost-a.ore)+' more ore.',camp:'Return to your home camp.',duel:'Workshop unavailable during a duel.'}
  text('quote','Reinforcement · '+rank+'/3 · '+a.ore+' ore · Permanent for '+h.name+
    ' · Field +'+rank*2+(n<=3?' → +'+n*2:'')+' · Arena +'+rank+(n<=3?' → +'+n:'')+
    ' · '+(why[reason]||'Spend '+cost+' ore · '+(a.ore-cost)+' remaining'))
  button.hidden=rank===3
  button.disabled=!!reason||head?.cmd?.startsWith('forge:')||queue.some(c=>c.startsWith('forge:'))
  button.textContent='Strengthen to '+n+'/3 for '+cost+' ore'
  button.onclick=event=>{
    if(button.disabled||event?.detail>1)return
    button.disabled=true
    once('forge:'+rank)
  }
  const kit=['guard','power','drink','buy','sell','contract'].map(x=>[x,x]).concat(a.learn.map(n=>['Learn '+n.split(':').at(-1),'learn:'+n]))
  if(!v.area.arena){
    if(!a.path&&a.level>=3&&a.mastery>=12)kit.push(['Fury path','fury'],['Ward path','ward'])
    for(const id of Object.keys(a.build.ranks)){
      const targets=slotKinds[id]==='passive'?[3]:[0,1,2]
      for(const i of targets)if(a.build.slots[i]!==id)
        kit.push([id.split(':').at(-1)+' → '+(i===3?'P':i+1),'slot:'+i+':'+id])
    }
  }
  if(json(kit)!==lastKit){lastKit=json(kit);buttons('kit',kit,once)}
  draw()
  if(protocol==='wob-coop-7'||protocol==='wob-coop-6'){
    // Existing reserved seats. Name only the other character inside the camera.
    const ally=v.entities[a.id===1?'h4':'h1'],f=frameView
    const seen=ally&&!v.area.arena&&ally.x>=f.x&&ally.y>=f.y&&ally.x<f.x+f.cols&&ally.y<f.y+f.rows
    const camp=v.signs?.find(p=>p.name==='Ash Camp')
    text('together',v.area.arena?'':(seen?'Nearby · '+ally.name+'  ':'')+(camp?.visited?'✓ You visited Ash Camp':''))
  }
  if(v.magic)refreshGlyphs(v,a)
  if(/^Save paused|^Terrain|^Simulation|^Closing/.test(next.notice))disable('Paused · host recovery')
  else{el('controls').disabled=false;say('Connected')}
}
function zoom(){z=(z+1)%3;draw()}
el('zoom').onclick=zoom
el('trial').onclick=()=>once('trial')
el('burst').onclick=()=>state?.view.magic?openGlyph(-1):once('burst')
function castSlot(i){
  if(!state||!active()||!Number.isInteger(i)||i<0||i>=3)return
  if(state.view.magic){openGlyph(i);return}
  const {node,enabled}=slotInfo(i)
  if(enabled&&!el('s'+i).disabled)once('cast:'+i+':'+node)
}
for(let i=0;i<3;i++)el('s'+i).onclick=()=>castSlot(i)
map.onpointerdown=aim
function hold(b,fn){
  b.onpointerdown=e=>{if(active()){b.setPointerCapture(e.pointerId);fn(true)}}
  b.onlostpointercapture=()=>fn(false)
}
hold(el('attack'),x=>{attacking=x;if(x)cancelGoal()})
for(const b of document.querySelectorAll('[data-dir]'))hold(b,x=>{dir=x?b.dataset.dir.split(',').map(Number):null;cancelGoal()})
const directions={w:[0,-1],arrowup:[0,-1],s:[0,1],arrowdown:[0,1],a:[-1,0],arrowleft:[-1,0],d:[1,0],arrowright:[1,0]}
window.onkeydown=e=>{
  const k=e.key.toLowerCase()
  if(!active()||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
  if(state?.view.magic&&glyphKey(e,k))return
  if(Object.hasOwn(directions,k)){dir=directions[k];cancelGoal()}
  else if(k===' '){
    if(recovery&&[el('retry'),el('dismiss')].includes(e.target))return
    attacking=true;cancelGoal()
  }
  else if(k==='z')zoom()
  else if(k==='b')once('burst')
  else if(/^[1-3]$/.test(k))castSlot(+k-1)
  else return
  e.preventDefault()
}
window.onkeyup=e=>{if(dir===directions[e.key.toLowerCase()])dir=null;if(e.key===' ')attacking=false}
window.onblur=clearMotion
document.onvisibilitychange=clearMotion
window.onresize=draw
function reportStage(){}
async function send(data){
  const timer=new AbortController(),cancel=setTimeout(()=>timer.abort(),3000)
  try{
    const res=await fetch('/sync',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+invite},
      body:json({protocol,manifest,...data}),signal:timer.signal})
    if(!res.ok){
      if([400,403,409,413].includes(res.status)){stopped=true;disable(await res.text())}
      throw Error('Disconnected')
    }
    const raw=await res.text()
    check(raw.length<=262144)
    return JSON.parse(raw)
  }finally{clearTimeout(cancel)}
}
async function poll(){
  let delay=95
  try{
    if(joining){
      const j=await send({join:controller})
      if(j.conflict){
        stopped=true;disable('Already in use')
        el('take').hidden=false
        el('take').onclick=()=>{el('take').hidden=true;controller=j.offer;stopped=false;poll()}
        return
      }
      if(binding&&j.binding.split('/').slice(0,-1).join('/')!==binding.split('/').slice(0,-1).join('/'))head=null
      binding=j.binding;controller=j.control;remember('controller',controller)
      state=null;queue=[];cache={};joining=false;sync=true
      if(j.ack>=head?.seq)head=null
      waiting=j.waiting?j.ack+1:0
      disable('Synchronizing…')
    }
    if(active()&&!waiting&&!head&&queue.length)head={seq:state.ack+1,ctx:state.view.ctx,rev:state.rev,cmd:queue.shift()}
    const a=goal||{dx:dir?.[0]||0,dy:dir?.[1]||0,attack:attacking}
    const raw=await send({binding,control:controller,rev:sync?0:state.rev,cursor:state?.cursor??0,
      part:cache.transfer?.part??'',index:cache.transfer?.items.length??0,
      input:active()?{n:++number,ctx:state.view.ctx,a,...(a.goal&&['wob-coop-6','wob-coop-7'].includes(protocol)&&!state.view.area.arena?{walk:walkNumber}:{})}:null,order:active()?head??null:null})
    let phase='READ'
    try{
      const m=assemble(cache,raw,binding,performance.now())
      if(m){
        phase='WORLD'
        const next=apply(state,m,binding)
        phase='DRAW'
        if(next!==state){
          render(next)
          reportStage(active()?'LIVE':'PAUSE')
        }
        sync=false
      }else{reportStage('PART');resync();delay=0}
    }catch{reportStage(phase);cache={};sync=true;resync()}
  }catch{
    if(!stopped){joining=true;disable('Reconnecting…');delay=1000}
  }finally{if(!stopped)setTimeout(poll,delay)}
}
if(invite)poll()
else disable('Open a private invitation from the host.')
