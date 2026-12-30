// Only a message port to this seat. No room storage or peer configuration in the frame.
let link,requestID=0,pending
window.addEventListener('message',event=>{
 if(event.source!==parent||event.data!=='seat'||link||!event.ports[0])return
 link=event.ports[0]
 link.onmessage=({data:{id,status,body}})=>{
   if(!pending||pending.id!==id)return
   const {resolve,reject,timer}=pending
   pending=null
   clearTimeout(timer)
   if(status===200)return resolve(body)
   if([400,403,409,413].includes(status)){
     stopped=true
     disable('Seat disconnected. Ask for a fresh invite.')
   }
   reject(Error('Disconnected'))
 }
 poll()
})
function send(data){
 return new Promise((resolve,reject)=>{
   const id=++requestID
   const timer=setTimeout(()=>{pending=null;reject(Error('Timed out'))},5000)
   pending={id,timer,resolve,reject}
   link.postMessage({id,body:{protocol,manifest,...data}})
 })
}
