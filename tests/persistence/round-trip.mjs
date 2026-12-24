import {encode,decode} from '../../src/persistence/codec.ts'
export async function roundTrip(w){
  return decode(await encode(w))
}
