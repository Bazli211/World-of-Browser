import {stripTypeScriptTypes} from 'node:module'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {protocol as legacy,standardProtocol,runeProtocol,runeManifest,manifest} from './room.mjs'
import {needed} from '../../src/engine.ts'
import {book,origins} from '../../src/runes.ts'
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n')
export function entry(version=legacy){
  if(![legacy,standardProtocol,runeProtocol].includes(version))throw Error('Unsupported room protocol')
  const protocol=version
  const skills=[...JSON.parse(read('../../content/skills.json')).nodes,...JSON.parse(read('../../content/packs/wayfarer.json')).tree.nodes]
  const strict=version===runeProtocol
  if(strict)skills.push(...book)
  const kinds=Object.fromEntries(skills.map(n=>[n.id,n.kind]))
  const code=['"use strict"', 'const protocol='+JSON.stringify(protocol)+',manifest='+JSON.stringify(protocol===runeProtocol?runeManifest:manifest),
    'const needed='+needed.toString(),
    'const slotKinds='+JSON.stringify(kinds),
    stripTypeScriptTypes(read('../../src/camera.ts')),read('pages.mjs'),read('wire.mjs'),read('client.js'),
    ...(strict?['const runeList='+JSON.stringify(book)+',runeOrigins='+JSON.stringify(origins),
      stripTypeScriptTypes(read('../../src/runepanel.ts')),read('script.js').replace('/*aim*/',()=>stripTypeScriptTypes(read('../../src/aim.ts')))]:[])]
    .join('\n').replace(/^import .*$/gm,'').replace(/^export /gm,'')
  new Script(code)
  let screen=read('screen.html')
  if(strict)screen=screen.replace('</style>',read('../../src/runes.css')+'dialog{background:#122525;border:1px solid #497378;color:inherit;border-radius:12px;width:min(410px,94vw)}dialog::backdrop{background:#041116b8}#ink{text-align:center}#glyph{display:block;width:100%}</style>')
    .replace('<div id="actions">','<div id="lesson" hidden><span id="nudge"></span><button id="hideTip" aria-label="Dismiss suggestion">×</button></div><div id="channel"></div><button id="glyph">Rune tree · K</button><div id="actions">')
    .replace('<footer>','<dialog id="ink" aria-label="Runescript"></dialog><footer>')
    .replace('B casts Burst.','<span id="signature">B aims your signature.</span> R reverses a bend during wind-up.')
  return screen.replaceAll('Frontier',protocol===legacy?'Frontier':'Standard').replace('/*client*/',()=>code)
}
