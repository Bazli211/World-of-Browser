import {createWorld,install,switchHero,command,maxHP} from '../../src/engine.ts'
import {stageRegion} from '../../src/generated.ts'
import {landscape} from '../../src/landscape.ts'
import {stagePack} from '../../src/storage.ts'
import {bundled,ensure} from '../../src/regions.ts'
import moon from '../../content/packs/moonrise.json' with {type:'json'}
import way from '../../content/packs/wayfarer.json' with {type:'json'}

// A demonstration save. All advancement after creation uses the ordinary rules.
export function frontier(seed=21,size=1000){
  const p=landscape(seed,size,size),pack=structuredClone(bundled)
  pack.id='wob.frontier'
  pack.region={id:p.id,name:'Basin',biome:'forest',capacity:16,width:40,height:20,
    camps:[{x:5,y:10},{x:29,y:10}],species:[],pool:['wob.base:mossling','wob.base:nightwing','wob.base:briar-wolf'],
    layout:Array.from({length:20},(_,i)=>i===0||i===19?'#'.repeat(40):'#'+'.'.repeat(38)+'#')}
  pack.link.exit={x:10,y:10}
  let w=createWorld(seed,'Rowan',1,0)
  install(w,pack)
  install(w,bundled)
  w=stagePack(stagePack(w,moon),way)
  ensure(switchHero(w,{name:'Mira',race:0,affinity:1},'auto'))
  ensure(switchHero(w,{name:'Arden',race:0,affinity:2},'auto'))
  ensure(switchHero(w,{id:1},'auto'))
  for(const i of [0,3,4,2]){
    const h=w.heroes[i]
    Object.assign(h,{level:12,points:11,mastery:12})
    h.hp=maxHP(h)
    ensure(command(w,h,'fury'))
    for(const node of ['lance','wave','edge','storm'])ensure(command(w,h,'learn:wob.base:'+node))
    for(const [slot,node] of ['lance','wave','storm','edge'].entries())ensure(command(w,h,'slot:'+slot+':wob.base:'+node))
  }
  ensure(command(w,w.heroes[2],'trial'))
  const stage=stageRegion(w,w.regions[1],p,true)
  while(!stage.slice()){}
  stage.commit()
  return w
}
