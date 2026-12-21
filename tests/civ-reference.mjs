import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
export const base=resolve(process.env.WOB_BASELINE||'.reference')
export const reference=await import(pathToFileURL(resolve(base,'src/engine.ts')))
export const oldStorage=await import(pathToFileURL(resolve(base,'src/storage.ts')))
for(const file of ['content/base.json','src/skills.ts','src/arena.ts','src/fields.ts','content/packs/wayfarer.json']){
  assert.ok(readFileSync(file).equals(readFileSync(resolve(base,file))),file+' changed relative to v0.4.1')
}
