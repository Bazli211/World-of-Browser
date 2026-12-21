// Validate one pack or an ordered dependency chain against a reproducible world.
import {readFileSync,statSync} from 'node:fs'
import {createWorld} from '../src/engine.ts'
import {stagePack} from '../src/storage.ts'
import {spec} from '../src/regions.ts'
const paths=process.argv.slice(2)
const seed=Number(process.env.WOB_SEED||2026)
let w=createWorld(seed,'Tester',0,0)
for(const path of paths.length?paths:['content/packs/ember.json']){
  if(statSync(path).size>32000)throw Error('Pack exceeds the browser import limit')
  w=stagePack(w,JSON.parse(readFileSync(path,'utf8')))
}
for(const r of w.regions)console.log(r.id,spec(r).name,r.width+'×'+r.height,r.beasts.length+' creatures',r.pack?'v'+r.pack.version:'base')
for(const p of w.addons)console.log(p.id,'v'+p.version,p.skills.length+' techniques',(p.tree?.nodes.length??0)+' skill nodes',p.elements.length+' elements',p.factions.length+' factions',p.bosses.length+' bosses',p.companions.length+' companions')
