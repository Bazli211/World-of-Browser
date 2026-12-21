// CI smoke test for the standalone HTML. Each case gets an empty, disposable profile.
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
async function smoke(){
  const result=document.createElement('output')
  document.body.appendChild(result)
  const q=selector=>{
    const item=document.querySelector(selector)
    if(!item)throw Error('Missing '+selector)
    return item
  }
  function check(ok,message){if(!ok)throw Error(message)}
  const click=name=>q('[data-act="'+name+'"]').click()
  const key=(name,type='keydown')=>window.dispatchEvent(new KeyboardEvent(type,{key:name}))
  let t=performance.now()
  function run(n){for(let i=0;i<n;i++)window.gameFrame(t+=100)}
  function fits(){check(document.documentElement.scrollWidth<=innerWidth+1,'Horizontal overflow')}
  async function chooseSave(w){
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
    key('Escape');click('home')
    check(q('#panel').innerText.includes('Continue journey'),'Save menu failed')
    click('resume')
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
      const before=snapshots()
      await chooseSave(bad)
      check(q('dialog h2').textContent==='Cannot import','Open border accepted')
      check(before===snapshots(),'Rejected import changed saved data')
      click('close')
      run(1)
      check(q('#name').textContent.startsWith('Rowan'),'Active hero replaced')
      key('Escape');click('view')
    }
    key('Escape')
    await chooseSave(candidate)
    click('confirmImport')
    key('Escape');click('view');run(1)
    check(q('#name').textContent.startsWith('Mira'),'Valid import failed')
    check(engine.player(storage.load(localStorage).w).name==='Mira','Valid import not saved')
    fits()
    key('m')
    const beforePack=snapshots(),file=q('#packInput'),transfer=new DataTransfer()
    transfer.items.add(new File(['{"api":999}'],'invalid.json'))
    file.files=transfer.files
    await file.onchange()
    check(q('dialog h2').textContent==='Cannot add region'&&beforePack===snapshots(),'Invalid pack changed save')
    click('close');key('m');click('bundled');click('install')
    const destination=modules.regions.bundled.region.id
    click('gate-'+destination);run(30)
    check(q('#place').textContent==='Ember Reach'&&q('#map').width===464,'Atlas crossing failed')
    fits()
    key('Escape');click('view');run(2)
    key('Escape');click('home');click('resume')
    check(q('#place').textContent==='Ember Reach','Did not resume in expansion')
    key('m');click('gate-'+modules.regions.VALE);run(4)
    check(q('#place').textContent==='The Vale'&&q('#map').width===560,'Return crossing failed')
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
    const trial=engine.createWorld(70,'Sora',0,0)
    for(const h of trial.heroes.slice(0,2))Object.assign(h,{level:3,points:2,mastery:12})
    engine.trial(trial,trial.heroes[1])
    key('Escape');await chooseSave(trial);click('confirmImport')
    key('k');click('do-fury');click('close')
    key('c');click('trial');key(' ');run(4)
    check(q('#place').textContent==='Crown trial'&&q('#map').width===360,'Trial did not start')
    fits()
    key('Escape');click('home');click('resume')
    key(' ');run(245);key(' ','keyup')
    check(q('#place').textContent==='The Vale'&&q('#map').width===560,'Trial did not resolve')
    key('c')
    check(q('dialog').textContent.includes('defeated'),'Trial result not recorded')
    fits()
    result.textContent='PASS'
  }catch(error){result.textContent=String(error)}
}
// Only the test copy overrides the frame clock. The game script is unchanged.
const instrumented=html.replace('<script>', '<script>window.requestAnimationFrame=f=>window.gameFrame=f;Math.random=()=>2026/4294967296</script><script>')
  .replace('</body>',()=>'<script>('+smoke.toString()+')()</script></body>')
for(const size of ['1366,768','390,844']){
  const dir=mkdtempSync(join(tmpdir(),'wob-'))
  try{
    const file=join(dir,'test.html')
    writeFileSync(file,instrumented)
    const result=spawnSync(process.env.CHROME_BIN||'google-chrome',[
      '--headless','--disable-gpu','--disable-background-networking','--no-first-run',
      '--window-size='+size,'--user-data-dir='+join(dir,'profile'),'--virtual-time-budget=5000','--dump-dom',pathToFileURL(file).href
    ],{encoding:'utf8',timeout:30000})
    const status=result.stdout?.match(/<output>(.*?)<\/output>/s)?.[1]
    if(result.status!==0||status!=='PASS')throw Error(status||result.error||result.stderr||'Smoke test did not finish')
    console.log('PASS · Chrome '+size+' · creation, combat, menus, handoff, reclaim, resume, pixel/ASCII edges, rejected and valid imports, atlas round trip + reload, journal, pets, playable crown duel')
  }finally{rmSync(dir,{recursive:true,force:true,maxRetries:3})}
}
