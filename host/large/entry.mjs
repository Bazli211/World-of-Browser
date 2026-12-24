import {stripTypeScriptTypes} from 'node:module'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {protocol,manifest} from './room.mjs'
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n')
export function entry(){
  const code=['"use strict"', 'const protocol='+JSON.stringify(protocol)+',manifest='+JSON.stringify(manifest),
    stripTypeScriptTypes(read('../../src/camera.ts')),read('pages.mjs'),read('wire.mjs'),read('client.js')]
    .join('\n').replace(/^import .*$/gm,'').replace(/^export /gm,'')
  new Script(code)
  return read('screen.html').replace('/*client*/',()=>code)
}
