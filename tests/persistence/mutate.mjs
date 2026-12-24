// Deliberately checksum arbitrary bodies to test semantic validation.
import {digest,lengthOf} from '../../src/persistence/codec.ts'
export async function rewrite(raw,alter){
  const {manifest:m,bodies}=JSON.parse(raw)
  const records=bodies.map(b=>JSON.parse(b))
  alter(...records,m)
  for(const [i,obj] of records.entries()){
    const b=bodies[i]=JSON.stringify(obj)
    Object.assign(m.files[i],{hash:await digest(b),bytes:lengthOf(b)})
  }
  return JSON.stringify({manifest:m,checksum:await digest(JSON.stringify(m)),bodies})
}
