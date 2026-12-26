import {writeFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {read} from './bundle.mjs'
import {bundle} from './persistence/build.mjs'

const {js}=bundle('src/app.ts')
new Script(js)
if(/<\/script/i.test(js))throw Error('Unexpected script terminator')
const html=read('src/shell.html')
  .replace('World of Browser · The Vale','World of Browser · Basin')
  .replace('aria-label="Field guide"></button>','aria-label="Field guide"><canvas width="16" height="16" aria-hidden="true" data-icon="book"></canvas></button>')
  .replace('<head>',`<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'">`)
  .replace('/*STYLE*/',()=>read('src/game.css')+'\n'+read('src/standard.css'))
  .replace('/*GAME*/',()=>js)
const bytes=Buffer.byteLength(html)
if(bytes>512000)console.warn('Above the 500 KiB Standard target. Review before release.')
writeFileSync(process.argv[2]||'Standard.html',html)
console.log('Standard · '+bytes+' bytes')
