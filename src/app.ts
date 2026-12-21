import { HZ, MAX, tick, createWorld, switchHero, trial, ready, day, upgrade, player, maxHP, needed, validName, region, install } from './engine.ts'
import { data, gates, dist, open, spec, species, bundled } from './regions.ts'
import type { Pack } from './regions.ts'
import type { XY } from './regions.ts'
import type { World, Action } from './engine.ts'
import { load, save, decode, SAVE_LIMIT } from './storage.ts'
import { logo, icon, champion, vista } from './art.ts'
import { background, paint } from './world.ts'
import type { Visual } from './world.ts'

const el=(id:string)=>document.getElementById(id)!
const canvas=(id:string)=>el(id) as HTMLCanvasElement
const modal=el('modal') as HTMLDialogElement
const map=canvas('map'),panel=el('panel'),screenTitle=el('title')
const {elements,factions}=data
const pic=(id:string)=>'<canvas width="16" height="16" aria-hidden="true" data-icon="'+id+'"></canvas>'
const btn=(action:string,label:string,cls='')=>'<button type="button" data-act="'+action+'" class="'+cls+'">'+label+'</button>'
const heading=(text:string)=>'<h2>'+text+'</h2><div class="rule">'+pic('crown')+'</div>'
const html=(text:string)=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const pressed=(on:boolean)=>' aria-pressed="'+on+'"'
function icons(root:Element=document.body){
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-icon]').forEach(c=>{
    if(!c.dataset.drawn){icon(c.getContext('2d')!,c.dataset.icon!);c.dataset.drawn='1'}
  })
}
let world:World|undefined, cached:World|undefined, shifted=false
let race=0,affinity=0,draft='Rowan',leave:'auto'|'dormant'='auto'
let ascii=false,music=false,audio:AudioContext|undefined
let base:HTMLCanvasElement,effects:Visual[]=[],goal:XY|undefined,prey:number|undefined
let route:string|undefined
let next:Action={},held=new Set<string>(),last=0,lag=0,artFrame=0,noticeUntil=0
const names=['Rowan','Isla','Caspian','Arden','Zara','Kestrel','Emrys','Rhea','Elio','Nyra','Iris','Galen','Sorrel','Aster','Lyn','Vale']
const randomName=()=>names.filter(n=>n!==draft&&!world?.heroes.some(h=>h.name===n)).sort(()=>Math.random()-.5)[0]||'Hero'
const paused=()=>modal.open||!screenTitle.hidden||document.hidden
function tone(freq=440,length=.08){
  if(!music)return
  try{
    audio??=new AudioContext()
    const osc=audio.createOscillator(),volume=audio.createGain()
    osc.type='triangle';osc.frequency.value=freq
    osc.connect(volume);volume.connect(audio.destination)
    volume.gain.value=.08;volume.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+length)
    osc.start();osc.stop(audio.currentTime+length)
  }catch{music=false}
}
function setSound(){
  const b=el('tools').querySelector('button')!
  b.innerHTML=pic(music?'sound':'mute')
  b.title=music?'Mute sound':'Enable sound'
  b.setAttribute('aria-label',b.title);icons(b)
}
function resize(){
  const c=canvas('scene'),a=canvas('hero')
  if(screenTitle.hidden)return
  a.height=c.height=240
  a.width=c.width=Math.max(292,Math.min(720,Math.round(240*c.clientWidth/c.clientHeight)))
  vista(c.getContext('2d')!,c.width,c.height)
  animateHero(performance.now())
}
function animateHero(t:number){
  const a=canvas('hero'),ctx=a.getContext('2d')!
  ctx.clearRect(0,0,a.width,a.height)
  champion(ctx,a.width,t,race,affinity,elements[affinity].color)
}
const owner=()=>world?player(world):undefined
function showTitle(creating=false){
  if(modal.open)modal.close()
  screenTitle.hidden=false;el('play').hidden=true
  window.scrollTo(0,0)
  if(!creating&&cached){
    const h=player(cached)
    race=h.race;affinity=h.affinity
    panel.innerHTML=heading('Continue in '+html(spec(region(cached)).name))+'<h3>'+html(h.name)+' · Lv. '+h.level+'</h3><p>'+factions[race].name+' · '+elements[affinity].name+' · Day '+day(cached)+'</p>'+
      btn('resume','Continue journey '+pic('arrow'),'primary')+'<div class="sub">'+btn('replace','New world','link')+' · '+btn('import','Import save','link')+'</div>'
  }else{
    const choice=(items:{name:string}[],act:string,selected:number)=>items.map((n,i)=>
      '<button type="button" data-act="'+act+i+'"'+pressed(i===selected)+'>'+pic(n.name)+n.name+'</button>').join('')
    panel.innerHTML=heading(shifted?'A new legacy':'Create your hero')+
      '<form id="creator"><label for="heroName">Name</label><div class="input"><input id="heroName" value="'+html(draft)+'" maxlength="16" autocomplete="off" spellcheck="false" required>'+
      '<button type="button" title="Random name" aria-label="Random name" data-act="roll">'+pic('die')+'</button></div>'+
      '<div class="label">Race</div><div class="choices" id="races">'+choice(factions,'race',race)+'</div><p id="raceInfo" class="desc"></p>'+
      '<div class="label">Element</div><div class="choices elements" id="elements">'+choice(elements,'elem',affinity)+'</div><p id="elemInfo" class="desc"></p>'+
      '<p id="error" class="error" role="alert"></p><button class="primary" type="submit">'+(shifted?'Switch hero':'Enter the Vale')+' '+pic('arrow')+'</button></form>'+
      '<div class="sub">'+(shifted?btn('cancel','Cancel switch','link'):cached?btn('back','Keep current world','link'):btn('import','Import save','link'))+'</div>'
    ;(el('heroName') as HTMLInputElement).oninput=e=>{draft=(e.target as HTMLInputElement).value}
    el('creator').onsubmit=e=>{
      e.preventDefault()
      const name=draft.trim()
      if(!validName(name)){el('error').textContent='Start with a letter or number. Use up to 16 letters, spaces, digits, apostrophes or hyphens.';return}
      if(shifted&&world){
        if(!switchHero(world,{name,race,affinity},leave)){
          el('error').textContent='That name is in use. Choose another.';return
        }
        start(world)
      }else{
        const fresh=createWorld(Math.floor(Math.random()*4294967296),name,race,affinity,globalThis.crypto?.randomUUID?.())
        install(fresh,bundled)
        start(fresh)
      }
    }
    selectHero()
  }
  resize();icons(panel)
}
function selectHero(){
  el('races').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===race)))
  el('elements').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===affinity)))
  el('raceInfo').textContent=race?'Feral instinct grants +3 damage up close.':'Steady aim grants +3 damage at range.'
  el('elemInfo').innerHTML='<b style="color:'+elements[affinity].color+'">'+elements[affinity].skill+'</b> · '+elements[affinity].effect
  animateHero(performance.now())
}
function notify(msg:string,duration=3000){
  el('notice').textContent=msg
  noticeUntil=performance.now()+duration
}
function clearInput(){
  held.clear();next={};route=undefined;prey=undefined;goal=undefined;lag=0
}
function persist(){
  if(!world||!screenTitle.hidden)return
  try{
    save(localStorage,world)
    el('saved').textContent='Saved locally';el('saved').style.color=''
  }catch{
    el('saved').textContent='Unsaved · Export';el('saved').style.color='#ffa686'
  }
}
function start(w:World,terrain=background(w,ascii)){
  world=cached=w;shifted=false
  if(modal.open)modal.close()
  screenTitle.hidden=true;el('play').hidden=false
  window.scrollTo(0,0)
  clearInput();effects=[];base=terrain
  map.width=terrain.width;map.height=terrain.height
  map.setAttribute('aria-label',spec(region(w)).name+'. Tap a gate to travel or a foe to hunt.')
  const h=player(w)
  const face=canvas('face').getContext('2d')!
  face.clearRect(0,0,16,16);icon(face,factions[h.race].name)
  el('attack').innerHTML=pic(elements[h.affinity].name)+'Attack <kbd>Space</kbd>'
  icons(el('attack'));tone(520,.3)
  update();draw(performance.now());persist()
  notify(w.tick===0?'Hunt monsters to reach level 3 and claim a crown.':'Playing as '+h.name,3200)
  map.focus({preventScroll:true})
}
function change(id:string,text:string){
  const target=el(id)
  if(target.dataset.label!==text){target.innerHTML=text;target.dataset.label=text}
}
function update(){
  if(!world)return
  const w=world,h=player(w)
  const remaining=Math.max(0,Math.ceil((h.burst-w.tick)/10))
  change('name',html(h.name)+' · Lv. '+h.level)
  change('info',factions[h.race].name+' / '+elements[h.affinity].name)
  change('place',html(spec(region(w)).name))
  change('day','Day '+day(w))
  change('hpText',h.hp+' / '+maxHP(h)+' HP')
  change('xpText',h.xp+' / '+needed(h)+' XP')
  el('hp').style.width=(100*h.hp/maxHP(h))+'%'
  el('xp').style.width=(100*h.xp/needed(h))+'%'
  change('burst',(remaining?'Burst · '+remaining+'s':'Burst')+' <kbd>Q</kbd>')
  ;(el('burst') as HTMLButtonElement).disabled=remaining>0
  change('skills','Skills'+(h.points?' +'+h.points:'')+' <kbd>K</kbd>')
  el('skills').classList.toggle('selected',h.points>0)
  change('crowns',(w.crowns.includes(h.id)?'Ruler':ready(w,h)?'Challenge':'Crowns')+' <kbd>C</kbd>')
  el('crowns').classList.toggle('selected',ready(w,h)&&!w.crowns.includes(h.id))
  change('tip',window.innerWidth<=760?'Tap ground to move or a foe to hunt.':'WASD to move · Hold Space to attack · Click a foe to hunt · Esc for menu')
}
function draw(t:number){
  if(!world)return
  const h=player(world),r=region(world),W=r.width
  effects=effects.filter(f=>t-f.time<600)
  paint(map.getContext('2d')!,base,world,ascii,t,effects,goal||(prey!==undefined?r.beasts[prey]:undefined))
  const max=map.clientWidth-el('field').clientWidth
  const offset=Math.max(0,Math.min(max,(h.x+.5)*map.clientWidth/W-el('field').clientWidth/2))
  map.style.transform='translateX(-'+Math.round(offset)+'px)'
}
function advance(t:number){
  const w=world!,h=player(w),prior=w.news[0],fall=h.falls,lvl=h.level
  const priorRegion=h.regionId
  const input:Action={...next,goal,prey,travel:route}
  next={}
  const dir=[...held].reverse().find(k=>moves[k])
  if(dir)[input.dx,input.dy]=moves[dir]
  if(held.has(' '))input.attack=true
  const fx=tick(w,input)
  if(h.regionId!==priorRegion){start(w);notify('Entered '+spec(region(w)).name);return}
  if(prey!==undefined&&region(w).beasts[prey].spawn)prey=undefined
  if(goal&&dist(goal,h)===0)goal=undefined
  if(h.falls!==fall){clearInput();notify('Recovered at camp. Your progress is safe.')}
  else if(h.level!==lvl){tone(784,.45);notify('Level '+h.level+'! Open Skills to spend a point.')}
  else if(w.news[0]!==prior&&/title/.test(w.news[0].msg))notify(w.news[0].msg)
  if(fx.some(e=>e.kind==='cast'))tone(310,.14)
  if(input.attack&&!fx.some(e=>e.kind==='cast')&&h.cooldown<=w.tick&&prey===undefined&&t>noticeUntil)notify('No clear target within 6 tiles. Click a foe to hunt.',1500)
  for(const e of fx)effects.push({...e,time:t})
  if(w.tick%50===0||h.level!==lvl||h.falls!==fall)persist()
  update()
}
function frame(now:number){
  const delta=Math.min(400,now-last);last=now
  if(!screenTitle.hidden){
    if(now-artFrame>66){animateHero(now);artFrame=now}
  }else if(!paused()){
    lag+=delta
    while(lag>=1000/HZ){lag-=1000/HZ;advance(now)}
    if(now>noticeUntil&&el('notice').textContent)el('notice').textContent=''
    if(now-artFrame>32){draw(now);artFrame=now}
  }
  requestAnimationFrame(frame)
}
function dialog(title:string,body:string,checkpoint=true){
  clearInput()
  if(checkpoint)persist()
  modal.innerHTML='<button class="x" data-act="close" aria-label="Close">×</button>'+heading(title)+body
  icons(modal)
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
function guide(){
  dialog('Field guide','<h3>Travel</h3><p>Open Travel with M or tap a blue gate (&gt;). The hero walks to the crossing. Click another tile to cancel. Gates connect regions in both directions. Existing worlds can enable Ember Reach in Travel.</p><h3>Win a crown</h3><p>Hunt the creatures with red marks to earn XP. At level 3, open Crowns to claim a vacant title or challenge its holder. You can keep playing as ruler.</p>'+
    '<h3>Explore and fight</h3><p>Move with WASD, arrows or a tap. Cross water on bridges. Click a creature to chase it and cast until it falls. Hold Space for the nearest clear shot within 6 tiles. Q releases a burst within 3 tiles every 6 seconds.</p>'+
    '<p>Humans hit harder at 4–6 tiles. Demons hit harder at 1–2 tiles. Trees and rocks block magic. Heal at your starting camp. Defeat returns you there with all progress intact.</p>'+
    '<h3>Leave a legacy</h3><p>Press L to create or reclaim a hero. Let the previous hero roam and earn a title or keep them safely dormant. The world pauses in menus and while closed.</p>'+
    '<p>K opens Skills, C opens Crowns, and Esc pauses. In ASCII mode, @ marks you, H and D roam, s, b and w are foes, + marks a camp, and = marks a bridge.</p>'+
    btn('close','Got it','primary'))
}
function menu(){
  dialog('Paused','<p style="text-align:center">Day '+day(world!)+' · World '+world!.seed+'</p><div class="stack">'+
    btn('close','Resume','primary')+btn('guide','Field guide')+btn('view',ascii?'Switch to pixel art':'Switch to ASCII')+
    btn('sound',music?'Mute sounds':'Enable sounds')+btn('export','Export world')+btn('import','Import world')+
    btn('home','Save and return to title')+'</div><p>'+el('saved').textContent+'. Export a copy before moving the HTML file or clearing browser data.</p>')
}
function skills(){
  const h=owner()!,name=factions[h.race].discipline
  dialog(name,'<p>'+html(h.name)+' · Level '+h.level+' · '+h.kills+' kills · '+h.points+' free points</p><p>Each level gives one skill point.</p>'+
    ['power','guard'].map((k,i)=>'<div class="row"><div><b>'+(i?(h.race?'Iron hide':'Fortitude'):(h.race?'Fangs':'Precision'))+' · '+(i?h.guard:h.power)+'</b><small>'+(i?'+20 maximum HP':'+3 attack damage · max 4')+'</small></div>'+
      '<button data-act="'+k+'"'+(!h.points||!i&&h.power>=4?' disabled':'')+'>Train</button></div>').join('')+
    '<h3>'+elements[h.affinity].skill+'</h3><p>'+elements[h.affinity].effect+' '+(h.race?'Bonus damage within two tiles.':'Bonus damage from four tiles away.')+'</p>'+btn('close','Return to the world','primary'))
}
function crowns(){
  const w=world!,h=player(w)
  const king=w.crowns[h.faction]===h.id
  const msg=king?'You hold the title. Your rivals can challenge you.':h.level<3?'Reach level 3 to challenge for your faction’s title.':
    !ready(w,h)?'Next challenge in '+Math.ceil((h.trial-w.tick)/10)+' seconds.':''
  dialog('The two crowns',factions.map((f,i)=>{
    const ruler=w.heroes.find(a=>a.id===w.crowns[i])
    return '<div class="row"><div><b>'+f.title+'</b><small>'+f.name+' realm</small></div><div>'+(ruler?html(ruler.name)+' · Lv. '+ruler.level:'Vacant')+'</div></div>'
  }).join('')+'<p>Vacant titles are claimed immediately. Contested trials compare level, spent points and a random roll. Level and skill bonuses stop growing at 10. Ties favour the ruler. A loss costs 30 seconds of recovery.</p>'+
    (msg?'<p>'+msg+'</p>':btn('trial',w.crowns[h.faction]?'Challenge ruler':'Claim title','primary'))+
    '<h3>World chronicle</h3><div id="events">'+w.news.map(n=>'<p><em>D'+(1+Math.floor(n.time/600))+'</em>'+html(n.msg)+'</p>').join('')+'</div>')
}
function legacy(){
  const w=world!,h=player(w)
  const list=w.heroes.map(a=>'<div class="row"><div><b>'+html(a.name)+(w.crowns.includes(a.id)?' ♛':'')+' · Lv. '+a.level+'</b><small>'+factions[a.race].name+' / '+elements[a.affinity].name+' · '+a.kills+' kills</small><small>'+html(spec(region(w,a)).name)+' · '+a.persona+'</small><small>'+a.wins+' reigns · '+a.falls+' defeats</small></div>'+
    (a===h?'You':a.owned?'<div><small>'+ (a.mode==='auto'?'Roaming':'Dormant')+'</small>'+btn('take'+a.id,'Reclaim')+'</div>':'NPC')+'</div>').join('')
  dialog('Your legacy',list+'<h3>When you switch</h3><p>Choose what happens to '+html(h.name)+'.</p><div class="pair">'+
    btn('auto','Roam freely',leave==='auto'?'selected':'')+btn('dormant','Go dormant',leave==='dormant'?'selected':'')+'</div><p>'+
    (leave==='auto'?'Your hero hunts, spends points, can fall in battle and can win or lose a crown.':'Your hero stops acting and gives up any title. Their skills, stats and history stay intact.')+'</p>'+
    (w.heroes.length<MAX+2?btn('newhero','Create another hero','primary'):'<p>This world holds eight playable heroes.</p>'))
}
function exportWorld(){
  if(!world)return
  const url=URL.createObjectURL(new Blob([JSON.stringify(world)],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url;a.download='Vale-'+world.seed+'-day-'+day(world)+'.wob.json'
  a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)
}
let imported:{world:World,terrain:HTMLCanvasElement}|undefined
const picker=el('import') as HTMLInputElement
picker.onchange=async()=>{
  const file=picker.files?.[0]
  if(!file)return
  picker.value=''
  try{
    if(file.size>SAVE_LIMIT)throw Error()
    const candidate=decode(await file.text())
    // Prepare the map before offering to switch. Neither preview nor rejection rotates saves.
    imported={world:candidate,terrain:background(candidate,ascii)}
    dialog('Import world','<p>'+html(player(candidate).name)+' · Day '+day(candidate)+'</p><p>This replaces the current local world. Export any world you want to keep before importing.</p>'+btn('confirmImport','Use imported world','primary'),false)
  }catch{
    imported=undefined
    dialog('Cannot import','<p>The save could not be loaded or drawn. Your world is unchanged.</p>'+btn('close','Close','primary'),false)
  }
}
const moves:Record<string,[number,number]>={w:[0,-1],s:[0,1],a:[-1,0],d:[1,0],arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]}
const packInput=el('packInput') as HTMLInputElement
let staged:World|undefined
function walkTo(id:string){
  const w=world!
  if(!gates(w.regions,region(w).id).some(g=>g.to===id))return
  clearInput()
  if(modal.open)modal.close()
  route=id
  notify('Walking to the gate · Move to cancel')
}
function atlas(){
  const w=world!,r=region(w)
  const exits=gates(w.regions,r.id)
  dialog('World atlas','<p>Walk to a gate to travel. Move manually to cancel.</p>'+
    w.regions.map(area=>{
      const d=spec(area),here=area===r
      const count=w.heroes.filter(h=>h.regionId===area.id&&h.mode!=='dormant').length
      const action=here?'Here':exits.some(g=>g.to===area.id)?btn('gate-'+area.id,'Travel'):'Indirect'
      return '<div class="row"><div><b>'+html(d.name)+'</b><small>'+d.width+' × '+d.height+' · '+count+' present</small></div>'+action+'</div>'
    }).join('')+'<h3>Region packs</h3><p>New regions attach to this world. Existing terrain stays intact.</p><div class="stack">'+
    (w.regions.some(a=>a.pack?.id===bundled.id)?'':btn('bundled','Add Ember Reach'))+
    btn('addpack','Import a map pack')+'</div>')
}
function previewPack(p:Pack){
  try{
    const copy=structuredClone(world!)
    const area=install(copy,p)
    staged=decode(JSON.stringify(copy))
    dialog('Add region','<h3>'+html(spec(area).name)+'</h3><p>'+html(p.id)+' · version '+p.version+'<br>'+area.width+' × '+area.height+' · '+area.beasts.length+' creatures</p><p>This adds a gate in '+html(spec(copy.regions.find(a=>a.id===p.link.from)!).name)+' and includes the pack in future saves.</p>'+btn('install','Add to this world','primary'),false)
  }catch{
    staged=undefined
    dialog('Cannot add region','<p>The pack conflicts with this world, needs a different version, or contains invalid terrain or definitions. No changes were made.</p>',false)
  }
}
packInput.onchange=async()=>{
  const file=packInput.files?.[0]
  if(!file)return
  packInput.value=''
  try{
    if(file.size>32000)throw Error()
    previewPack(JSON.parse(await file.text()))
  }catch{dialog('Cannot add region','<p>Choose a map pack JSON file under 32 KB.</p>',false)}
}
function action(id:string){
  tone()
  if(id.startsWith('race')){race=Number(id.slice(4));selectHero();return}
  if(id.startsWith('elem')){affinity=Number(id.slice(4));selectHero();return}
  if(id.startsWith('gate-')){walkTo(id.slice(5));return}
  if(id.startsWith('take')&&world){
    if(switchHero(world,{id:Number(id.slice(4))},leave))start(world)
    return
  }
  switch(id){
    case 'roll':draft=randomName();(el('heroName') as HTMLInputElement).value=draft;break
    case 'sound':music=!music;tone(640,.2);setSound();if(modal.open)menu();break
    case 'guide':guide();break
    case 'close':modal.close();break
    case 'resume':if(cached)start(cached);break
    case 'home':persist();showTitle();break
    case 'replace':dialog('New world','<p>Entering a new world will replace this local save. Continue your current journey and use Menu to export it first if you want to keep a copy.</p>'+btn('create','Create a new world','primary'));break
    case 'create':race=0;affinity=0;draft=randomName();showTitle(true);break
    case 'back':showTitle();break
    case 'import':picker.click();break
    case 'confirmImport':if(imported){start(imported.world,imported.terrain);imported=undefined}break
    case 'export':exportWorld();break
    case 'menu':menu();break
    case 'view':ascii=!ascii;base=background(world!,ascii);draw(performance.now());modal.close();break
    case 'skills':skills();break
    case 'guard':case 'power':upgrade(owner()!,id);update();skills();break
    case 'crowns':crowns();break
    case 'trial':trial(world!,owner()!);update();crowns();break
    case 'travel':atlas();break
    case 'bundled':previewPack(bundled);break
    case 'addpack':packInput.click();break
    case 'install':if(staged){start(staged);staged=undefined;atlas()}break
    case 'legacy':legacy();break
    case 'dormant':case 'auto':leave=id;legacy();break
    case 'newhero':shifted=true;draft=randomName();race=1-owner()!.race;affinity=(owner()!.affinity+1)%4;showTitle(true);break
    case 'cancel':start(world!);break
    case 'attack':next.attack=true;break
    case 'burst':next.burst=true;break
  }
}
document.addEventListener('click',event=>{
  const b=(event.target as Element).closest<HTMLButtonElement>('button[data-act]')
  if(b&&!b.disabled)action(b.dataset.act!)
})
modal.addEventListener('click',e=>{
  const r=modal.getBoundingClientRect()
  if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close()
})
modal.addEventListener('close',()=>{
  if(!modal.open){imported=undefined;staged=undefined}
  if(screenTitle.hidden)map.focus({preventScroll:true})
})
map.addEventListener('click',e=>{
  if(paused()||!world)return
  const r=map.getBoundingClientRect(),place=region(world),W=place.width,H=place.height
  const p={x:Math.floor((e.clientX-r.left)*W/r.width),y:Math.floor((e.clientY-r.top)*H/r.height)}
  route=undefined
  const door=gates(world.regions,place.id).find(g=>!dist(g,p))
  if(door){walkTo(door.to);return}
  const b=place.beasts.find(a=>!a.spawn&&dist(p,a)===0)
  if(b){prey=b.id;goal=undefined;notify('Hunting '+species(place,b.kind).name,1000)}
  else if(open(place,p)){goal=p;prey=undefined}
  else notify('Blocked. Use paths and bridges.',1200)
})
window.addEventListener('keydown',e=>{
  if(modal.open||!screenTitle.hidden||e.ctrlKey||e.metaKey||e.altKey)return
  const k=e.key.toLowerCase()
  if(moves[k]||k===' '){
    e.preventDefault()
    if(!e.repeat){
      held.add(k)
      if(k===' ')next.attack=true
      else{route=undefined;prey=undefined;goal=undefined;[next.dx,next.dy]=moves[k]}
    }
  }else if(!e.repeat){
    const key:Record<string,string>={q:'burst',k:'skills',c:'crowns',l:'legacy',m:'travel',escape:'menu'}
    if(key[k]){e.preventDefault();action(key[k])}
  }
})
window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()))
window.addEventListener('resize',()=>{resize();if(world&&screenTitle.hidden){update();draw(performance.now())}})
window.addEventListener('blur',()=>{clearInput();persist()})
document.addEventListener('visibilitychange',()=>{clearInput();last=performance.now();persist()})
window.addEventListener('pagehide',persist)
try{cached=load(localStorage)?.w}catch{ /* The export button still works without storage. */ }
logo(canvas('logo').getContext('2d')!)
setSound();showTitle();icons();requestAnimationFrame(frame)
