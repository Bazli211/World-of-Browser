// CI smoke test for the standalone HTML. Each case gets an empty, disposable profile.
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {spawn} from 'node:child_process'
import {once} from 'node:events'

const html=readFileSync(process.env.WOB_HTML||new URL('../index.html',import.meta.url),'utf8')
async function smoke(){
  const report=status=>console.log('WOB_RESULT='+encodeURIComponent(status)+';')
  const q=selector=>{
    const item=document.querySelector(selector)
    if(!item)throw Error('Missing '+selector)
    return item
  }
  function check(ok,message){if(!ok)throw Error(message)}
  // Drain the Classic writer before inspecting durable state or replacing a session.
  const settled=()=>navigator.locks?.request('wob.classic',()=>{})
  const click=name=>q('[data-act="'+name+'"]').click()
  const key=(name,type='keydown')=>window.dispatchEvent(new KeyboardEvent(type,{key:name}))
  let t=performance.now()
  function run(n){for(let i=0;i<n;i++)window.gameFrame(t+=100)}
  function fits(){check(document.documentElement.scrollWidth<=innerWidth+1,'Horizontal overflow')}
  async function chooseSave(w){
    await settled()
    const picker=q('#import'),transfer=new DataTransfer()
    transfer.items.add(new File([JSON.stringify(w)],'test.wob.json',{type:'application/json'}))
    picker.files=transfer.files
    await picker.onchange()
  }
  try{
    fits()
    check(q('#logo').getContext('2d').getImageData(0,0,110,40).data.some(v=>v>0),'Logo missing')
    click('race1');click('elem1')
    q('#creator').requestSubmit()
    fits()
    check(!q('#play').hidden&&q('#info').textContent.includes('Demon / Water'),'Creation failed')
    await settled()
    check(q('#saved').textContent==='Saved locally','Local save failed')
    key(' ');run(45);key(' ','keyup')
    check(!q('#xpText').textContent.startsWith('0 /'),'Attack failed')
    key('Escape')
    check(q('dialog').open,'Pause failed')
    click('view')
    key('l');click('auto');click('newhero')
    q('#heroName').value='Tern'
    q('#heroName').dispatchEvent(new Event('input'))
    q('#creator').requestSubmit()
    run(5)
    check(q('#name').textContent.startsWith('Tern'),'Switch failed')
    key('l');click('dormant');click('take1')
    check(q('#name').textContent.startsWith('Rowan'),'Reclaim failed')
    key('Escape');click('home');await settled()
    check(q('#panel').innerText.includes('Continue journey'),'Save menu failed')
    click('resume');await settled()
    check(q('#name').textContent.startsWith('Rowan'),'Resume failed')
    const {engine,storage,world}=modules
    const snapshots=()=>JSON.stringify(storage.slots.map(key=>localStorage.getItem(key)))
    const candidate=engine.createWorld(42,'Mira',0,0)
    const bad=structuredClone(candidate)
    bad.regions[0].terrain[0]=':'+bad.regions[0].terrain[0].slice(1)
    bad.regions[0].terrain[bad.regions[0].height-1]=bad.regions[0].terrain.at(-1).slice(0,-1)+':'
    for(const ascii of [true,false]){
      // Exercise the real canvas even when the decoder would reject this map.
      const layer=world.background(bad,ascii)
      check(layer.getContext('2d').getImageData(0,0,16,16).data.some(v=>v>0),'Empty boundary tile')
      key('Escape')
      await settled()
      const before=snapshots()
      await chooseSave(bad)
      check(q('dialog h2').textContent==='Cannot import','Open border accepted')
      check(before===snapshots(),'Rejected import changed saved data')
      click('close')
      run(1)
      check(q('#name').textContent.startsWith('Rowan'),'Active hero replaced')
      key('Escape');click('view')
    }
    const boxed=structuredClone(candidate),camp=engine.player(boxed)
    for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){
      const r=engine.region(boxed),row=[...r.terrain[camp.y+dy]]
      row[camp.x+dx]='#'
      r.terrain[camp.y+dy]=row.join('')
    }
    key('Escape')
    await settled()
    const savedBeforeIsland=snapshots()
    await chooseSave(boxed)
    check(q('dialog h2').textContent==='Cannot import','Disconnected camp accepted')
    check(savedBeforeIsland===snapshots(),'Island import rotated a save slot')
    click('close')
    key('Escape')
    await chooseSave(candidate)
    click('confirmImport');await settled()
    key('Escape');click('view');run(1)
    check(q('#name').textContent.startsWith('Mira'),'Valid import failed')
    check(engine.player(storage.load(localStorage).w).name==='Mira','Valid import not saved')
    fits()
    key('m')
    await settled()
    const beforePack=snapshots(),file=q('#packInput'),transfer=new DataTransfer()
    transfer.items.add(new File(['{"api":999}'],'invalid.json'))
    file.files=transfer.files
    await file.onchange()
    check(q('dialog h2').textContent==='Cannot add region'&&beforePack===snapshots(),'Invalid pack changed save')
    click('close');key('m');click('bundled');click('install')
    const destination=modules.regions.bundled.region.id
    click('gate-'+destination);run(30)
    check(q('#place').textContent==='Ember Reach'&&window.source===modules.regions.bundled.region.id,'Atlas crossing failed')
    fits()
    key('Escape');click('view');run(2)
    key('Escape');click('home');await settled();click('resume');await settled()
    check(q('#place').textContent==='Ember Reach','Did not resume in expansion')
    key('m');click('gate-'+modules.regions.VALE);run(4)
    check(q('#place').textContent==='The Vale'&&window.source===modules.regions.VALE,'Return crossing failed')
    key('j');click('do-contract')
    check(q('dialog').textContent.includes('0 of 3'),'Journal contract failed')
    click('close')
    key('Escape');click('pets');click('moth');click('close');run(3)
    check(modules.pets.petName()==='Moon moth','Cosmetic not selected')
    key('Escape');click('pets')
    const png=await new Promise(resolve=>q('#face').toBlob(resolve,'image/png'))
    const pet=q('#petInput'),sprites=new DataTransfer()
    sprites.items.add(new File([png],'companion.png',{type:'image/png'}))
    pet.files=sprites.files
    await pet.onchange()
    check(modules.pets.petName()==='Custom','Custom sprite import failed')
    click('close');run(1)
    key('m');click('moonrise')
    check(q('dialog').textContent.includes('Eclipse Howler'),'Missing expansion preview')
    click('install');click('close')
    key('k');click('kit');click('kit-attune-wob.moonrise:lunar');click('kit-equip-wob.moonrise:gleam')
    click('kit-pledge-wob.moonrise:watch');click('close')
    check(q('#info').textContent.includes('Night Watch / Lunar'),'Loadout was not applied')
    key('Escape');click('pets');click('pet-wob.moonrise:pip')
    check(q('dialog').textContent.includes('Following you · Pip'),'Pack companion failed')
    click('close');run(2)
    key('Escape');click('home');await settled();run(2);click('resume');await settled()
    check(q('#info').textContent.includes('Night Watch / Lunar'),'Lost expansion on resume')
    key('l');click('bio-2')
    check(q('dialog').textContent.includes('Allies and rivals'),'History missing')
    click('close');key('m');click('hunt-16');run(5)
    fits()
    const dated=engine.createWorld(2,'Clock',0,0)
    for(const t of [0,600,1200]){
      while(dated.tick<t)engine.tick(dated,{})
      check(engine.command(dated,engine.player(dated),'pledge-'+modules.regions.data.factions[1-engine.player(dated).faction].id),'Pledge')
    }
    key('Escape');await chooseSave(dated);click('confirmImport');await settled()
    key('j');click('chronicle')
    const dates=[...document.querySelectorAll('article')].filter(a=>a.textContent.includes('new pledge')).map(a=>a.querySelector('em').textContent)
    check(dates.join(',')==='Day 3,Day 2,Day 1','Chronicle dates '+dates)
    click('close')
    for(let i=0;i<75;i++)modules.civ.record(dated,'defend',0,'trial',2,3)
    key('Escape');await chooseSave(dated);click('confirmImport');await settled()
    key('j');click('chronicle');q('#milestones summary').click()
    check(q('#milestones').open&&q('#milestones').innerText.includes('commissioned'),'Lost milestones')
    q('#milestones button').click();check(q('dialog').textContent.includes('Recent memories'),'Missing archived biography')
    click('close')
    const idle=engine.createWorld(1,'Idle',1,1)
    for(let i=0;i<7200;i++)engine.tick(idle,{})
    key('Escape');await chooseSave(idle);click('confirmImport');await settled()
    for(let i=0;i<2;i++){
      const readable=()=>{fits();check(q('dialog').scrollWidth<=q('dialog').clientWidth+1,'Panel clipped')}
      key('j');check(q('dialog').textContent.includes('materials'),'Missing public stores');readable()
      click('chronicle');readable()
      for(const filter of ['h2','f1','r0']){
        q('#scope').value=filter;q('#scope').dispatchEvent(new Event('change'))
        check(q('#scope').value===filter&&q('article').innerText.includes('Day'),'Missing chronicle');readable()
      }
      q('article button').click();check(q('dialog').textContent.includes('Recent memories'),'Missing biography');readable()
      click('close');key('m');check(q('dialog').textContent.includes('unrest'),'Missing banner');readable()
      click('close');key('c');check(q('dialog').textContent.includes('Legitimacy'),'Missing legitimacy');readable();click('close')
      key('Escape');click('view');run(1)
    }
    // Reproduce an older title with no dates and a compatible rename at the maximum label length.
    const names={api:2,id:'test.long',version:1,requires:{'wob.base':1},name:'Court',author:'Test',license:'MIT',
      factions:[{id:'test.long:house',name:'Court',title:'Warden'}],skills:[],elements:[],companions:[],bosses:[]}
    const original=storage.stagePack(idle,names)
    const wide='ABCDEFGHIJKLMNOPQRSTUVWX'
    names.version++;names.factions[0].name=wide;names.factions[0].title=wide
    const revised=storage.stagePack(original,names)
    revised.heroes[1].life.titles[0].start=null
    key('Escape');await chooseSave(revised);click('confirmImport');await settled()
    key('c')
    check(q('dialog').textContent.includes(wide)&&q('dialog').scrollWidth<=q('dialog').clientWidth+1,'Renamed faction clipped')
    click('close');key('l');click('bio-2')
    check(q('dialog').textContent.includes('Earlier'),'Undated reign')
    click('close')
    for(const clock of [300,301])for(const ascii of [0,1]){
      const w=engine.createWorld(42,'Rowan',0,0),pack=modules.regions.bundled
      engine.install(w,pack)
      for(const h of w.heroes.slice(0,2))Object.assign(h,{level:3,points:2})
      Object.assign(w.heroes[0],pack.link.exit)
      engine.trial(w,w.heroes[0])
      w.tick=w.regions[0].clock=clock
      key('Escape');await chooseSave(w);click('confirmImport');await settled()
      key('Escape');click(q('[data-act="view"]').textContent.includes('ASCII')===!!ascii?'view':'close')
      key('m');click('gate-'+pack.region.id);run(1)
      check((q('#place').textContent==='Crown trial')===(clock===301),'Crossing did not match setup')
      if(clock===301&&ascii){key('Escape');click('home');await settled();click('resume');await settled()}
      let limit=245
      while(q('#place').textContent==='Crown trial'&&limit-->0)run(1)
      const map=q('#map'),box=map.getBoundingClientRect(),entry=pack.link.entry
      check(q('#place').textContent==='Ember Reach'&&window.source===pack.region.id&&window.picture.actor===1&&window.picture.area===pack.region.id,'Stale Vale terrain')
      const back=()=>{
        const v=window.picture
        map.dispatchEvent(new MouseEvent('click',{clientX:box.left+(entry.x+.5-v.x)*box.width/v.cols,clientY:box.top+(entry.y+.5-v.y)*box.height/v.rows}))
        run(1)
        check(window.intent.travel===pack.link.from,'Return gate picked on wrong layer at '+clock)
      }
      back()
      // At 300 movement is cooling down. A trial starts on 303 and clears travel.
      if(clock===300){
        run(1)
        check(q('#place').textContent==='Crown trial','Expected delayed trial')
        while(q('#place').textContent==='Crown trial'&&limit-->0)run(1)
        back()
      }
      check(q('#place').textContent==='The Vale','Return journey failed at '+clock)
    }
    const trial=engine.createWorld(70,'Sora',0,0)
    for(const h of trial.heroes.slice(0,2))Object.assign(h,{level:3,points:2,mastery:12})
    engine.trial(trial,trial.heroes[1])
    key('Escape');await chooseSave(trial);click('confirmImport');await settled()
    key('k');click('do-fury')
    check(q('.links path')&&q('.study'),'Skill tree missing')
    const tree=q('dialog')
    for(const box of [tree,q('.canopy'),q('.study'),q('#hotbar')])
      check(box.scrollWidth<=box.clientWidth+1,'Skill tree overflow at '+innerWidth+' on '+(box.id||box.className)+' '+box.scrollWidth+'/'+box.clientWidth)
    click('node:wob.base:block')
    check(q('[data-act="do-slot:0:wob.base:block"]').disabled,'Unlearned skill available')
    click('do-learn:wob.base:block')
    check(q('#hot0').textContent.includes('Empty'),'Skill equipped automatically')
    click('do-slot:0:wob.base:block')
    click('node:wob.base:hide');click('do-learn:wob.base:hide');click('do-slot:3:wob.base:hide')
    check(q('#hot3').textContent.includes('Iron Skin'),'Passive not equipped')
    click('close');fits()
    key('1');run(2)
    check(q('#hot0').disabled&&q('#hot0').textContent.includes('s'),'Cooldown did not start')
    key('Escape');click('home');await settled();click('resume');await settled()
    check(q('#hot0').disabled&&q('#hot3').textContent.includes('Iron Skin'),'Lost loadout or cooldown')
    run(40);click('cast:0');run(1)
    check(q('#hot0').disabled,'Hotbar tap did not cast')
    fits()
    key('c');click('trial');key(' ');run(4)
    check(q('#place').textContent==='Crown trial'&&q('#map').width===360,'Trial did not start')
    fits()
    key('Escape');click('home');await settled();click('resume');await settled()
    key(' ');run(245);key(' ','keyup')
    check(q('#place').textContent==='The Vale'&&window.source===modules.regions.VALE,'Trial did not resolve')
    key('c')
    check(q('dialog').textContent.includes('defeated'),'Trial result not recorded')
    fits()
    report('PASS')
  }catch(error){report(String(error))}
}
// Only the test copy overrides the frame clock. The game script is unchanged.
const instrumented=html.replace('<script>', '<script>window.requestAnimationFrame=f=>window.gameFrame=f;Math.random=()=>2026/4294967296</script><script>')
  .replace('base.width=W*16;', 'base.originId=rmap.id;base.width=W*16;')
  .replace('view=v\n}', 'view=v;window.source=base.originId;window.picture=v\n}')
  .replace('const fx=tick(w,input)','window.intent=input;const fx=tick(w,input)')
  .replace('</body>',()=>'<script>('+smoke.toString()+')()</script></body>')
