import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'




import {setTimeout as sleep} from 'node:timers/promises'
export async function chrome(profile,run){
  const child=spawn(process.env.CHROME_BIN||'google-chrome',[
    '--headless','--disable-gpu','--no-first-run','--no-default-browser-check',
    '--disable-background-networking','--disable-background-timer-throttling',
    '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',
    '--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'
  ],{stdio:['ignore','ignore','pipe','pipe','pipe']})
  let log='',buffer='',seq=0,ended=false
  const requests=new Map()
  child.stderr.setEncoding('utf8').on('data',part=>log=(log+part).slice(-2400))
  function stop(reason){
    ended=true
    for(const req of [...requests.values()])req(null,reason)
  }
  const closed=new Promise(resolve=>child.once('close',code=>{stop(Error('Chrome exited '+code+' '+log));resolve(code)}))
  child.on('error',stop)
  const send=child.stdio[3],receive=child.stdio[4]
  send.on('error',stop)
  receive.on('error',stop)
  receive.setEncoding('utf8').on('data',part=>{
    buffer+=part
    let end
    while((end=buffer.indexOf('\0'))>=0){
      const msg=JSON.parse(buffer.slice(0,end))
      buffer=buffer.slice(end+1)
      requests.get(msg.id)?.(msg.result,msg.error&&Error(JSON.stringify(msg.error)))
    }
  })
  function call(method,params={},sessionId){
    return new Promise((resolve,reject)=>{
      if(ended)throw Error('Chrome closed. '+log)
      const id=++seq
      const timeout=setTimeout(()=>finish(null,Error('Timeout '+method+' '+log)),60000)
      function finish(result,err){
        clearTimeout(timeout)
        requests.delete(id)
        if(err)reject(err)
        else resolve(result)
      }
      requests.set(id,finish)
      send.write(JSON.stringify({id,sessionId,method,params})+'\0')
    })
  }
  async function tab(url,{blocked=false,mobile=false,selector='#status',preload='',offline=false}={}){
    const {targetId}=await call('Target.createTarget',{url:'about:blank'})
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true})
    const invoke=(method,params)=>call(method,params,sessionId)
    await invoke('Emulation.setDeviceMetricsOverride',{width:mobile?390:1360,height:mobile?844:940,deviceScaleFactor:1,mobile})
    await invoke('Page.enable')
    if(preload)await invoke('Page.addScriptToEvaluateOnNewDocument',{source:preload})
    if(offline){
      await invoke('Network.enable')
      await invoke('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    if(blocked)await invoke('Page.addScriptToEvaluateOnNewDocument',{source:
      "Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('Storage disabled','SecurityError')}})"})
    const {errorText}=await invoke('Page.navigate',{url})
    assert.ok(!errorText,errorText)
    async function evaluate(expression){
      const {result,exceptionDetails}=await invoke('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true})
      if(exceptionDetails)throw Error(exceptionDetails.exception?.description||exceptionDetails.text)
      return result.value
    }
    const start=Date.now()
    while(true){
      try{
        if(await evaluate("document.readyState==='complete' && !!document.querySelector("+JSON.stringify(selector)+")"))break
      }catch(err){if(!/context|navigat/i.test(String(err)))throw err}
      if(Date.now()-start>12000)throw Error('Harness did not load. '+selector)
      await sleep(30)
    }
    return {evaluate,invoke,close:()=>call('Target.closeTarget',{targetId})}
  }
  try{
    const {product}=await call('Browser.getVersion')
    console.log('F6 process',child.pid,product)
    await run(tab,call)
  }finally{
    const watchdog=setTimeout(()=>child.kill('SIGKILL'),10000)
    try{
      await call('Browser.close').catch(()=>{})
      await closed
    }finally{clearTimeout(watchdog)}
  }
}
