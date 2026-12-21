export function factionPack(i,count=4){
  const id='test.polity'+i
  return {id,name:'Courts '+i,api:2,version:1,author:'Test',license:'MIT',requires:{'wob.base':1},
    skills:[],elements:[],bosses:[],companions:[],
    factions:Array.from({length:count},(_,j)=>({id:id+':house'+j,name:'House '+i+' '+j,title:'Keeper '+i+' '+j}))}
}
