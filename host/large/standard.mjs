import {prepareFrontier} from '../../src/frontier.ts'
import {ensure} from '../../src/regions.ts'
import {main} from './server.mjs'
import {pathToFileURL} from 'node:url'

export function sharedGame(seed=21,size=256,policy='encounters'){
  ensure([128,256,1000].includes(size),'WOB_SIZE must be 128, 256 or 1000')
  const draft=prepareFrontier(seed,size,'Rowan',1,0,true,policy)
  while(!draft.stage.slice()){}
  return draft.finish()
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {WOB_SEED='21',WOB_SIZE='256'}=process.env
  main(()=>sharedGame(Number(WOB_SEED),Number(WOB_SIZE)),'.wob-standard',true).catch(e=>{
    console.error(e.message);process.exitCode=1
  })
}
