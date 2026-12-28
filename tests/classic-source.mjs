// Pin BOTH complete inputs and Classic output. A line tagged by mistake must
// still fail even when the Classic projection happens to match a historical pin.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const pins={
 'src/skills.ts':['95661d01180944a4b3006f0316cfc12eb7f8eaffca4f712b9853772269a28adc','d50d71ab65f4812f7cadd69c47e946fbac445711395bec5dc9e8e9fa8c9e73ad'],
 'src/arena.ts':['f011a71237dbfe318de727d279837a37f1efbfd680fcede1306663ccc671e24a','4c671ce0033c1a293cf704b67fc2f8a8c6e6d6a5735eaa753c6e0b29cfa0c406']
}
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
export function classicSource(file){
 const raw=readFileSync(file)
 if(!pins[file])return raw
 const [source,r1]=pins[file]
 assert.equal(sha(raw),source,file+' complete F06 source')
 const ordinary=Buffer.from(raw.toString().split('\n').filter(s=>!s.endsWith('// @basin')).join('\n'))
 assert.equal(sha(ordinary),r1,file+' Classic source relative to 0b62eaa')
 return ordinary
}
