import {stripTypeScriptTypes} from 'node:module'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {protocol as legacy,standardProtocol,runeProtocol,runeManifest,manifest} from './room.mjs'
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n')
export function entry(version=legacy){
  if(![legacy,standardProtocol,runeProtocol].includes(version))throw Error('Unsupported room protocol')
  const protocol=version
  const skills=[...JSON.parse(read('../../content/skills.json')).nodes,...JSON.parse(read('../../content/packs/wayfarer.json')).tree.nodes]
  const kinds=Object.fromEntries(skills.map(n=>[n.id,n.kind]))
  const code=['"use strict"', 'const protocol='+JSON.stringify(protocol)+',manifest='+JSON.stringify(protocol===runeProtocol?runeManifest:manifest),
    'const slotKinds='+JSON.stringify(kinds),
    stripTypeScriptTypes(read('../../src/camera.ts')),read('pages.mjs'),read('wire.mjs'),read('client.js')]
    .join('\n').replace(/^import .*$/gm,'').replace(/^export /gm,'')
  new Script(code)
  return read('screen.html').replaceAll('Frontier',protocol===legacy?'Frontier':'Standard').replace('/*client*/',()=>code)
}
