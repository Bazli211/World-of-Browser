// The same source produces two independent, closed module graphs.
// Resolve whole lines before type stripping so Classic stays byte-stable.
export function edition(source,standard){
  let state='',out=[]
  for(const line of source.split('\n')){
    const flag=({'/* #standard':'standard','#classic */':'classic','#end */':'end','// #end':'end'})[line.trim()]
    if(typeof flag==='string'){
      if(flag==='end'?!state:state&&!(state==='standard'&&flag==='classic'))throw Error('Unexpected '+line)
      state=flag==='end'?'':flag
    }else if(!state||state===(standard?'standard':'classic'))out.push(line)
  }
  if(state)throw Error('Unterminated edition block')
  return out.join('\n')
}
