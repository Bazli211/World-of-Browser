import { banner, diplomacy, story, totals } from './chronicle.ts'
import { dayAt, legitimacy, nextContest } from './civ.ts'
import { quote } from './reinforcement.ts'
import { hotkey, skillTree } from './skillview.ts'
import moonrise from '../content/packs/moonrise.json' with { type: 'json' }
import { factionsIn, elementsIn, affinityOf, creature } from './extensions.ts'
import type { Addon } from './extensions.ts'
import { selectPet, petName, restorePet, importPet } from './pets.ts'
import { duelFor, ring } from './arena.ts'
import { command, atCamp, HZ, MAX, tick, createWorld, switchHero, ready, day, player, maxHP, needed, validName, region, install } from './engine.ts'
import { data, gates, dist, open, occupant, quarry, spec, bundled } from './regions.ts'
import type { Pack } from './regions.ts'
import type { XY } from './regions.ts'
import type { World, Action } from './engine.ts'
/* #standard
import { stagePack, load, save, decode, originals, upgrading, SAVE_LIMIT } from './storage.ts'
#classic */
import { stagePack, inspect, rotate, matches, decode, originals, upgrading, SAVE_LIMIT } from './storage.ts'
import type { Writer } from './storage.ts'
// #end
import { logo, icon, champion, vista } from './art.ts'
import { camera, pick } from './camera.ts'
import type { Frame } from './camera.ts'
import { background, paint, paintArena, visibleBlade, toggleSteel } from './world.ts'
import type { Visual } from './world.ts'

