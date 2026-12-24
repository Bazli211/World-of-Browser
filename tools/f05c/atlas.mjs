import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {bundle,read} from '../bundle.mjs'

export function atlas(){
  const js=bundle(['regions','ground','landscape'])
  return read('tools/f05c/atlas.html').replace('/*MODULES*/',()=>js.replaceAll('</script','<\\/script'))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(!process.argv[2])throw Error('Supply the path for the standalone atlas.')
  writeFileSync(process.argv[2],atlas(),{flag:'wx'})
}
