// A new process receives only portable bytes. No world, cache or plan references.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {decode} from '../../src/persistence/codec.ts'
import {tick} from '../../src/engine.ts'
const w=await decode(readFileSync(0,'utf8')),hash=createHash('sha256')
for(let i=0;i<800;i++)hash.update(JSON.stringify([tick(w),w]))
process.stdout.write(hash.digest('hex'))