/* #standard
import { siteList, trailWatch } from './trails.ts'
import { signpost } from './frontier.ts'
import { campbook } from './campbook.ts'
import { panelFor } from './runepanel.ts'
import { book as spells, origins, source } from './runes.ts'
import { previewAim, warning } from './aim.ts'
import { ground, reachable } from './regions.ts'
#end */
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
let pending:string|undefined,resumeSource:string|undefined,unavailable='',selection=0
let copies:string[]=[]
let world:World|undefined, cached:World|undefined, shifted=false,recovery=false,older=false
let race=0,affinity=0,draft='Rowan',leave:'auto'|'dormant'='auto'
let ascii=false,music=false,audio:AudioContext|undefined
let view:Frame|undefined,zoom=0
let base:HTMLCanvasElement,effects:Visual[]=[],goal:XY|undefined,prey:number|undefined
let route:string|undefined
let next:Action={},held=new Set<string>(),last=0,lag=0,artFrame=0,noticeUntil=0
const names=['Rowan','Isla','Caspian','Arden','Zara','Kestrel','Emrys','Rhea','Elio','Nyra','Iris','Galen','Sorrel','Aster','Lyn','Vale']
const randomName=()=>names.filter(n=>n!==draft&&!world?.heroes.some(h=>h.name===n)).sort(()=>Math.random()-.5)[0]||'Hero'
/* #standard
const paused=()=>book.busy||modal.open||!screenTitle.hidden||document.hidden
#classic */
const paused=()=>modal.open||!screenTitle.hidden||document.hidden
// #end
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
/* #standard
  if(strict){champion(ctx,a.width,t,race,0,origins[race].color);return}
#end */
  champion(ctx,a.width,t,race,affinity,(elements[affinity]??elementsIn(cached!)[affinity]).color)
}
const owner=()=>world?player(world):undefined
const recoveryLink=()=>copies.length?btn('previous','Previous version saves','link'):''
/* #standard
const tracker=trailWatch()
let strict=false,scriptBook,aiming,atDoor=false
modal.addEventListener('cancel',e=>{if(atDoor)e.preventDefault()})
function welcomeTrial(w,h,d){
  atDoor=true
  el('notice').textContent=''
  const rune=origins[h.race],signature=html(lens.list(h)[0].name)
  modal.innerHTML=heading('Crown trial paused')+
    '<div class="pledge" style="--ink:'+rune.color+'"><strong>'+rune.glyph+' '+html(rune.name)+'</strong>'+
    '<small>Origin · '+(h.race?'Demon':'Human')+' &nbsp; Faction · '+html(factionsIn(w)[h.faction].name)+'</small></div>'+
    '<p>A pledge changes your faction. Your Soul Rune stays yours.</p>'+
    '<p>Tap a tile or use the arrows to move. Tap Attack or hold Space to fire. Tap <b>'+signature+'</b> or press Q to aim, then choose Cast.</p>'+
    '<div class="stack">'+btn('ready',d.age?'Resume fight':'Ready','primary')+btn('home','Back to title')+'</div>'
  icons(modal)
  modal.showModal()
  modal.querySelector('[data-act=ready]').focus()
}
const lens=panelFor(spells,origins,previewAim)
let tips=lens.advice()
function lesson(w,h,v){
  const r=region(w),box=el('lesson')
  box.hidden=true
  if(!w.progression||modal.open||document.hidden||w.heroes.some(a=>a.regionId===h.regionId&&a.soul.pending)||h.hp<=maxHP(h)/2||duelFor(w,h)||prey!==undefined||
     goal||route||held.size||h.soul.pending||h.cooldown>w.tick||r.bolts.length||
     r.beasts.some(b=>!b.spawn&&dist(b,h)<=2)||/^Unsaved/.test(el('saved').textContent))return
  const sight=r.beasts.some(b=>!b.spawn&&b.x>=v.x&&b.x<v.x+v.cols&&b.y>=v.y&&b.y<v.y+v.rows&&reachable(r,b,h))
  const camp=ground(r)?.sites?.find(s=>s.id==='wob.frontier:ash-camp')
  const trail=camp&&open(r,camp)&&reachable(r,camp,h)?
    h.notes?.visited.includes(camp.id)?'✓ Ash Camp visited. Explore another trail or head home to the workshop.':'Open Travel (M) and walk to Ash Camp.':
    r===w.regions[0]&&!h.notes?.visited.includes('wob.frontier:ash-camp')?'Try Travel (M) → Basin. Meet at Ash Camp.':''
  const hint=tips.suggest(h,sight,trail)
  if(hint){change('nudge',html(hint));box.hidden=false}
}
const report=message=>{
  el('saved').textContent=message
  if(modal.open&&document.getElementById('checkpoint'))el('checkpoint').textContent=message
  el('saved').dataset.warn=/Unsaved|Portable/.test(message)?'yes':'no'
}
const ordinary=campbook(report)
let book=ordinary
function aimSpell(i,aim?){
  const w=world,h=player(w),z=duelFor(w,h)??region(w,h)
  const p=z.fighters?.find(f=>f.id===h.id)??h
  const n=i<0?lens.list(h)[0]:lens.item(h.build.slots[i])
  if(!n){if(!z.fighters)skills();return}
  const preview=lens.preview(z,h,p,n,aim,w.tick)
  aiming={...preview,n,i}
  dialog(n.name+' · '+h.soul.channel+' '+source(h.race),preview.body,false)
  modal.querySelector('[data-act=release]:enabled')?.focus({preventScroll:true})
}
function spellAction(id){
  if(id==='burst'||id.startsWith('cast:')){aimSpell(id==='burst'?-1:+id[5]);return true}
  const h=player(world),c=h.soul.pending
  if(id==='guideTurn'){if(c?.aim.pivot&&!c.guided)next={guide:c.seq};return true}
  if(modal.open&&aiming){
    if(id==='release'){
      if(!aiming.issue){
        const {n,i,aim}=aiming
        next={...(i<0?{burst:true}:{slot:i,expected:n.id}),aim}
        aiming=undefined;modal.close()
      }
      return true
    }
    if(lens.steer(aiming.aim,id)){aimSpell(aiming.i,aiming.aim);return true}
  }
  return false
}
function runBook(work:()=>Promise<void>){
  clearInput()
  void book.run(work,message=>{
    dialog('Expedition paused','<p>'+html(message)+'</p><p>Try a different copy or import a Standard export. Classic files open in the original game.</p>'+btn('close','Back','primary'),false)
  })
}
function worlds(offset=0){
  runBook(async()=>{
    el('error').textContent='Checking local checkpoints…'
    try{
      const {copies,more}=await book.list(offset)
      dialog(strict?'Runescript worlds':'Saved expeditions','<p>Check your hero and last verified tick. Taking control pauses saving in other tabs.</p><div class="stack">'+
        (copies.length?copies.map(({id,label})=>btn('world-'+id,html(label)+'<small>'+html(id.slice(0,8))+'</small>')).join(''):'<p>No readable list. Start a new expedition or import a portable save.</p>')+
        (offset?btn('copies-'+(offset-4),'Previous'):'')+(more?btn('copies-'+(offset+4),'Next'):'')+
        btn('import','Import a copy')+'</div>',false)
    }finally{el('error').textContent=''}
  })
}
let generation:AbortController|undefined
function begin(name:string){
  const seed=Number((el('seed') as HTMLInputElement).value)
  const size=Number((el('size') as HTMLSelectElement).value)
  runBook(async()=>{
    const controller=generation=new AbortController()
    el('stopDrawing').hidden=false
    try{
      const fresh=await book.create(seed,size,name,race,affinity,s=>el('error').textContent=s,controller.signal)
      if(fresh)start(fresh)
    }finally{
      generation=undefined
      el('stopDrawing').hidden=true;el('error').textContent=''
    }
  })
}
function bookAction(id:string){
  if(id==='outing'&&!world){
    dialog('One world, two ways to play',
      '<h3>Play alone</h3><p>Start here for free offline play. Runescript gives each hero one permanent Soul Rune. Use Saved worlds to continue in this browser. Export a backup before moving the game.</p>'+
      '<p>Practice separately with Runescript → Import copy. Each trial waits for Ready.</p>'+
      '<h3>Play with a friend</h3><p>The host runs the included project with Node 24 and keeps the room save. Start with the friend guide in START-HERE. The guest only opens the private Friend link in a browser.</p>'+
      '<p>127.0.0.1 stays on this computer. An authorized LAN test needs an explicitly chosen private address and uses unencrypted HTTP. After a restart, ask for the new link.</p>'+btn('close','Back to creation','primary'),false)
    return true
  }
  if(id==='stopDrawing'){generation?.abort();return true}
  if(id==='hideTip'){tips.dismiss();el('lesson').hidden=true;map.focus({preventScroll:true});return true}
  if(book.busy)return true
  if(atDoor){
    if(id==='ready'){
      atDoor=false
      clearInput();last=performance.now()
      modal.close();map.focus({preventScroll:true})
    }
    if(id!=='home')return true
  }
  if(!world&&(id==='ordinary'||id==='strict')){
    strict=id==='strict'
    book=strict?(scriptBook??=campbook(report,true)):ordinary
    for(const key of ['strict','ordinary'])el(key).setAttribute('aria-pressed',String(id===key))
    selectHero()
    return true
  }
  if(world?.progression&&spellAction(id))return true
  if(id.startsWith('copies-')){worlds(Number(id.slice(7)));return true}
  if(id==='worlds'){worlds();return true}
  if(id.startsWith('world-')){
    runBook(async()=>{const w=await book.resume(id.slice(6));if(w)start(w)})
    return true
  }
  if(id.startsWith('trail-')&&world){
    const r=region(world),h=player(world),site=ground(r)?.sites?.[Number(id.slice(6))]
    if(site&&open(r,site)&&reachable(r,site,h)&&!duelFor(world,h)){
      clearInput();goal={x:site.x,y:site.y};modal.close()
      notify('Walking to '+site.name+' · Move to cancel')
    }
    return true
  }
  if(id==='export'&&world){
    const w=world
    runBook(async()=>download(await book.encode(w),'Basin-'+w.seed+'-'+w.tick))
    return true
  }
  if(id==='home'&&world){
    const w=world
    runBook(async()=>{
      if(!await book.save(w,true)&&!confirm('Progress has not been saved. Return to title and discard unsaved changes? Cancel to export first.'))return
      atDoor=false;cached=world=undefined;shifted=false;affinity=0;showTitle()
    })
    return true
  }
  if(id==='import'&&modal.open)modal.close()
  if(id==='retrySave'&&world){void book.save(world,true);return true}
  if(['addpack','moonrise','install','bundled','confirmImport'].includes(id))return true
  return false
}
#end */
/* #standard
#classic */
type Read=ReturnType<typeof inspect>
let preview:Read|undefined,writer:Writer|undefined,busy:Writer|undefined,leaving:Writer|undefined
let destination:Read|undefined,unsaved=false
const saved=el('saved')
function statusText(text:string,warning=true){
  unsaved=warning
  saved.textContent=text;saved.style.color=warning?'#ffa686':''
  const label=document.getElementById('receipt')
  if(label)label.textContent=text
}
function resolveSave(check=false){
  const s=writer
  if(!s||!world)return
  const r=inspect()
  const local=r.head?describe(r.head.w):'No readable save'
  dialog(s.blocked?'Local saving stopped':unsaved?'Save unconfirmed':'Saved world',
    '<p role="alert">'+(s.blocked?'The local save may have changed. This journey is available for export.':'Your current journey is still open.')+' '+notice(r)+'</p><p>Here · '+describe(world)+'</p>'+
    btn('export','Export this journey')+(check?'<p>Local · '+local+'</p>'+
      (r.head?btn('local','Export saved world'):'')+btn('discard','Leave this journey and review title'):btn('review','Review saved world'))+
    (!s.blocked&&unsaved?btn('retry','Check again'):'')+btn('portable','Keep playing without saving'),false)
  destination=r
}
function cancelImport(){
  selection++;imported=destination=undefined
}
function verify(r:Read){
  if(matches(r,inspect()))return true
  cancelImport()
  if(!writer){review(inspect(),true);showTitle()}
  else dialog('Save changed','<p role="alert">Review the local world again before replacing it.</p>'+btn('import','Choose file again'),false)
  return false
}
function describe(w:World){
  const h=player(w)
  return html(h.name)+' · World '+w.seed+' · Day '+day(w)+' · Reinforcement '+h.reinforcement+'/3 · '+h.ore+' ore'
}
function notice(r:Read){
  return r.error==='read'?'Could not check every save. A newer copy may exist.':
    r.error==='version'?'Newer or ambiguous save version. Keep the originals.':
    r.error?'Two saves share a revision. Export both before choosing a copy.':''
}
function review(r:Read=inspect(),changed=false){
  if(r.error==='read'&&!r.head&&preview?.head)r.head=preview.head
  cancelImport();preview=r;writer=world=pending=leaving=undefined
  cached=r.head?.w;older=!!r.older;recovery=r.damaged&&!r.error
  try{copies=originals(localStorage)}catch{}
  unavailable=(changed?'Local save changed. Review before continuing. ':'')+
    (notice(r)||(!cached&&r.damaged?'No readable save. Import a backup or confirm a new world.':''))
}
function choicesForSave(){
  return (unavailable?'<p role="alert">'+unavailable+'</p>'+btn('check','Check again'):'')+
    (cached?'<p>'+describe(cached)+'</p>'+btn('copy','Export readable copy','link'):'')+
    (preview!.error==='tie'?'<p>'+describe(preview!.tie!.w)+'</p>'+btn('other','Export second copy'):'')
}
function beginLocal(r:Read,w:World,raw?:string,terrain?:HTMLCanvasElement,blocked=false){
  cancelImport();preview=undefined;leaving=busy=undefined
  writer={base:{raw:r.raw,error:r.error,head:r.head&&{key:r.head.key}},blocked}
  pending=raw&&upgrading(raw)?raw:undefined
  start(w,terrain)
}
// #end
function showTitle(creating=false){
  if(modal.open)modal.close()
  screenTitle.hidden=false;el('play').hidden=true
  window.scrollTo(0,0)
  if(!creating&&cached){
    const h=player(cached)
    race=h.race;affinity=h.affinity
    panel.innerHTML=heading('Continue in '+html(spec(region(cached)).name))+'<h3>'+html(h.name)+' · Lv. '+h.level+'</h3><p>'+html(factionsIn(cached)[h.faction].name)+' · '+html(affinityOf(cached,h).name)+' · Day '+day(cached)+'</p>'+
      (older?'<p role="status">The new snapshots are unreadable. Recover this older world from before the upgrade?</p>':recovery?'<p role="status">One snapshot was unreadable. Recovered a valid save. Export a backup after continuing.</p>':'')+
/* #standard
      btn('resume',(older?'Recover older save ':'Continue journey ')+pic('arrow'),'primary')+'<div class="sub">'+btn('replace','New world','link')+' · '+btn('import','Import save','link')+'</div>'+recoveryLink()
#classic */
      choicesForSave()+(preview!.error?btn('offline','Play without saving'):btn('resume',(older?'Recover older save ':'Continue journey ')+pic('arrow'),'primary'))+
      '<div class="sub">'+btn('replace','New world','link')+' · '+btn('import','Import save','link')+'</div>'+recoveryLink()
// #end
  }else{
    const choice=(items:{name:string}[],act:string,selected:number)=>items.map((n,i)=>
      '<button type="button" data-act="'+act+i+'"'+pressed(i===selected)+'>'+pic(n.name)+n.name+'</button>').join('')
/* #standard
    panel.innerHTML=heading(shifted?'A new legacy':'Explore the Basin')+
      (shifted?'':btn('outing','Play alone or with a friend','link outing')+'<div class="modes" role="group" aria-label="Progression"><button id="ordinary" data-act="ordinary"'+pressed(!strict)+'>Standard</button><button id="strict" data-act="strict"'+pressed(strict)+'>Runescript</button></div>')+
#classic */
    panel.innerHTML=heading(shifted?'A new legacy':'Create your hero')+
      (shifted?'':choicesForSave()+(preview!.error?'<p>Play without saving. Export before leaving.</p>':
        preview!.damaged&&!cached?'<p>Starting replaces damaged local data.</p>':''))+
// #end
      '<form id="creator"><label for="heroName">Name</label><div class="input"><input id="heroName" value="'+html(draft)+'" maxlength="16" autocomplete="off" spellcheck="false" required>'+
      '<button type="button" title="Random name" aria-label="Random name" data-act="roll">'+pic('die')+'</button></div>'+
      '<div class="label">Race</div><div class="choices" id="races">'+choice(factions,'race',race)+'</div><p id="raceInfo" class="desc"></p>'+
      '<div class="label">Element</div><div class="choices elements" id="elements">'+choice(elements,'elem',affinity)+'</div><p id="elemInfo" class="desc"></p>'+
/* #standard
      (shifted?'':'<div id="basin"><label>Basin size<select id="size"><option value="128">128 × 128</option><option value="256" selected>256 × 256</option><option value="1000">1,000 × 1,000</option></select></label><label>Seed<input required type="number" min="0" max="4294967295" step="1" id="seed" value="'+Math.floor(Math.random()*4294967296)+'"></label></div>')+
#end */
      '<p id="error" class="error" role="alert"></p><button class="primary" type="submit">'+(shifted?'Switch hero':'Enter the Vale')+' '+pic('arrow')+'</button></form>'+
/* #standard
      '<div class="sub">'+(shifted?btn('cancel','Cancel switch','link'):btn('worlds','Saved worlds','link')+' · '+btn('import','Import copy','link'))+'</div>'+
      (shifted?'':'<small>Standard · M opens travel · One roaming hero uses a second slot.</small><button type="button" hidden id="stopDrawing" data-act="stopDrawing">Cancel creation</button>')
#classic */
      '<div class="sub">'+(shifted?btn('cancel','Cancel switch','link'):cached?btn('back','Keep current world','link'):btn('import','Import save','link'))+'</div>'+recoveryLink()
// #end
    ;(el('heroName') as HTMLInputElement).oninput=e=>{draft=(e.target as HTMLInputElement).value}
    el('creator').onsubmit=e=>{
      e.preventDefault()
/* #standard
      if(book.busy)return
      if(strict&&validName(draft.trim())&&!confirm(draft.trim()+' will always carry '+origins[race].name+' ('+source(race)+'). '+(shifted?'Switch to this hero?':'Create a separate Runescript world?')))return
#end */
      const name=draft.trim()
      if(!validName(name)){el('error').textContent='Start with a letter or number. Use up to 16 letters, spaces, digits, apostrophes or hyphens.';return}
      if(shifted&&world){
        if(!switchHero(world,{name,race,affinity},leave)){
          el('error').textContent='That name is in use. Choose another.';return
        }
        start(world)
      }else{
/* #standard
        begin(name)
#classic */
        const fresh=createWorld(Math.floor(Math.random()*4294967296),name,race,affinity,globalThis.crypto?.randomUUID?.())
        install(fresh,bundled)
        if(preview!.damaged&&!cached&&!preview!.error){
          destination=preview
          imported={world:fresh,terrain:background(fresh,ascii),source:JSON.stringify(fresh)}
          dialog('Replace damaged save?',describe(fresh)+btn('confirmImport','Start new world'),false)
        }else if(preview!.error||verify(preview!))beginLocal(preview!,fresh,undefined,undefined,!!preview!.error)
// #end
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
/* #standard
  el('elements').hidden=strict
  if(el('elements').previousElementSibling)el('elements').previousElementSibling.hidden=strict
  if(strict){
    const o=origins[race]
    el('elemInfo').innerHTML='<b style="color:'+o.color+'">'+o.glyph+' '+o.name+' · '+source(race)+'</b><br>'+(race?'Cindervile · Kindle leaves pulsing ash.':'Drakenheart · Exhale in a short fan.')+' Permanent Rune.'
  }
#end */
  animateHero(performance.now())
}
function notify(msg:string,duration=3000){
  el('notice').textContent=msg
  noticeUntil=performance.now()+duration
}
// Network transport exists only in the self-hosted page. The standalone file never connects.
type Session={input:(a:Action)=>void,command:(id:string)=>void,start:(read:(raw:string)=>void,status:(message:string)=>void)=>void}
/* #standard
const session:Session|undefined=undefined
#classic */
const session=(window as Window & {wobSession?:Session}).wobSession
// #end
function receive(raw:string){
  const w=decode(raw),h=player(w)
  const prev=world,old=prev&&player(prev)
  el('saved').textContent='Hosted · '+h.name
  if(!old||!prev||old.regionId!==h.regionId||prev.worldId!==w.worldId){start(w);return}
  if(w.tick===prev.tick)return
  const duel=duelFor(w,h),before=duelFor(prev,old)
  if(!!duel!==!!before){
    effects=[];view=undefined
    if(modal.open)modal.close()
    clearInput();notify(w.news[0].msg)
  }
  if(h.falls!==old.falls){clearInput();notify('Recovered at camp')}
  if(h.level!==old.level)notify('Level '+h.level+'! Open Skills.')
  if(prey!==undefined&&!quarry(region(w),prey))prey=undefined
  const position=duel?.fighters.find(f=>f.id===h.id)??h
  if(goal&&!dist(position,goal))goal=undefined
  world=w;update()
}
function status(message:string){
  if(!world)panel.textContent=message
  else el('saved').textContent=message
}
function clearInput(){
/* #standard
  tracker.reset()
#end */
  session?.input({})
  held.clear();next={};route=undefined;prey=undefined;goal=undefined;lag=0
}
let transferred=false
function persist(){
  if(session||!world||!screenTitle.hidden)return
/* #standard
  if(!book.busy)void book.save(world)
#classic */
  if(!writer||busy===writer||imported)return
  const s=writer
  if(s.blocked){
    statusText('Unsaved · Export only')
    if(leaving===s){leaving=undefined;resolveSave()}
    return
  }
  busy=s
  statusText('Saving…')
  function finish(lock:unknown){
    if(s!==writer||busy!==s)return
    busy=undefined
    const home=leaving===s
    leaving=undefined
    if(!screenTitle.hidden||imported)return statusText('Unsaved · Check again')
    try{
      if(!lock||!rotate(localStorage,s,world!,pending))throw Error()
      if(pending){copies=originals(localStorage);pending=undefined;transferred=true}
      statusText('Saved locally',false)
      if(home){review();showTitle()}
    }catch{
      statusText(s.blocked?'Unsaved · Save changed':'Unsaved · Export')
      if(home||s.blocked)resolveSave()
    }
  }
  try{
    const locks=typeof navigator!=='undefined'&&navigator.locks
    if(locks)void locks.request('wob.classic',{ifAvailable:true},finish).catch(()=>finish(null))
    else finish(true)
  }catch{finish(null)}
// #end
}
function start(w:World,terrain=background(w,ascii)){
/* #standard
  const restoring=world===undefined
  if(world!==w)tips=lens.advice()
  cached=w
#classic */
  if(!session){cancelImport();cached=w;recovery=false;older=false}
// #end
  world=w;shifted=false
  el('legacy').hidden=!!session
  if(modal.open)modal.close()
  screenTitle.hidden=true;el('play').hidden=false
  window.scrollTo(0,0)
  clearInput();effects=[];base=terrain
  view=undefined
  map.setAttribute('aria-label',spec(region(w)).name+'. Tap a gate to travel or a foe to hunt.')
  const h=player(w)
  const face=canvas('face').getContext('2d')!
  face.clearRect(0,0,16,16);icon(face,factions[h.race].name)
  el('attack').innerHTML=pic(elements[h.affinity]?.name??'crown')+'Attack <kbd>Space</kbd>'
  icons(el('attack'));tone(520,.3)
/* #standard
  update();draw(performance.now());void book.save(w)
#classic */
  update();draw(performance.now());persist()
// #end
/* #standard
  const trial=restoring&&w.progression&&duelFor(w,h)
  if(trial){welcomeTrial(w,h,trial);return}
  notify(w.tick===0?'Press M for Basin · Find Sun Spire and return home.':'Playing as '+h.name,5200)
#classic */
  notify(w.tick===0?'Hunt monsters to reach level 3 and claim a crown.':'Playing as '+h.name,3200)
// #end
/* #standard
  transferred=book.upgraded
#end */
  if(transferred){notify('Your previous forge upgrades are now Reinforcement. Your strength and supplies are unchanged.',7400);transferred=false}
  map.focus({preventScroll:true})
}
function change(id:string,text:string){
  const target=el(id)
  if(target.dataset.label!==text){target.innerHTML=text;target.dataset.label=text}
}
function update(){
  if(!world)return
  const w=world,h=player(w)
  const d=duelFor(w,h),f=d?.fighters.find(a=>a.id===h.id)
  const remaining=Math.max(0,Math.ceil((d&&f?f.pulse-d.age:h.burst-w.tick)/10))
  for(const id of ['travel','legacy','skills','journal','crowns','zoom'])(el(id) as HTMLButtonElement).disabled=!!d
  change('name',html(h.name)+' · Lv. '+h.level)
  change('info',html(factionsIn(w)[h.faction].name)+' / '+html(affinityOf(w,h).name))
  change('place',d?'Crown trial':html(spec(region(w)).name))
  change('day',d?Math.ceil((ring.duration-d.age)/10)+'s left':'Day '+day(w))
  change('hpText',(f?.hp??h.hp)+' / '+(f?.cap??maxHP(h))+' HP')
  change('xpText',h.xp+' / '+needed(h)+' XP')
  el('hp').style.width=(f?100*f.hp/f.cap:100*h.hp/maxHP(h))+'%'
  el('xp').style.width=(100*h.xp/needed(h))+'%'
  change('burst',(remaining?'Burst · '+remaining+'s':'Burst')+' <kbd>Q</kbd>')
  ;(el('burst') as HTMLButtonElement).disabled=remaining>0
/* #standard
  el('channel').hidden=!w.progression
  if(w.progression){
    const c=h.soul.pending,n=lens.list(h)[0]
    change('channel',lens.state(h,w.tick,d?.age??region(w).clock)+(c?.aim.pivot&&!c.guided?btn('guideTurn','Reverse · R'):''))
    change('burst',lens.tag(h,n,w.tick)+' <kbd>Q</kbd>')
    ;(el('burst') as HTMLButtonElement).disabled=false
    for(const [i,id] of h.build.slots.entries()){
      const item=lens.item(id),b=el('hot'+i)
      change('hot'+i,'<b>'+(i===3?'P':i+1)+'</b><span>'+(item?lens.tag(h,item,w.tick):i===3?'Passive':'Empty')+'</span>')
      b.title=item?.desc??'Open tree';b.disabled=!!d&&(!item||i===3)
    }
  }else
#end */
  for(let i=0;i<4;i++){
    const item=hotkey(w,h,i),id='hot'+i,b=el(id) as HTMLButtonElement
    change(id,item.label)
    b.title=item.title
    b.disabled=item.disabled||!!d&&(i===3||!h.build.slots[i])
  }
  change('skills','Skills'+(h.points?' +'+h.points:'')+' <kbd>K</kbd>')
  el('skills').classList.toggle('selected',h.points>0)
  change('crowns',(w.crowns.includes(h.id)?'Ruler':ready(w,h)?'Challenge':'Crowns')+' <kbd>C</kbd>')
  el('crowns').classList.toggle('selected',ready(w,h)&&!w.crowns.includes(h.id))
  change('tip',d?'Dodge, hold Space to fire · Q within 3 tiles':window.innerWidth<=760?'Tap ground to move or a foe to hunt.':'WASD to move · Hold Space to attack · Click a foe to hunt · Esc for menu')
/* #standard
  if(w.progression){
    change('info','Faction · '+html(factionsIn(w)[h.faction].name))
    if(d)change('tip','Tap to move · Space to fire · Q to aim '+html(lens.list(h)[0].name))
  }
  const sites=ground(region(w))?.sites
  if(!d&&sites){
    const marker=goal&&sites.find(s=>!dist(s,goal!))
    const destination=marker?html(marker.name)+' · '+(Math.abs(h.x-marker.x)+Math.abs(h.y-marker.y))+' tiles minimum':route?'Returning to the gate':'M · Basin trails'
    change('tip',h.x+', '+h.y+' · '+destination)
  }
#end */
}
function draw(t:number){
  if(!world)return
  const h=player(world),r=region(world),duel=duelFor(world,h)
  const v:Frame=duel?{area:'arena',actor:h.id,width:ring.width,height:ring.height,x:0,y:0,cols:ring.width,rows:ring.height,size:24}:camera(r,h,window.innerWidth<=600,zoom,view)
  const width=v.cols*v.size,height=v.rows*v.size
  if(map.width!==width||map.height!==height){map.width=width;map.height=height}
  const c=map.getContext('2d')!
  if(duel)paintArena(c,world,duel,ascii,t)
  else{
    effects=effects.filter(f=>t-f.time<600)
    paint(c,base,world,v,ascii,t,effects,goal||quarry(r,prey))
  }
/* #standard
  if(world.progression){
    const z=duel??r,tells=[]
    const shown=q=>q.x>=v.x&&q.x<v.x+v.cols&&q.y>=v.y&&q.y<v.y+v.rows
    for(const a of world.heroes){
      const p=a.soul.pending
      if(p&&(duelFor(world,a)??region(world,a))===z)
        for(const tile of [p.origin,...warning(z,a,p.origin,lens.item(p.id),p,shown)])tells.push({...tile,hot:a.race})
    }
    lens.draw(c,v,z.residue,tells,z.age??z.clock,t,ascii)
  }
#end */
  view=v
/* #standard
  lesson(world,h,v)
#end */
}
function advance(t:number){
  const w=world!,h=player(w),prior=w.news[0],fall=h.falls,lvl=h.level
  const priorRegion=h.regionId,duel=duelFor(w,h)
  const input:Action={...next,goal,prey,travel:route}
  next={}
  const dir=[...held].reverse().find(k=>moves[k])
  if(dir)[input.dx,input.dy]=moves[dir]
  if(held.has(' '))input.attack=true
  if(session){session.input(input);return}
  const fx=tick(w,input)
  const current=duelFor(w,h)
  // A later NPC can challenge the lead on the same tick as a crossing.
  if(h.regionId!==priorRegion){start(w);notify(current?w.news[0].msg:'Entered '+spec(region(w)).name);return}
  if(current||duel){
    if(!current||!duel){
      clearInput();effects=[];view=undefined;notify(w.news[0].msg);persist()
    }else if(goal&&!dist(current.fighters.find(f=>f.id===h.id)!,goal))goal=undefined
    if(w.tick%50===0)persist()
    update();return
  }
  if(prey!==undefined&&!quarry(region(w),prey))prey=undefined
/* #standard
  const sign=signpost(region(w),h)
  if(sign){notify('Reached '+sign.name+' · M for trails');persist()}
  if(goal&&!dist(goal,h))goal=undefined
  if(h.falls===fall){
    const issue=tracker.observe(w,goal,route)
    if(issue){
      const retry=route?'gate-'+route:'travel'
      dialog('Walk paused','<p>'+html(issue)+'</p>'+btn(retry,route?'Retry gate':'Choose a trail','primary')+btn('close','Cancel'))
    }
  }
#classic */
  if(goal&&dist(goal,h)===0)goal=undefined
// #end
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
/* #standard
    while(lag>=1000/HZ&&!paused()){
      lag-=1000/HZ
      try{advance(now)}catch(e){
        dialog('Simulation paused','<p>'+html(String(e))+'</p>'+btn('export','Export world')+btn('close','Retry'),false)
      }
    }
#classic */
    while(lag>=1000/HZ){lag-=1000/HZ;advance(now)}
// #end
    if(now>noticeUntil&&el('notice').textContent)el('notice').textContent=''
    if(now-artFrame>32){draw(now);artFrame=now}
  }
  requestAnimationFrame(frame)
}
function dialog(title:string,body:string,checkpoint=true){
  clearInput()
/* #standard
  el('lesson').hidden=true
#end */
  if(checkpoint)persist()
  modal.innerHTML='<button class="x" data-act="close" aria-label="Close">×</button>'+heading(title)+body
  icons(modal)
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
function guide(){
/* #standard
  if(strict){
    dialog('Runescript','<p>Try Travel (M) → Basin, then Travel → Ash Camp. A check marks your own visit. A creature may block the path. Try another direction or come back later.</p><p>Choose your origin once. J opens the workshop, M shows trails and L opens Legacy.</p><p>Hold Space to strike. Q aims your signature. Use arrows in the preview, then Cast or Cancel. A step during the next two ticks breaks the spell without refund.</p><p>K opens your tree. Learn and equip techniques, then press 1–3. Plan Turn before casting or reverse once with R. An ash ring pulses after four ticks. Detonate only your own ash. A frost strip slows up to two foes.</p>'+btn('close','Back','primary'),false)
    return
  }
  dialog('Field guide','<h3>Travel</h3><p>Open Travel with M or tap a blue gate (&gt;). The hero walks to the crossing. Click another tile to cancel. Gates connect regions in both directions. From the Vale, choose Basin. Press M again to walk to a bridge, pass or landmark. Reach Sun Spire and find the gate home. Use Legacy to check on your roaming heroes. Moonrise and Wayfarer are included.</p><h3>Win a crown</h3><p>Hunt the creatures with red marks to earn XP. At level 3, open Crowns to claim a vacant title or challenge its holder. You can keep playing as ruler.</p>'+
#classic */
  dialog('Field guide','<h3>Travel</h3><p>Open Travel with M or tap a blue gate (&gt;). The hero walks to the crossing. Click another tile to cancel. Gates connect regions in both directions. Existing worlds can enable Ember Reach in Travel. Add Moonrise there to unlock new choices under Skills and Companions.</p><h3>Win a crown</h3><p>Hunt the creatures with red marks to earn XP. At level 3, open Crowns to claim a vacant title or challenge its holder. You can keep playing as ruler.</p>'+
// #end
    '<h3>Explore and fight</h3><p>Move with WASD, arrows or a tap. Cross water on bridges. Click a creature to chase it and cast until it falls. Hold Space for the nearest clear shot within 6 tiles. Q releases a burst within 3 tiles every 6 seconds.</p>'+
    '<p>Humans hit harder at 4–6 tiles. Demons hit harder at 1–2 tiles. Trees and rocks block magic. Heal at your starting camp. Defeat returns you there with all progress intact.</p>'+
    '<h3>Skills</h3><p>Press K to spend level points on ranks or training. Select a learned skill and equip it. Tap the bar or use 1–3 to cast. A passive works only in P. A cast needs a clear target unless it protects you. Moving a skill keeps its cooldown.</p>'+
    '<h3>Combinations</h3><p>Water on a burning foe causes steam damage. Earth holds a chilled foe in mud for longer. Air can scatter fire onto fresh grass. Overlap ground marks for steam (water + fire), mud (water + earth) or a flare (fire + air).</p>'+
    '<h3>Journal and mastery</h3><p>Open J for hunts and your pack. Forge and trade at camp. H drinks a tonic. At level 3 with 12 hits, pick a permanent path in Skills.</p>'+
    '<h3>Leave a legacy</h3><p>Press L to create or reclaim a hero. View history shows goals, shared hunts, battles and past titles. Let the previous hero roam and earn a title or keep them safely dormant. The world pauses in menus and while closed.</p>'+
    '<p>K opens Skills, C opens Crowns, and Esc pauses. In ASCII mode, @ marks you, H and D roam, s, b and w are foes, + marks a camp, and = marks a bridge.</p>'+
    btn('close','Got it','primary'))
}
const petInput=el('petInput') as HTMLInputElement
function pets(message=''){
  dialog('Companions','<p>Following you · '+html(petName(world))+'</p><div class="pair">'+btn('moth','Moon moth')+btn('none','No pet')+'</div>'+
    world!.addons.flatMap(a=>a.companions).map(p=>btn('pet-'+p.id,html(p.name))).join('')+
    '<h3>Custom sprite</h3><p>Choose your own PNG or WebP under 2 MB. Use 1 × 1 for a single image. For a sheet, enter its full grid. The first row is idle, the second is movement.</p>'+
    '<div class="pair"><label>Columns <input id="cols" type="number" min="1" max="16" value="1"></label><label>Rows <input id="rows" type="number" min="1" max="16" value="1"></label></div>'+
    btn('custom','Choose sprite')+'<p>'+message+'</p><small>Cosmetic only. Stored in this browser, separate from worlds. ASCII mode uses &amp;.</small>',false)
}
petInput.onchange=async()=>{
  const file=petInput.files?.[0]
  if(!file)return
  petInput.value=''
  try{
    const ok=await importPet(file,Number((el('cols') as HTMLInputElement).value),Number((el('rows') as HTMLInputElement).value))
    pets(ok?'Saved on this device.':'Using for this session. Storage unavailable.')
  }catch{pets('Check the image size and grid. Each cell must have whole pixel dimensions.')}
}
function menu(){
  if(session){
    dialog('Shared world','<p>The world keeps running while this menu is open. The host manages saves.</p><div class="stack">'+btn('close','Return','primary')+btn('guide','Field guide')+btn('pets','Companions')+btn('view',ascii?'Use pixel art':'Use ASCII')+btn('sound',music?'Mute sounds':'Enable sounds')+'</div>')
    return
  }
/* #standard
#classic */
  // Synchronous storage may change the status or open a conflict dialog.
  const blocked=writer?.blocked
  persist()
  if(!blocked&&writer?.blocked)return
// #end
  dialog('Paused','<p style="text-align:center">Day '+day(world!)+' · World '+world!.seed+'</p><div class="stack">'+
    btn('close','Resume','primary')+btn('guide','Field guide')+btn('pets','Companions')+btn('view',ascii?'Switch to pixel art':'Switch to ASCII')+
/* #standard
    btn('sound',music?'Mute sounds':'Enable sounds')+btn('export','Export world')+btn('retrySave','Save now')+
#classic */
    btn('sound',music?'Mute sounds':'Enable sounds')+btn('export','Export world')+btn('import','Import world')+recoveryLink()+
// #end
/* #standard
    btn('home','Save and return to title')+'</div><p><span id="checkpoint" role="status">'+html(el('saved').textContent)+'</span> · Saved shows the last verified tick. Reopen via Saved worlds with the same mode. Export before moving the game.</p>')
#classic */
    btn('home','Save and return to title')+btn('review','Review saved world')+'</div><p><span id="receipt" role="status">'+el('saved').textContent+'</span>. '+(pending?'Upgrade save incomplete. Keep the original and export this world before closing.':'Export a copy before moving the HTML file or clearing browser data.')+'</p>',false)
// #end
}
function chronicle(filter=''){
  const w=world!,groups=factionsIn(w),{log,archive}=w.civ
  const option=(id:string,name:string)=>'<option value="'+id+'"'+(filter===id?' selected':'')+'>'+html(name)+'</option>'
  const matches=([,k,f,g,a,b,r]:typeof log[number])=>!filter||['h'+a,'h'+b,'f'+f,'f'+g,'r'+r].includes(filter)
  const link=(i:number)=>i?btn('bio-'+i,html(w.heroes[i-1].name),'link'):''
  const render=(items:typeof log)=>items.filter(matches).reverse().map(e=>
    '<article><em>Day '+dayAt(e[0])+'</em> '+html(story(w,e))+'<div>'+link(e[4])+(e[4]!==e[5]?link(e[5]):'')+'</div></article>').join('')
  const past=render(archive)
  dialog('Chronicle','<p>'+totals(w)+'</p><label>Filter history<select id="scope">'+option('','All events')+
    w.heroes.map(h=>option('h'+h.id,h.name)).join('')+groups.map((f,i)=>option('f'+i,f.name)).join('')+
    w.regions.map((r,i)=>option('r'+i,spec(r).name)).join('')+'</select></label>'+
    (past?'<details id="milestones"><summary>Earlier milestones · up to 32</summary>'+past+'</details>':'')+
    '<h3>Recent events · last 64</h3>'+
    (w.civ.counts.reduce((a,b)=>a+b)>64?'<small>Older details may expire. Totals cover the full timeline.</small>':'')+
    (render(log)||'<p>No recent events.</p>')+btn('journal','Back to Journal'),false)
  el('scope').onchange=e=>{chronicle((e.target as HTMLSelectElement).value);el('scope').focus()}
}
function civilizations(w:World){
  const c=w.civ,why:Record<string,string>={service:'build reserves',defense:'protect homes',growth:'room to grow',grievance:'political strain',hunger:'supplies ran short',dispute:'contested land',charter:'train a captain',trust:'shared hunts'}
  const news=[...c.log].reverse().find(e=>!['refuse','defend'].includes(e[1]))
  return '<h3>Civilizations</h3>'+(news?'<p>'+html(story(w,news))+'</p>':'')+btn('chronicle','Read chronicle')+
    factionsIn(w).map((f,i)=>{
      const a=c.realms[i],king=w.heroes[w.crowns[i]-1],sites=w.regions.filter((r,j)=>r.controller===i&&c.sites[j].tier)
      if(!sites.length&&!w.heroes.some(h=>h.faction===i&&h.mode!=='dormant'))return ''
      const council=!king||king.mode==='active'||session&&king.owned
      return '<article><b>'+html(f.name)+' · '+(king?html(king.name):'Vacant')+'</b><p>'+(council?'Council · ':'')+
        a.policy+' · '+(why[a.why]||a.why)+'</p>'+a.food+' food · '+a.wood+' materials · '+a.fatigue+' fatigue<small>'+
        (sites.map(r=>html(spec(r).name)).join(', ')||'Landless')+' '+html(diplomacy(w,i))+'</small></article>'
    }).join('')
}
function workshop(w:World,h:Hero){
  const {rank:r,cost,reason}=quote(w,h),n=r+1,name=html(h.name)
  const title='Strengthen to '+n+'/3'
  const note=reason==='duel'?'Workshop unavailable during a duel.':reason==='camp'?'Return to your home camp.':
    reason==='ore'?'Need '+(cost-h.ore)+' more ore.':reason?'Workshop unavailable.':''
  const next=r<3
  return '<h3>Camp workshop</h3><b>Reinforcement · '+r+'/3</b>'+
/* #standard
    (w.progression?'<p>'+lens.hdr(h)+'</p>':'')+
#end */
    '<p>Field bonus +'+r*2+(next?' → +'+n*2:'')+' · Arena bonus +'+r+(next?' → +'+n:'')+
    '<br>Permanent for '+name+'. Changing appearance keeps this strength.</p>'+
    (next?'<p>Spend '+cost+' ore'+(h.ore>=cost?' · '+h.ore+' → '+(h.ore-cost)+' remaining':'')+
      (note?'<br>'+note:'')+'</p><button class="primary" data-act="do-forge:'+r+'" aria-label="'+name+' · '+title+' for '+cost+' ore"'+
      (note?' disabled':'')+'>'+title+'</button> '+btn('close','Cancel','link'):'<p>Fully reinforced</p>')+
    '<p>'+btn('steel',visibleBlade()?'Hide blade':'Show blade','link')+' · Appearance only</p>'
}
function journal(){
  const w=world!,h=player(w),r=region(w),shop=atCamp(r,h)
  const place=h.contract&&spec(w.regions.find(a=>a.id===h.contract!.place)!).name
  const offer=(id:string,name:string,cost:string,ok:boolean)=>'<div class="row"><div>'+name+'<small>'+cost+'</small></div><button data-act="do-'+id+'"'+(ok?'':' disabled')+'>'+id[0].toUpperCase()+id.slice(1)+'</button></div>'
  dialog('Field journal','<p>'+h.gold+' gold · '+h.ore+' ore · '+h.potions+' tonics · '+h.renown+' renown</p>'+

    offer('drink','Healing tonic · H','Restore 60 HP',h.potions>0&&h.hp<maxHP(h))+
    '<h3>Hunting board</h3>'+(h.contract?'<p>'+html(place!)+' · '+h.contract.progress+' of 3 creatures defeated</p>'+btn('do-abandon','Abandon hunt','link'):
      '<p>Defeat 3 creatures in '+html(spec(r).name)+' for 12 gold and 1 renown.</p>'+btn('do-contract','Accept hunt'))+
    workshop(w,h)+'<p>Every second kill yields ore.</p>'+
    offer('sell','Sell one ore','Receive 4 gold',shop&&h.ore>0)+offer('buy','Healing tonic','6 gold · carry up to 5',shop&&h.gold>=6&&h.potions<5)+
    civilizations(w)+'<h3>Memories</h3>'+(h.memories.map(m=>'<p>'+html(m)+'</p>').join('')||'<p>Complete a hunt, travel or win a crown to record a memory.</p>'))
}
function politics(w:World,h:Hero){
  const r=region(w),groups=factionsIn(w)
  return '<h3>'+html(spec(r).name)+'</h3><p>'+groups.map((f,i)=>html(f.name)+' '+r.influence[i]).join(' · ')+' · '+(r.controller===-1?'Unclaimed':html(groups[r.controller].name)+' control')+'</p>'+
    '<p>Each kill shifts influence. Reach six to hold the region and earn one extra gold per kill.</p>'+
    (w.pactUntil>w.tick?'<p>Truce · '+Math.ceil((w.pactUntil-w.tick)/10)+'s remaining</p>':w.crowns.includes(h.id)?'<p>A truce protects both sides’ territory for one day. Costs 2 renown.</p>'+(h.renown>=2?btn('do-pact','Sign truce'):''):'')
}
let selectedSkill='wob.base:lance'
function skills(browse=false){
/* #standard
  if(world.progression){
    const h=player(world)
    dialog(lens.hdr(h),'<p>Level '+h.level+' · '+h.points+' free points · '+h.xp+' / '+needed(h)+' XP · Reinforcement '+h.reinforcement+'/3</p>'+lens.tree(h,selectedSkill)+
      '<h3>Training · 1 point</h3><div class="runeRow">'+btn('power','Power '+h.power+'/4')+btn('guard','Guard '+h.guard)+'</div>'+
      '<p>Mastery · '+h.mastery+' hits · '+(h.path||'Reach level 3 and 12 hits to specialize.')+'</p>'+
      (!h.path&&h.level>=3&&h.mastery>=12?btn('do-fury','Fury · +5 attack')+btn('do-ward','Ward · +35 HP'):'')+
      '<h3>Allegiance</h3>'+(world.crowns.includes(h.id)?'A ruler must keep their allegiance.':factionsIn(world).map((f,i)=>i===h.faction?html(f.name)+' ':btn('do-pledge-'+f.id,'Join '+html(f.name))).join(' '))+
      btn('close','Return','primary'),!browse)
    if(browse)modal.querySelector('.fork [aria-pressed=true]')?.focus({preventScroll:true})
    return
  }
#end */
  const scroll=modal.querySelector<HTMLElement>('.canopy')?.scrollTop??0
  const h=owner()!,name=factions[h.race].discipline,e=affinityOf(world!,h)
  dialog(name,'<div class="points">'+html(h.name)+' · Level '+h.level+' · <strong>'+h.points+' free points</strong></div>'+
    '<p>Reinforcement · '+h.reinforcement+'/3</p>'+skillTree(world!,h,selectedSkill)+
    (world!.addons.length&&!session?btn('kit','Change element, technique or faction','primary'):'')+
    '<h3>Training · 1 point each</h3>'+
    ['power','guard'].map((k,i)=>'<div class="row"><div><b>'+(i?(h.race?'Iron hide':'Fortitude'):(h.race?'Fangs':'Precision'))+' · '+(i?h.guard:h.power)+'</b><small>'+(i?'+20 maximum HP':'+3 attack damage · max 4')+'</small></div>'+
      '<button data-act="'+k+'"'+(!h.points||!i&&h.power>=4?' disabled':'')+'>Train</button></div>').join('')+
    '<h3>'+html(e.skill)+'</h3><p>'+html(e.effect)+' '+(h.race?'Bonus damage within two tiles.':'Bonus damage from four tiles away.')+'</p>'+
    '<h3>Mastery · '+h.mastery+' hits</h3>'+(h.path?'<p>'+ (h.path==='fury'?'Fury · +5 attack':'Ward · +35 HP')+'</p>':
      h.mastery>=12&&h.level>=3?'<p>Choose one permanent path.</p><div class="pair">'+btn('do-fury','Fury · +5 attack')+btn('do-ward','Ward · +35 HP')+'</div>':'<p>Reach level 3 and land 12 hits to choose a path.</p>')+
    btn('close','Return to the world','primary'),!browse)
  const tree=modal.querySelector<HTMLElement>('.canopy')
  if(tree)tree.scrollTop=scroll
  if(browse)modal.querySelector<HTMLElement>('.rune[aria-pressed=true]')?.focus({preventScroll:true})
}
function crowns(){
  const w=world!,h=player(w)
  const king=w.crowns[h.faction]===h.id
  const msg=king?'You hold the title. Your rivals can challenge you.':h.level<3?'Reach level 3 to challenge for your faction’s title.':
    !ready(w,h)?'Next challenge in '+Math.ceil((h.trial-w.tick)/10)+' seconds.':''
  dialog(w.crowns.length===2?'The two crowns':'Faction crowns',factionsIn(w).map((f,i)=>{
    const ruler=w.heroes.find(a=>a.id===w.crowns[i])
    return '<div class="row"><div><b>'+html(f.title)+'</b><small>'+html(f.name)+' realm</small><small>'+html(diplomacy(w,i))+'</small></div><div>'+(ruler?html(ruler.name)+' · Lv. '+ruler.level+'<small>Legitimacy '+legitimacy(w,ruler)+'/100</small><small>'+(nextContest(w,ruler)>w.tick?'Ordinary NPC bids in '+Math.ceil((nextContest(w,ruler)-w.tick)/10)+'s':'Open to NPC bids')+'</small>':'Vacant')+'</div></div>'
/* #standard
  }).join('')+'<p>Vacant titles are claimed immediately. Fight a ruler in a 24-second trial. Move to dodge, attack within 10 tiles and '+(w.progression?'aim '+html(lens.list(h)[0].name)+' with Q or its button':'burst within 3')+'. Highest remaining HP percentage wins. Ties favour the ruler. A loss costs 30 seconds of recovery.</p>'+
#classic */
  }).join('')+'<p>Vacant titles are claimed immediately. Fight a ruler in a 24-second trial. Move to dodge, attack within 10 tiles and burst within 3. Highest remaining HP percentage wins. Ties favour the ruler. A loss costs 30 seconds of recovery.</p>'+
// #end
    (msg?'<p>'+msg+'</p>':btn('trial',w.crowns[h.faction]?'Challenge ruler':'Claim title','primary'))+
    politics(w,h)+btn('chronicle','Political history')+'<h3>World chronicle</h3><div id="events">'+w.news.map(n=>'<p><em>D'+dayAt(n.time)+'</em>'+html(n.msg)+'</p>').join('')+'</div>')
}
function biography(id:number){
  const w=world!,h=w.heroes[id-1]
  if(!h)return
  const life=h.life,groups=factionsIn(w)
  const place=(id:string)=>html(spec(w.regions.find(a=>a.id===id)!).name)
  const name=(i:number)=>html(w.heroes[i-1].name)
  const date=(t:number|null)=>t===null||t<0?'Earlier':('Day '+dayAt(t))
  const tieList=life.ties.map(t=>{
    const kind=t.hunts>t.wins+t.losses?'Ally':'Rival'
    return '<div class="row"><div><b>'+name(t.id)+'</b><small>'+t.hunts+' shared hunts · '+t.wins+' wins · '+t.losses+' losses</small></div>'+kind+'</div>'
  }).join('')
  dialog(name(h.id),'<p>'+(w.civ.members[id-1].origin>=0?'Captain':h===player(w)?'You':session&&h.owned?'Player':h.mode==='auto'?'Roaming':'Dormant')+' · '+h.persona+' · '+html(groups[h.faction].name)+' · Level '+h.level+'</p>'+
    '<h3>'+(h.mode==='dormant'?'Resting':life.goal)+'</h3><p>'+place(h.regionId)+(h.exploration.target?' → '+place(h.exploration.target):'')+'</p>'+
    '<p>Discovered '+h.exploration.recent.map(place).join(' · ')+'</p>'+
/* #standard
    (w.progression?'<p>'+lens.hdr(h)+' · '+(h.race?'Demon':'Human')+' origin · Rank '+h.reinforcement+'/3</p>':'')+
#end */
    '<h3>Allies and rivals</h3>'+(tieList||'<p>Share a hunt or meet an opponent in a trial to form a bond.</p>')+
    '<h3>Reigns</h3>'+(life.titles.map(t=>'<p>'+html(groups[t.faction].title)+' · '+(t.end===-1?'Past reign':date(t.start)+' – '+(t.end===null?'Present':date(t.end)))+'</p>').join('')||'<p>No titles yet.</p>')+
    '<h3>Crown battles</h3>'+(life.battles.map(b=>'<p>'+date(b.tick)+' · '+b.outcome+' against '+name(b.opponent)+' · '+html(groups[b.faction].title)+'</p>').join('')||'<p>No battles yet.</p>')+
    '<h3>Recent memories</h3>'+h.memories.map(m=>'<p>'+html(m)+'</p>').join('')+btn('chronicle','Chronicle')+(session?'':btn('legacy','Back to Legacy','primary')))
}
function loadout(message=''){
  const w=world!,h=player(w)
  const row=(id:string,name:string,detail:string,current:boolean,locked=false)=>
    '<div class="row"><div><b>'+html(name)+'</b><small>'+html(detail)+'</small></div>'+
    (current?'Active':locked?'Locked':btn('kit-'+id,'Choose'))+'</div>'
  const skills=w.addons.flatMap(a=>a.skills)
  const groups=factionsIn(w)
  dialog('Loadout','<p>'+(message||'Attune to one element and equip one technique. Your race and home camp stay the same.')+'</p>'+
    '<h3>Elements</h3>'+elementsIn(w).map((e,i)=>row('attune-'+e.id,e.name,e.effect,h.affinity===i)).join('')+
    (skills.length?'<h3>Techniques</h3>'+skills.map(s=>row('equip-'+s.id,s.name,'Lv. '+s.level+' · +'+s.power+' '+(s.kind==='mend'?'HP per burst hit':s.kind+' damage'),h.skill===s.id,h.level<s.level)).join('')+(h.skill?btn('kit-equip-','Unequip','link'):''):'')+
    (groups.length>2?'<h3>Faction</h3>'+(w.crowns.includes(h.id)?'<p>Rulers must relinquish their crown before changing allegiance.</p>':'')+
    groups.map((f,i)=>row('pledge-'+f.id,f.name,f.title,h.faction===i,w.crowns.includes(h.id))).join(''):'')+btn('skills','Back to Skills','primary'))
}
function packSummary(p:Addon){
  const list=(items:{name:string}[])=>items.map(a=>html(a.name)).join(', ')
  return '<p>'+html(p.author)+' · '+html(p.license)+' · v'+p.version+'</p>'+
    (p.tree?'<p>Skill tree · '+list(p.tree.nodes)+'</p>':'')+
    (p.skills.length?'<p>Techniques · '+list(p.skills)+'</p>':'')+
    (p.elements.length?'<p>Elements · '+list(p.elements)+'</p>':'')+
    (p.factions.length?'<p>Factions · '+list(p.factions)+'</p>':'')+
    (p.bosses.length?'<p>Bosses · '+list(p.bosses)+'</p>':'')+
    (p.companions.length?'<p>Companions · '+list(p.companions)+'</p>':'')
}
function legacy(){
  const w=world!,h=player(w)
  const list=w.heroes.map(a=>'<div class="row"><div><b>'+html(a.name)+(w.crowns.includes(a.id)?' ♛':'')+' · Lv. '+a.level+'</b><small>'+html(factionsIn(w)[a.faction].name)+' / '+html(affinityOf(w,a).name)+' · '+a.kills+' kills</small><small>'+html(spec(region(w,a)).name)+' · '+a.persona+' · Reinforcement '+a.reinforcement+'/3</small><small>Explored '+a.exploration.recent.length+'/'+w.regions.length+' regions</small><small>'+a.wins+' reigns · '+a.falls+' defeats</small>'+btn('bio-'+a.id,'View history','link')+'</div>'+
    (a===h?'You':duelFor(w,a)?'Dueling':a.owned?'<div><small>'+ (a.mode==='auto'?'Roaming':'Dormant')+'</small>'+btn('take'+a.id,'Reclaim')+'</div>':'NPC')+'</div>').join('')
  dialog('Your legacy',list+'<h3>When you switch</h3><p>Choose what happens to '+html(h.name)+'.</p><div class="pair">'+
    btn('auto','Roam freely',leave==='auto'?'selected':'')+btn('dormant','Go dormant',leave==='dormant'?'selected':'')+'</div><p>'+
    (leave==='auto'?'Your hero can hunt, spend points, change allegiance, rebel and win or lose a crown.':'Your hero stops acting and gives up any title. Their skills, stats and history stay intact.')+'</p>'+
    (w.heroes.filter(a=>a.owned).length<MAX?btn('newhero','Create another hero','primary'):'<p>This world holds eight playable heroes.</p>'))
}
function previous(){
  dialog('Previous version saves','<p>Download the original, then use Import save in the older game. Your current world stays here. Progress after the upgrade is separate.</p>'+
    copies.map((raw,i)=>{
      const w=decode(raw),v=JSON.parse(raw)
      const version=v.v===3?(v.civ.v===3?'0.6.0 RC1':v.civ.v===2?'0.5.1':'0.5.0'):'legacy v'+v.v
      return '<p>'+html(player(w).name)+' · World '+w.seed+' · Tick '+w.tick+'</p>'+btn('original-'+i,'Download for '+version)
    }).join(''),false)
}
function download(raw:string,name:string){
  const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url;a.download=name+'.wob.json'
  a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)
}
let imported:{world:World,terrain:HTMLCanvasElement,source:string}|undefined
const picker=el('import') as HTMLInputElement
picker.onchange=async()=>{
  const file=picker.files?.[0]
  if(!file)return
  picker.value=''
/* #standard
  if(!screenTitle.hidden&&!shifted)runBook(async()=>{
    const w=await book.load(file)
    if(w)start(w)
  })
#classic */
  if(session)return
  const request=++selection,fromDialog=modal.open
  imported=destination=undefined
  try{
    if(file.size>SAVE_LIMIT)throw Error()
    const source=await file.text()
    if(request!==selection||fromDialog&&!modal.open)return
    const candidate=decode(source)
    // Prepare the map before offering to switch. Neither preview nor rejection rotates saves.
    const r=destination=inspect()
    imported={world:candidate,terrain:background(candidate,ascii),source}
    dialog('Import world','<p>File · '+describe(candidate)+'</p><p>Replaces · '+(r.head?describe(r.head.w):'No readable save')+'</p>'+
      (world?btn('export','Export this journey'):'')+(r.head?btn('local','Export saved world'):'')+
      (upgrading(source)?'<p>Keep the original file.</p>':'')+
      (r.error?'<p role="alert">'+notice(r)+'</p>'+btn('fileOnly','Play without saving'):btn('confirmImport','Use imported world','primary')),false)
  }catch(error){
    if(request!==selection||fromDialog&&!modal.open)return
    imported=undefined
    const reason=error instanceof Error&&error.message==='Duplicate save field'?'This file contains a repeated save field.':
      error instanceof Error&&error.message==='Isolated walkable cell.'?'The map has an unreachable area. Try another export.':'The save could not be loaded or drawn.'
    dialog('Cannot import','<p>'+reason+' Your world is unchanged.</p>'+btn('close','Close','primary'),false)
  }
// #end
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
  const h=player(w)
  dialog('World atlas','<p>Tile '+h.x+', '+h.y+' · Z cycles zoom. Move manually to cancel travel.</p><small>My route · '+h.exploration.recent.map(id=>html(spec(w.regions.find(t=>t.id===id)!).name)).join(' → ')+'</small>'+
/* #standard
    siteList(w,html,btn)+w.regions.map(area=>{
#classic */
    w.regions.map(area=>{
// #end
      const d=spec(area),here=area===r
      const count=w.heroes.filter(h=>h.regionId===area.id&&h.mode!=='dormant').length
      const action=here?'Here':exits.some(g=>g.to===area.id)?btn('gate-'+area.id,'Travel'):'Indirect'
/* #standard
      return '<div class="row"><div><b>'+html(d.name)+'</b><small>'+area.width+' × '+area.height+' · '+count+' present</small><small>'+html(banner(w,w.regions.indexOf(area)))+'</small>'+(area.pack?'<small>'+html(area.pack.id)+' · v'+area.pack.version+'</small>':'')+'</div>'+action+'</div>'
#classic */
      return '<div class="row"><div><b>'+html(d.name)+'</b><small>'+d.width+' × '+d.height+' · '+count+' present</small><small>'+html(banner(w,w.regions.indexOf(area)))+'</small>'+(area.pack?'<small>'+html(area.pack.id)+' · v'+area.pack.version+'</small>':'')+'</div>'+action+'</div>'
// #end
    }).join('')+w.addons.map(a=>'<h3>'+html(a.name)+'</h3>'+packSummary(a)+
      a.bosses.map(b=>{
        const area=w.regions.find(t=>t.id===b.region)!,beast=area.beasts.find(t=>t.boss===b.id)!
        return '<p>'+html(b.name)+' · '+html(spec(area).name)+' · '+(beast.spawn?'Recovering':beast.hp+' HP')+'</p>'+
          (area===r&&!beast.spawn?btn('hunt-'+beast.id,'Track boss'):'')
/* #standard
      }).join('')).join('')+'<p>Standard uses fixed content. Custom pack updates remain in Classic.</p>')
#classic */
      }).join('')).join('')+(session?'<p>The host manages map packs.</p>':'<h3>Expansion packs</h3><p>Moonrise adds a faction, magic and a boss to the Vale. Find the new choices under Skills and Companions.</p><div class="stack">'+
    (w.regions.some(a=>a.pack?.id===bundled.id)?'':btn('bundled','Add Ember Reach'))+
    (w.addons.some(p=>p.id===moonrise.id)?'':btn('moonrise','Add Moonrise'))+btn('addpack','Import or update a pack')+'</div>'))
// #end
}
function previewPack(p:Pack|Addon){
  try{
    if(p.api===2||p.api===3){
      staged=stagePack(world!,p)
      const update=world!.addons.some(a=>a.id===p.id)
      dialog(update?'Update expansion':'Add expansion','<h3>'+html(p.name)+'</h3>'+packSummary(p)+
        '<p>Export a backup first. This content stays with your world.</p>'+btn('install',update?'Apply update':'Add to this world','primary'),false)
      return
    }
    const update=world!.regions.some(a=>a.pack?.id===p.id)
    const copy=stagePack(world!,p)
    const area=copy.regions.find(a=>a.pack?.id===p.id)!
    staged=copy
    dialog(update?'Update region':'Add region','<h3>'+html(spec(area).name)+'</h3><p>'+html(p.id)+' · version '+p.version+'<br>'+area.width+' × '+area.height+' · '+area.beasts.length+' creatures</p><p>'+html(p.author)+' · '+html(p.license)+'</p><p>'+(update?'The revised pack will replace the prior version in this world.':'This adds a gate in '+html(spec(copy.regions.find(a=>a.id===p.link.from)!).name)+'.')+' Export a backup before changing packs.</p>'+btn('install',update?'Apply update':'Add to this world','primary'),false)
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
  }catch{dialog('Cannot add region','<p>Choose a pack JSON file under 32 KB.</p>',false)}
}
function action(id:string){
/* #standard
  if(bookAction(id))return
#classic */
  if(['copy','other','offline','resume','check','back','replace','create'].includes(id)&&!preview)return
  if(!session){
    if(id==='close'||id==='import'||id==='replace'||id==='create')cancelImport()
    if(id==='review')return resolveSave(true)
    if(id==='local'&&destination?.head)return download(destination.head.source,'Vale-local')
    if(id==='discard'&&modal.open&&destination){
      if(!matches(destination,inspect())&&!destination.error)return resolveSave(true)
      review();showTitle();return
    }
    if(id==='retry'){modal.close();persist();return}
    if(id==='portable'&&writer){
      writer.blocked=true;busy=leaving=undefined
      statusText('Unsaved · Export only');modal.close();return
    }
    if(id==='fileOnly'&&modal.open&&imported&&destination){
      beginLocal(destination,imported.world,imported.source,imported.terrain,true);return
    }
  }
// #end
  tone()
  if(world&&id==='steel'){toggleSteel();draw(performance.now());journal();return}
  if(world&&id.startsWith('node:')){
    selectedSkill=id.slice(5);skills(true);return
  }
  if(world&&id.startsWith('cast:')){
    const slot=Number(id[5]),h=player(world)
    if(!h.build.slots[slot]){if(!duelFor(world,h))skills();return}
    if(session)session.command(id)
    else next.slot=slot
    return
  }
  if(session){
    if(['home','legacy','export','import','bundled','install','addpack','newhero','create','replace','confirmImport'].includes(id)||id.startsWith('take'))return
    if(id.startsWith('do-')||['power','guard','trial','drink','attack','burst'].includes(id)){
      session.command(id.startsWith('do-')?id.slice(3):id)
      if(modal.open)modal.close()
      return
    }
  }
  if(!session&&id.startsWith('original-')){
    const raw=copies[Number(id.slice(9))]
    if(raw){const w=decode(raw);download(raw,'Vale-'+w.seed+'-before-upgrade-'+w.tick)}
    return
  }
  if(id==='journal'&&world&&duelFor(world,player(world))){notify('Workshop unavailable during a duel.');return}
  if(world&&duelFor(world,player(world))&&['skills','travel','crowns','legacy','trial','drink','zoom'].includes(id))return
  if(id.startsWith('do-')&&world){
    const cmd=id.slice(3)
    command(world,player(world),cmd);update()
    if(cmd==='pact')crowns()
    else if(cmd==='fury'||cmd==='ward'||cmd.startsWith('learn:')||cmd.startsWith('slot:'))skills()
    else journal()
    return
  }
  if(id.startsWith('bio-')){biography(Number(id.slice(4)));return}
  if(id.startsWith('pet-')){selectPet(id.slice(4),world);pets();return}
  if(id.startsWith('hunt-')){
    const b=quarry(region(world!),Number(id.slice(5)))
    if(b?.boss){clearInput();prey=b.id;modal.close();notify('Hunting '+creature(world!,region(world!),b).name)}
    return
  }
  if(id.startsWith('kit-')&&!session&&world){
    const ok=command(world,player(world),id.slice(4))
    if(ok){
      const h=player(world)
      el('attack').innerHTML=pic(elements[h.affinity]?.name??'crown')+'Attack <kbd>Space</kbd>'
      icons(el('attack'));update()
    }
    loadout(ok?'':'Finish your current attack before changing elements.');return
  }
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
/* #standard
    case 'resume':if(cached){pending=resumeSource??pending;start(cached)}break
    case 'home':persist();showTitle();break
#classic */
    case 'check':review();showTitle();break
    case 'other':case 'copy':download((id==='copy'?preview!.head:preview!.tie)!.source,'Vale-copy');break
    case 'offline':beginLocal(preview!,cached!,preview!.head!.source,undefined,true);break
    case 'resume':{
      const r=inspect()
      if(!matches(preview!,r)){
        // A confirmed healthy recovery source may retry after a failed read of its
        // damaged sibling. An incomplete title itself never authorizes rotation.
        if(!preview!.error&&preview!.head&&r.error==='read'&&preview!.damaged&&r.head?.key===preview!.head.key&&r.raw[r.head.key]===preview!.raw[r.head.key]){
          beginLocal(preview!,cached!,preview!.head.source)
        }else{review(r,true);showTitle()}
      }else if(r.head)beginLocal(r,r.head.w,r.head.source)
      break
    }
    case 'home':leaving=writer;persist();break
// #end
    case 'replace':dialog('New world','<p>Entering a new world will replace this local save. Continue your current journey and use Menu to export it first if you want to keep a copy.</p>'+btn('create','Create a new world','primary'));break
    case 'create':race=0;affinity=0;draft=randomName();showTitle(true);break
/* #standard
    case 'back':showTitle();break
#classic */
    case 'back':review();showTitle();break
// #end
    case 'import':picker.click();break
    case 'confirmImport':if(imported&&modal.open){
/* #standard
      pending=upgrading(imported.source)?imported.source:undefined
      start(imported.world,imported.terrain);imported=undefined
#classic */
      if(destination&&verify(destination))beginLocal(destination,imported.world,imported.source,imported.terrain)
// #end
    }break
    case 'previous':if(!session)previous();break
    case 'export':if(world)download(JSON.stringify(world),'Vale-'+world.seed+'-day-'+day(world));break
    case 'pets':pets();break
    case 'moth':case 'none':pets(selectPet(id==='moth'?'Moon moth':'none')?'':'Using for this session. Storage unavailable.');break
    case 'custom':petInput.click();break
    case 'menu':menu();break
    case 'zoom':zoom=(zoom+1)%3;change('zoom',['1×','1.4×','0.8×'][zoom]);draw(performance.now());break
    case 'view':ascii=!ascii;base=background(world!,ascii);draw(performance.now());modal.close();break
    case 'skills':skills();break
    case 'guard':case 'power':command(world!,owner()!,id);update();skills();break
    case 'chronicle':chronicle();break
    case 'crowns':crowns();break
    case 'trial':
      command(world!,owner()!,'trial');update()
/* #standard
      if(duelFor(world!,owner()!)){modal.close();clearInput();effects=[];draw(performance.now());persist();notify(world.progression?'Dodge and fire · Q aims '+lens.list(owner())[0].name:'Dodge and fire · Burst within 3 tiles')}
#classic */
      if(duelFor(world!,owner()!)){modal.close();clearInput();effects=[];draw(performance.now());persist();notify('Dodge and fire · Burst within 3 tiles')}
// #end
      else crowns()
      break
    case 'journal':journal();break
    case 'drink':
      if(command(world!,owner()!,'drink')){update();persist();notify('Used one tonic')}
      else notify('Full health or no tonics')
      break
    case 'travel':atlas();break
    case 'kit':if(!session)loadout();break
    case 'moonrise':if(!session)previewPack(moonrise as Addon);break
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
  if(b&&!b.disabled&&b.isConnected!==false&&!(event.detail>1&&b.dataset.act?.startsWith('do-forge:')))action(b.dataset.act!)
})
modal.addEventListener('click',e=>{
/* #standard
  if(atDoor)return
#end */
  const r=modal.getBoundingClientRect()
  if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close()
})
modal.addEventListener('close',()=>{
/* #standard
  if(!modal.open){aiming=undefined;imported=undefined;staged=undefined}
#classic */
  // A closed dialog queues this event. It may belong to the previous
  // file, while the next title selection is still reading asynchronously.
  if(!modal.open){if(destination)cancelImport();staged=undefined}
// #end
  if(screenTitle.hidden)map.focus({preventScroll:true})
})
map.addEventListener('click',e=>{
  if(paused()||!world||!view)return
  const place=region(world),h=player(world),arena=duelFor(world,h)
  if(view.actor!==h.id||view.area!==(arena?'arena':place.id))return
/* #standard
  // A resize can change the projection before the next animation frame.
  if(!arena){
    const frame=camera(place,h,window.innerWidth<=600,zoom,view)
    if(frame.cols!==view.cols||frame.x!==view.x||frame.y!==view.y)return
  }
#end */
  const p=pick(view,map.getBoundingClientRect(),e)
  if(!p)return
  if(arena){goal=p;return}
  route=undefined
  const door=gates(world.regions,place.id).find(g=>!dist(g,p))
  if(door){walkTo(door.to);return}
  const b=occupant(place,p)
  if(b){prey=b.id;goal=undefined;notify('Hunting '+creature(world,place,b).name,1000)}
  else if(open(place,p)){goal=p;prey=undefined}
  else notify('Blocked. Use paths and bridges.',1200)
})
window.addEventListener('keydown',e=>{
  if(e.repeat&&(e.key==='Enter'||e.key===' ')&&modal.open){e.preventDefault();return}
/* #standard
  if(modal.open&&aiming){
    const d=['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].indexOf(e.key)
    if(d>=0){e.preventDefault();action('face'+d)}
    return
  }
  if(strict&&!paused()&&e.key.toLowerCase()==='r'&&!e.repeat&&!e.ctrlKey&&!e.metaKey)action('guideTurn')
  if(paused()||e.ctrlKey||e.metaKey||e.altKey)return
#classic */
  if(modal.open||!screenTitle.hidden||e.ctrlKey||e.metaKey||e.altKey)return
// #end
  const k=e.key.toLowerCase()
  if(moves[k]||k===' '){
    e.preventDefault()
    if(!e.repeat){
      held.add(k)
      if(k===' '){if(session)session.command('attack');else next.attack=true}
      else{route=undefined;prey=undefined;goal=undefined;[next.dx,next.dy]=moves[k]}
    }
  }else if(!e.repeat){
    const key:Record<string,string>={1:'cast:0',2:'cast:1',3:'cast:2',q:'burst',z:'zoom',k:'skills',c:'crowns',l:'legacy',m:'travel',j:'journal',h:'drink',escape:'menu'}
    if(key[k]){e.preventDefault();action(key[k])}
  }
})
window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()))
window.addEventListener('resize',()=>{resize();if(world&&screenTitle.hidden){update();draw(performance.now())}})
window.addEventListener('blur',()=>{clearInput();persist()})
document.addEventListener('visibilitychange',()=>{clearInput();last=performance.now();persist()})
window.addEventListener('pagehide',persist)
logo(canvas('logo').getContext('2d')!)
restorePet();setSound()
if(session){
  panel.textContent='Joining shared world…';resize()
  session.start(receive,status)
}else{
/* #standard

#classic */
  picker.addEventListener('cancel',cancelImport)
  saved.setAttribute('role','status')
  review()
// #end
  showTitle()
}
icons();requestAnimationFrame(frame)
