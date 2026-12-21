// CI smoke test for the standalone HTML. Each case gets an empty, disposable profile.
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
function smoke(){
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
      '--window-size='+size,'--user-data-dir='+join(dir,'profile'),'--dump-dom',pathToFileURL(file).href
    ],{encoding:'utf8',timeout:30000})
    const status=result.stdout?.match(/<output>(.*?)<\/output>/s)?.[1]
    if(result.status!==0||status!=='PASS')throw Error(status||result.error||result.stderr||'Smoke test did not finish')
    console.log('PASS · Chrome '+size+' · creation, combat, menus, ASCII, handoff, reclaim and resume')
  }finally{rmSync(dir,{recursive:true,force:true,maxRetries:3})}
}
