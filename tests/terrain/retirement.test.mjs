import {legacy as asOld,historical} from '../forge/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {old} from './reference.mjs'
import * as current from '../../src/engine.ts'
import {bundled,tile} from '../../src/regions.ts'
import pack from '../../content/packs/reedwater.json' with {type:'json'}

function retire(e,seed,two){
  const w=e.createWorld(seed,'Arden',0,0)
  e.install(w,pack)
  if(two){
    const through=structuredClone(bundled)
    through.requires[pack.id]=pack.version
    through.link.from=pack.region.id
    through.link.exit={x:76,y:24}
    e.install(w,through)
  }
  assert.ok(e.switchHero(w,{name:'Kara',race:0,affinity:1},'auto'))
  return w
}
test('B5 single-gate and through-route retirement control, seeds 1 to 24',()=>{
  for(const two of [false,true]){
    let hunted=0,crossed=0,east=0
    const far=[]
    for(let seed=1;seed<=24;seed++){
      const w=retire(old,seed,two),v=retire(current,seed,two)
      const a=w.heroes[0],b=v.heroes[0]
      let max=0,bridge=false,kill=false
      for(let i=1;i<=12000;i++){
        const kills=a.kills
        old.tick(w)
        current.tick(v)
        if(a.regionId!==b.regionId||a.x!==b.x||a.y!==b.y||a.kills!==b.kills||i%600===0)
          assert.deepEqual(asOld(v),w,'seed '+seed+' tick '+i+' through '+two)
        if(b.regionId!==pack.region.id)continue
        max=Math.max(max,b.x)
        bridge||=tile(v.regions[1],b)==='='
        kill||=b.kills>kills
      }
      assert.equal(current.player(v).kills,0)
      far.push(max)
      hunted+=+kill
      crossed+=+bridge
      east+=+(max>65)
    }
    console.log('B5 retirement',JSON.stringify({two,hunted,crossed,east,minX:Math.min(...far),maxX:Math.max(...far)}))
    assert.deepEqual([Math.min(...far),Math.max(...far)],two?[76,78]:[10,10])
    assert.deepEqual([hunted,crossed,east],[24,two?24:0,two?24:0])
  }
})
