// Edition markers delimit whole source lines. Only the classic arm closes
// the block comment early, so it must end with a line comment.
export function edition(source,standard){
  let state='',out=[]
  for(const line of source.split('\n')){
    const tag=line.trim()
    if(tag==='/* #standard'&&!state)state='standard'
    else if(tag==='#classic */'&&state==='standard')state='classic'
    else if(tag==='#end */'&&state==='standard'||tag==='// #end'&&state==='classic')state=''
    else if(/^(?:(?:\/\*|\/\/)\s*)?#(?:standard|classic|end)\b/.test(tag))throw Error('Unexpected edition marker '+line)
    else if(!state||state===(standard?'standard':'classic'))out.push(line)
  }
  if(state)throw Error('Unterminated edition block')
  return out.join('\n')
}
