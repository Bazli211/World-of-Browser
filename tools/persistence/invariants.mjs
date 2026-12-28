// Keep protected RC2 storage byte-exact. Extract current simulation checks
// without migration, authored flood, routing policy or slot I/O.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const source=readFileSync('src/storage.ts','utf8').replaceAll('\r\n','\n')
function block(a,b){
  const i=source.indexOf(a),j=source.indexOf(b,i+1)
  assert.ok(i>=0&&j>i,a)
  return source.slice(i,j)
}
export function checks(){
  const imports=block('import {','// RC1').replaceAll("from './","from '../")
  const region=block('  checkFields(w,r)','export function decode')
  const identity=block('  ensure(w.pack===BASE',"  if(!Object.hasOwn(w,'addons'))").replace('MAX+(old?2:4)','MAX+4')
  const actors=block("  ensure(Array.isArray(w.content)","  if(!Object.hasOwn(w,'duels'))")
    .split('\n').filter(l=>!l.includes('Object.hasOwn(')&&!l.includes('routes(w,')&&!l.includes('Old saves')).join('\n')
    .replace('(old||w.civ.members[i].origin===-1)','(w.civ.members[i].origin===-1)')
  return `// Extracted by tools/persistence/invariants.mjs. Shared checks only.
${imports}${block('const uint=','// Copy the original')}function checkRegion(w:World,r:Region,i:number){
  const d=spec(r)
  ensure(r.id===d.id&&uint(r.seed,4294967295)&&uint(r.rng,4294967295)&&uint(r.clock,w.tick))
${region}export function validateWorld(w:World,geography:(r:Region,i:number)=>void){
${identity}  ensure(w.skillVersion===skillVersion)
  definitions(w)
  w.regions.forEach((r,i)=>{geography(r,i);checkRegion(w,r,i)})
  const content=pinned(w),factions=factionsIn(w),elements=elementsIn(w)
${actors}${block('  validateDuels(w)','  if(old)initialize')}  validateCiv(w)
}
`
}
if(process.argv[2]==='--write')writeFileSync('src/persistence/invariants.ts',checks())
