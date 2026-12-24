// Count a bank-to-bank crossing only after walking from dry ground through
// the two ends of one span and back onto dry ground. A bend in the channel
// can put the bank immediately north or south of an end tile.
export function crossings(plan,kind='bridge'){
  const spans=plan.sites.filter(s=>s.kind===kind)
  const events=[]
  let previous,entry=0,contact=0
  const dry=(x,y)=>'.,:'.includes(plan.read(x,y))
  function observe({x,y},tick){
    if(previous?.x===x&&previous.y===y)return
    const span=spans.find(s=>s.y===y&&Math.abs(x-s.x)<=1)
    const adjacent=previous&&Math.abs(previous.x-x)+Math.abs(previous.y-y)===1
    if(!adjacent)entry=0
    if(span){
      contact||=tick
      if(adjacent&&previous.span!==span)
        entry=!previous.span&&dry(previous.x,previous.y)?x-span.x:0
    }else{
      if(entry&&previous.span&&previous.x-previous.span.x===-entry&&dry(x,y))
        events.push({id:previous.span.id,tick,east:entry<0})
      entry=0
    }
    previous={x,y,span}
  }
  return {observe,events,get contact(){return contact}}
}

// Count exploration only at a self-selected site beyond the eastern bank.
// Use the site's own row because the channel meanders. This observation
// calls the immutable generator, never the actor's terrain reader.
export function eastSite(plan,point){
  for(let x=1;x<point.x;x++)if('~='.includes(plan.read(x,point.y)))return point.x>x+3
  return false
}
