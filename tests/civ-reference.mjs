import {classicSource} from './classic-source.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
export const base=resolve(process.env.WOB_BASELINE||'.reference')
export const reference=await import(pathToFileURL(resolve(base,'src/engine.ts')))
export const oldStorage=await import(pathToFileURL(resolve(base,'src/storage.ts')))
export const prior=resolve(process.env.WOB_PREVIOUS||'.previous')
export const previous=await import(pathToFileURL(resolve(prior,'src/engine.ts')))
export const previousStorage=await import(pathToFileURL(resolve(prior,'src/storage.ts')))
export const pin=resolve(process.env.WOB_PIN||'.pinned')
export const release=await import(pathToFileURL(resolve(pin,'src/engine.ts')))
export const releaseStorage=await import(pathToFileURL(resolve(pin,'src/storage.ts')))
for(const file of ['content/base.json','content/skills.json','src/skills.ts','src/arena.ts','src/fields.ts','content/packs/wayfarer.json']){
  const legacy=classicSource(file)
  const current=file==='src/arena.ts'?Buffer.from(legacy.toString().replace('h.reinforcement','h.blade')):legacy
  assert.ok(current.equals(readFileSync(resolve(pin,file))),file+' changed relative to v0.5.1')
  assert.ok(current.equals(readFileSync(resolve(prior,file))),file+' changed relative to v0.5.0')
  assert.ok(current.equals(readFileSync(resolve(base,file))),file+' changed relative to v0.4.1')
}
