// Build a separate, dependency-free review page. Only follow trusted static
// imports in our source tree. Portable data never enters this build pipeline.
import {stripTypeScriptTypes} from 'node:module'
import {readFileSync, writeFileSync} from 'node:fs'
import {dirname, relative, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {Script} from 'node:vm'

import {edition} from '../edition.mjs'
export function bundle(entry='src/persistence/harness.ts',host=false){
  const standard=entry==='src/app.ts'
  const done=new Set(),pending=new Set(),scripts=[],sizes={shared:0,geography:0,persistence:0,demo:0}
  const read=file=>readFileSync(file,'utf8').replaceAll('\r\n','\n')
  function append(file){
    const name=relative('src',file).replaceAll('\\','/').slice(0,-3)
    if(done.has(name))return name
    if(pending.has(name)||!/^\w+(?:\/\w+)*$/.test(name))throw Error('Unsupported dependency '+name)
    pending.add(name)
    const selected=edition(read(file),standard)
    const source=host?selected:selected.replace(/^.*\/\/ @host\n/gm,'')
    let js=stripTypeScriptTypes(source)
      .replace(/ {2,}/g,(gap,i)=>source.slice(i,i+gap.length)===gap?gap:' ')
      .replace(/^import (\w+) from ['"](.+?\.json)['"] with .*$/gm,(_,id,path)=>
        'const '+id+'='+JSON.stringify(JSON.parse(read(resolve(dirname(file),path)))))
      .replace(/^import\s*({[^}]*})\s*from\s*['"](\.[^'"]+\.ts)['"].*$/gm,(_,names,path)=>
        'const '+names.replace(/\s+as\s+/g,':')+'=modules["'+append(resolve(dirname(file),path))+'"]')
    const exports=[...js.matchAll(/^export (?:async )?(?:function|const|class|let) (\w+)/gm)].map(m=>m[1])
    js=js.replace(/^export /gm,'').replace(/[ \t]+$/gm,'')
    if(!/[\x60]|\\\r?\n/.test(js))js=js.replace(/^[ \t]+/gm,'').replace(/^\/\/[^\n]*/gm,'').replace(/\n{2,}/g,'\n')
    const script='modules["'+name+'"]=(()=>{\n'+js+'\nreturn {'+exports+'}\n})();\n'
    const group=name==='persistence/harness'?'demo':name.startsWith('persistence/')?'persistence':
      ['generated','expeditions','discovery','landscape','routes','ground'].includes(name)?'geography':'shared'
    sizes[group]+=Buffer.byteLength(script)
    scripts.push(script)
    done.add(name)
    pending.delete(name)
    return name
  }
  append(resolve(entry))
  return {sizes,js:'"use strict";\nconst modules=Object.create(null);\n'+scripts.join('')}
}

export async function build(file){
  const {sizes,js}=bundle()
  if(/<\/script/i.test(js))throw Error('Unexpected script terminator')
  // Exercise the actual stripped modules, including JSON pack imports and
  // asynchronous exports. This does not exercise IndexedDB or the browser UI.
  const context={crypto,TextEncoder,TextDecoder,structuredClone,setTimeout,clearTimeout,performance,AbortController,DOMException}
  const m=new Script(js+'\nmodules').runInNewContext(context)
  const sample=m['persistence/harness'].demo()
  const codec=m['persistence/codec']
  const copy=await codec.decode(await codec.encode(sample))
  while(copy.tick<216)m.engine.tick(copy)
  if(copy.heroes[0].regionId!=='wob.frontier:basin')throw Error('Bundled replay failed')
  const html=page.replace('// INSERT BUNDLE',()=>js)
  writeFileSync(file,html)
  const bytes=Buffer.byteLength(html)
  return {bytes,...sizes,shell:bytes-Object.values(sizes).reduce((a,b)=>a+b,0)}
}

const page=`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>World of Browser • Expedition archive</title>
<style>
:root{color-scheme:dark;font:16px/1.55 system-ui,sans-serif;color:#eef5e8;background:#09191c;--mint:#92efd0;--gold:#f8c279;--muted:#aac2c1}
*{box-sizing:border-box}body{max-width:57rem;margin:0 auto;padding:clamp(1rem,5vw,3rem)}
header,.row{display:flex;align-items:center;justify-content:space-between;gap:.65rem;flex-wrap:wrap}
header,dt,small{font:bold .75rem/1.5 ui-monospace,monospace;letter-spacing:.09em;text-transform:uppercase;color:var(--mint)}
h1{font:normal clamp(2.6rem,7vw,4.2rem)/1.05 Georgia,serif;letter-spacing:-.03em;margin:.65em 0 .33em}h2{font-size:1.1rem;margin:0 0 .4rem}
p{margin:.35rem 0 1rem;color:var(--muted)}section,dialog{background:#10272b;border:1px solid #2e4b4b;border-radius:.75rem;padding:clamp(1rem,3vw,1.6rem);margin:1rem 0}
dialog{margin:auto;width:min(92%,32rem);color:inherit}dialog::backdrop{background:#000a}
dl{display:flex;gap:1rem;flex-wrap:wrap;margin:0}dl div{flex:auto}
dd{margin:.2rem 0 1rem;font:600 1.45rem/1.25 ui-monospace,monospace}dt{color:var(--muted)}
button,select{background:#1a373b;border:1px solid #507071;border-radius:.38rem;font:600 .93rem system-ui;color:inherit;padding:.7rem .85rem;cursor:pointer;max-width:100%;min-height:44px}
button:hover{border-color:var(--mint)}button:disabled,select:disabled{opacity:.42;cursor:default}.action{background:var(--mint);color:#0b2b2a;border-color:var(--mint)}
.buttons{display:flex;flex-wrap:wrap;gap:.5rem}select{min-width:0;flex:1 1 15rem;font-family:monospace}
#mode,#saved,#condition{color:var(--gold)}#message:empty{display:none}#message{color:#ffd2ae}
#journey{color:var(--mint);margin-top:1rem;font-size:1.15rem}#instance,#preview,#message{overflow-wrap:anywhere}
#progress{accent-color:var(--mint);max-width:100%}#instance{font: .86rem/1.5 ui-monospace,monospace;margin:.75rem 0}
footer{font-size:.9rem;color:var(--muted)}hr{border:none;border-top:1px solid #2e4b4b;margin:1.25rem 0}
#terrain{font:600 clamp(.78rem,2.8vw,1.04rem)/1.3 ui-monospace,monospace;letter-spacing:.08em;background:#09191c;color:var(--mint);text-align:center;padding:.7rem .15rem;border-radius:.4rem;margin:0;overflow:hidden}
#terrain:empty,.map:has(#terrain:empty){display:none}
.map{display:flex;align-items:center;gap:1rem;flex-wrap:wrap;margin:1rem 0}
.map>*{flex:auto}#goal{color:var(--gold)}.key{font-size:.9rem;color:var(--muted)}
</style>
<header><span>World of Browser / F05-E</span><span id="mode">Checking storage</span></header>
<h1>Expedition archive</h1>
<p>Offline persistence test · Classic rules · Separate from your playable saves</p>
<main>
<section aria-label="Journey">
<dl><div><dt>World tick</dt><dd id="clock">—</dd></div><div><dt>Last verified tick</dt><dd id="saved">—</dd></div><div><dt>Serial</dt><dd id="serial">—</dd></div></dl>
<hr>
<div class="row"><h2 id="title">Arden’s journey</h2><small id="condition"></small></div>
<p id="journey">Load the demo to meet Arden in Ember Reach, sixteen ticks from Basin.</p>
<div class="map"><pre id="terrain" aria-label="Local terrain around the first hero"></pre>
<div><strong id="goal"></strong><div class="key">@ Traveller &nbsp; &gt; Gate &nbsp; : Road</div></div></div>
<div class="buttons"><button id="play" class="action">Run at 10 Hz</button><button id="step">Step a tick</button><button id="save">Save now</button><button id="export">Export file</button></div>
</section>
<section aria-label="Checkpoints">
<div class="row"><h2>Local checkpoints</h2><small id="source"></small></div>
<p id="instance"></p>
<div class="buttons"><select aria-label="Local copies" id="copies"></select><button id="read">Inspect</button><button id="take">Take control</button></div>
<hr>
<div class="buttons"><button id="demo">Load Arden demo</button><button id="import">Import file</button><button id="fork">Fork a copy</button></div>
<input hidden id="data" type="file" accept=".json,application/json">
<p id="message" role="alert"></p>
<div id="loading" hidden><progress id="progress"></progress> <button id="abort">Cancel load</button></div>
</section>
<footer id="notes">Inspecting a copy keeps it paused. Taking control reloads the last checkpoint and revokes the previous writer. Fork to keep an independent copy. Saves run on journey changes, while pausing, and every five simulated seconds. Export a backup before closing.</footer>
</main>
<dialog id="review" aria-labelledby="question"><h2 id="question">Open a new copy?</h2><p id="preview"></p>
<div class="buttons"><button id="confirm" class="action">Open copy</button><button id="cancel">Cancel</button></div></dialog>
<script>
// INSERT BUNDLE
</script>
</html>\n`

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(await build(process.argv[2]||'WOB-F05-E-Harness.html')))
