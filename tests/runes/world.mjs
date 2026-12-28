import {prepareFrontier} from '../../src/frontier.ts'
export function start(race=0,shared=false,seed=21,size=128,strict=true,guestRace=0){
  const draft=prepareFrontier(seed,size,'Rowan',race,0,shared,'encounters',strict,guestRace)
  while(!draft.stage.slice()){}
  return draft.finish()
}
