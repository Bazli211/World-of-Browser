// Loaded only by the optional host. Send intents and render authoritative snapshots.
window.wobSession=(()=>{
  let key=location.hash.slice(1)
  try{
    if(key)sessionStorage.setItem('seat',key)
    else key=sessionStorage.getItem('seat')
  }catch{}
  history.replaceState(null,'','/')
  let action={},command
  return {
    input(v){action=v},
    command(v){command=v},
    start(receive,status){
      async function sync(){
        const body=JSON.stringify({protocol:'wob-coop-1',content:'wob.base@1+wob.ember@1',action,command})
        action={};command=undefined
        try{
          const result=await fetch('/sync',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body,signal:AbortSignal.timeout(3000)})
          if([401,403,409].includes(result.status)){status('Use a current invitation from this host.');return}
          if(result.status===503){status('Hosting paused. Check the host save.');return}
          if(!result.ok)throw Error()
          receive(await result.text())
          setTimeout(sync,95)
        }catch{status('Reconnecting to host…');setTimeout(sync,1000)}
      }
      sync()
    }
  }
})()
