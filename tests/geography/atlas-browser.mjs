// Reuse the disposable camera Chrome session. Load an uninstrumented file
// and compare the browser's actual terrain and selection with Node.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
import {atlas} from '../../tools/f05c/atlas.mjs'
import {landscape} from '../../src/landscape.ts'

export async function checkAtlas(dir,js,send){
  const file=join(dir,'basin.html')
  writeFileSync(file,atlas())
  for(const [width,height,mobile,seed] of [[1366,768,false,21],[390,844,true,42]]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1.25})
    await send('Emulation.setTouchEmulationEnabled',{enabled:mobile})
    if(!mobile)await send('Page.navigate',{url:pathToFileURL(file).href})
    else await js("el('seed').value='42';el('generate').click()")
    for(let i=0;i<200;i++){
      await sleep(50)
      try{if(await js("location.pathname.endsWith('/basin.html')&&current?.p.seed==="+seed))break}catch{}
    }
    const p=landscape(seed)
    const bridge=p.sites.find(s=>s.id.endsWith(':bridge-1'))
    assert.equal(await js("el('caption').textContent"),'Basin · Seed '+seed+' · 1,000²')
    assert.equal(await js("el('name').textContent"),bridge.name)
    assert.deepEqual(await js('[x,y,current.g.ready,current.g.stats.processed,current.p.read(x,y)]'),
      [bridge.x,bridge.y,true,2048,'='])
    assert.ok(await js("document.documentElement.scrollWidth<=innerWidth+1&&el('detail').scrollWidth<=el('detail').clientWidth+1"))
    assert.ok(await js("el('summary').textContent.startsWith('17 sites connected')"))
    const sizes=await js('[current.ms,current.p.planBuffers,current.g.stats.retainedBuffers]')
    await js("el('next').click();el('grid').click()")
    assert.equal(await js("el('name').textContent"),'Central Pass')
    await js("select.value='wob.frontier:habitat-1';select.dispatchEvent(new Event('change'))")
    assert.ok(await js("el('note').textContent.includes('25 legal spawn tiles')"))
    await js('map.scrollIntoView({block:"center"})')
    const pick=(x,y)=>js('((b)=>{map.onclick({clientX:b.left+b.width*'+(x+.5)+'/1000,clientY:b.top+b.height*'+(y+.5)+'/1000});return select.value})(map.getBoundingClientRect())')
    for(const s of p.sites)assert.equal(await pick(s.x,s.y),s.id)
    assert.equal(await pick(8,10),'wob.frontier:ash-camp')
    if(seed===21)assert.equal(await pick(195,759),'wob.frontier:quarry')
    assert.equal(await pick(14,15),'wob.frontier:vale-gate')
    assert.equal(await pick(14,16),'')
    async function point(u,v){
      const [px,py]=await js('((b)=>[b.left+b.width*'+u+',b.top+b.height*'+v+'])(map.getBoundingClientRect())')
      if(mobile){
        await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:px,y:py}]})
        await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      }else for(const type of ['mousePressed','mouseReleased']){
        await send('Input.dispatchMouseEvent',{type,x:px,y:py,button:'left',clickCount:1})
      }
    }
    await point(.0078,.0105)
    for(let i=0;i<50&&!await js("select.value==='wob.frontier:ash-camp'");i++)await sleep(20)
    assert.equal(await js('select.value'),'wob.frontier:ash-camp')
    await point(.7,.6)
    for(let i=0;i<50&&!await js('Math.abs(x-700)<6&&Math.abs(y-600)<6');i++)await sleep(20)
    assert.ok(await js('Math.abs(x-700)<6&&Math.abs(y-600)<6'))
    await js('map.focus()')
    for(const key of ['ArrowRight','ArrowDown'])for(let i=0;i<14;i++)
      await send('Input.dispatchKeyEvent',{type:'keyDown',key,modifiers:8})
    assert.deepEqual(await js("[x,y,el('detail').querySelector('mark').textContent]"),[999,999,'#'])
    assert.ok(await js("el('readout').textContent.includes('Blocked')"))
    console.log('PASS · offline basin',JSON.stringify({width,height,seed,activeMs:Math.round(sizes[0]),planBuffers:sizes[1],indexBuffers:sizes[2]}))
  }
}
