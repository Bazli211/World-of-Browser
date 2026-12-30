// Produce a self-contained launcher. Only the build machine needs Node.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Script} from 'node:vm'
import {bundle} from '../tools/persistence/build.mjs'
import {entry} from '../host/large/entry.mjs'
import {manifest,runeManifest,runeProtocol} from '../host/large/room.mjs'
import '../tools/standard.mjs'

const read=f=>readFileSync(f,'utf8').replaceAll('\r\n','\n')
const literal=x=>JSON.stringify(x).replaceAll('<','\\u003c')
function section(s,a,b,code){
 const i=s.indexOf(a),j=s.indexOf(b,i+1)
 if(i<0||j<i||i!==s.lastIndexOf(a))throw Error('Launcher adapter needs review at '+a)
 return s.slice(0,i)+code+'\n'+s.slice(j)
}
export function engine(){
 // Keep all @host hooks, including the authoritative prepare/finish transaction.
 const build=bundle('src/app.ts',true).js
 const cut=build.indexOf('modules["app"]=')
 if(cut<0)throw Error('Missing app boundary')
 let out=build.slice(0,cut)
 for(const key of ['schema','pages','wire','view','walk','actions','stream','room']){
   let src=read('host/large/'+key+'.mjs')
   if(key==='room'){
     src=section(src,'const hash=createHash','export function bindings',
       'export const manifest='+literal(manifest)+'\nexport const runeManifest='+literal(runeManifest)+'\nexport const nonce=()=>crypto.randomUUID()')
     src=src.replace(/^import .* from 'node:.*$/gm,'')
   }
   if(key==='stream')src=src.replace('Buffer.from(raw)','new TextEncoder().encode(raw)')
      .replace("bytes.toString('base64')","btoa(Array.from(bytes,c=>String.fromCharCode(c)).join(''))")
      .replace('Buffer.byteLength(JSON.stringify(packet))','new TextEncoder().encode(JSON.stringify(packet)).byteLength')
   src=src.replace(/^import ({[^}]*}) from '(.+)'$/gm,(_,names,file)=>{
     const dep=file.replace(/^(\.\.\/\.\.\/src\/|\.\/)/,'').replace(/\.(ts|mjs)$/,'')
     if(!out.includes('modules["'+dep+'"]='))throw Error('Missing '+dep)
     return 'const '+names+'=modules["'+dep+'"]'
   })
   const names=[...src.matchAll(/^export (?:function|const|class) (\w+)/gm)].map(m=>m[1])
   out+='modules["'+key+'"]=(()=>{\n'+src.replace(/^export /gm,'')+'\nreturn {'+names+'}\n})();\n'
 }
 return out
}
export function screen(){
 let s=section(entry(runeProtocol),'const fresh=location.hash','let binding,state','let controller=""')
 s=section(s,'async function send(data)','async function poll()',read('launcher/client.js'))
 s=s.replace("if(invite)poll()\nelse disable('Open a private invitation from the host.')",'')
 s=s.replace('Reopen your own link to rejoin. After a restart, use the new invitation. Keep both links private.','Return here after a short drop. For a new connection exchange a fresh invite and reply.')
   .replace('After a restart use the new Friend or Host link.','After a restart use a fresh invitation.')
   .replace('remember(\'controller\',controller)','')
 if(/\/sync|sessionStorage|fetch\(|location.hash|if\(invite\)|remember\(/.test(s))throw Error('Unexpected HTTP transport')
 new Script(s.slice(s.indexOf('<script>')+8,s.lastIndexOf('</script>')))
 return s
}
export function build(){
 const core=engine(),client=screen(),link=read('launcher/link.mjs').replace(/^export /gm,'')
 const app=read('launcher/app.js')
 const tag=createHash('sha256').update(core+client+link+app).digest('hex').slice(0,16)
 // Reuse the exact common modules. Reassemble the original solo HTML only
 // from literal build data and immutable source slices on this page.
 const source=read('Standard.html')
 const solo=[]
 let at=0
 for(const chunk of bundle('src/app.ts').js.split(/(?=^modules\[)/gm)){
   const i=core.indexOf(chunk)
   if(i<0||chunk.length<300)continue
   const next=source.indexOf(chunk,at)
   if(next<0)throw Error('Solo build mismatch')
   solo.push(source.slice(at,next),[i,i+chunk.length])
   at=next+chunk.length
 }
 solo.push(source.slice(at))
 if(solo.map(s=>typeof s==='string'?s:core.slice(...s)).join('')!==source)throw Error('Bad solo slices')
 const js=core+'\nconst clientHTML='+literal(client)+',soloFile='+literal(solo)+',buildID='+literal(tag)+'\n'+link+'\n'+app
 new Script(js)
 if(/<\/script/i.test(js))throw Error('Unexpected closing tag')
 const html=read('launcher/lobby.html')
   .replace('<!doctype html>',()=>'<!doctype html>\n<!--\n'+read('LICENSE')+'-->').replace('/*style*/',()=>read('launcher/style.css'))
   .replace('/*scene*/',()=>read('launcher/scene.js')).replace('/*runtime*/',()=>js)
 const bytes=Buffer.byteLength(html)
 if(bytes>512000)throw Error('Launcher too large '+bytes)
 writeFileSync('Friends.html',html)
 console.log('Friends',tag,bytes,'bytes')
}
build()
