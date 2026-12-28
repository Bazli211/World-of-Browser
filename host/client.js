// Movement is replaceable. Button presses are retained until the host has processed them.
window.wobSession=(()=>{
  let key=location.hash.slice(1),queue=[],serial
  try{
    const previous=sessionStorage.getItem('seat')
    if(!key)key=previous
    if(previous===key)queue=JSON.parse(sessionStorage.getItem('commands')||'[]')
    else sessionStorage.removeItem('commands')
    sessionStorage.setItem('seat',key)
  }catch{}
  history.replaceState(null,'','/')
  function checkpoint(){
    try{sessionStorage.setItem('commands',JSON.stringify(queue))}catch{}
  }
  let action={},report=()=>{}
  function enqueue(type){
    if(type.startsWith('forge:')&&queue.some(q=>q.type===type))return
    if(queue.length>=32){report('Input queue full. Try again after reconnecting.');return}
    queue.push({type});checkpoint()
  }
  return {
    input(v){action=v},
    command:enqueue,
    start(receive,status){
      report=status
      async function sync(){
        const first=queue[0]
        if(first&&serial!==undefined&&first.seq===undefined){
          first.seq=serial+1;checkpoint()
        }
        const body=JSON.stringify({protocol:'wob-coop-2',content:'wob.base@1+wob.ember@1+world@4',action,
          ...(first?.seq?{seq:first.seq,command:first.type}:{})})
        action={}
        try{
          const result=await fetch('/sync',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body,signal:AbortSignal.timeout(3000)})
          if([401,403,409].includes(result.status)){status('Use a current invitation from this host.');return}
          if(result.status===503){status('Hosting paused. Check the host save.');return}
          if(!result.ok)throw Error()
          const raw=await result.text()
          const ack=result.headers.get('X-Wob-Ack')
          if(ack===null||!Number.isSafeInteger(Number(ack)))throw Error()
          serial=Number(ack)
          if(first?.seq&&first.seq<=serial){queue.shift();checkpoint()}
          receive(raw)
          setTimeout(sync,95)
        }catch{status('Reconnecting to host…');setTimeout(sync,1000)}
      }
      sync()
    }
  }
})()