for(const size of ['1366,768','390,844']){
  const dir=mkdtempSync(join(tmpdir(),'wob-'))
  try{
    const file=join(dir,'test.html')
    writeFileSync(file,instrumented)
    // File decoding and toBlob run outside Chrome's virtual clock. Keep this real
    // disposable process alive until the async smoke test reports its own result.
    const child=spawn(process.env.CHROME_BIN||'google-chrome',[
      '--headless','--disable-gpu','--disable-background-networking','--no-first-run',
      '--window-size='+size,'--user-data-dir='+join(dir,'profile'),'--enable-logging=stderr',
      pathToFileURL(file).href
    ],{timeout:30000,stdio:['ignore','ignore','pipe']})
    let log='',status
    child.stderr.setEncoding('utf8')
    child.stderr.on('data',chunk=>{
      log=(log+chunk).slice(-32768)
      const message=log.match(/WOB_RESULT=([^;\s]+);/)
      if(message&&!status){status=decodeURIComponent(message[1]);child.kill()}
    })
    await once(child,'close')
    if(status!=='PASS')throw Error(status||'Chrome '+size+' exited without reporting. '+log.split('\n').filter(l=>l.includes('CONSOLE')).slice(-4).join('\n'))
    console.log('PASS · Chrome '+size+' · creation, civilizations, chronicle, combat, skill graph, hotbar, cooldown resume, menus, handoff, reclaim, resume, pixel/ASCII edges, rejected and valid imports, atlas round trip + reload, journal, pets, crown duel, NPC history, Moonrise pack and reload')
  }finally{rmSync(dir,{recursive:true,force:true,maxRetries:3})}
}

await import('./camera-browser.mjs')
