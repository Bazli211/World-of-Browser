import {prepareFrontier} from '../../src/frontier.ts'
import {ensure} from '../../src/regions.ts'
import {main} from './server.mjs'
import {pathToFileURL} from 'node:url'

export function sharedGame(seed=21,size=256,policy='encounters',strict=false,hostRace=1,guestRace=0){
  ensure([128,256,1000].includes(size),'WOB_SIZE must be 128, 256 or 1000')
  const draft=prepareFrontier(seed,size,'Rowan',hostRace,0,true,policy,strict,guestRace)
  while(!draft.stage.slice()){}
  return draft.finish()
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {WOB_SEED='21',WOB_SIZE='256'}=process.env
  const {WOB_PROGRESSION='ordinary',WOB_ORIGINS}=process.env
  const strict=WOB_PROGRESSION==='runescript'
  ensure((strict||WOB_PROGRESSION==='ordinary')&&(!WOB_ORIGINS||strict&&/^[01],[01]$/.test(WOB_ORIGINS)),'Invalid era or seat origins')
  const pair=WOB_ORIGINS?.split(',').map(Number)
  main(()=>sharedGame(Number(WOB_SEED),Number(WOB_SIZE),'encounters',strict,...(pair??[])),strict?'.wob-runes':'.wob-standard',true,strict,pair).catch(e=>{
    console.error(e.message);process.exitCode=1
  })
}
