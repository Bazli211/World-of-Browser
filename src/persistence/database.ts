// Each operation reads one local instance (or the catalogue) at a single
// transaction boundary. Apply is synchronous. Hashing and generation never
// run inside IDB callbacks. Transactions only write the differences.
type Rows=Map<string,string>
type Apply<T>=(rows:Rows)=>T
export interface Database{
  separateReclaim?:boolean
  run<T>(prefix:string,write:boolean,apply:Apply<T>,catalogue?:boolean,quotaAbort?:()=>void):Promise<T>
  close():void
}

function diff(before:Rows,after:Rows,put:(key:string,value:string)=>void,remove:(key:string)=>void){
  // Release obsolete bodies before requesting space for their replacements
  // in this same transaction. Publication still removes its marker last.
  for(const key of before.keys())if(!after.has(key)&&key.includes('/body/'))remove(key)
  for(const [key,value] of after)if(before.get(key)!==value)put(key,value)
  for(const key of before.keys())if(!after.has(key)&&!key.includes('/body/'))remove(key)
}

export class MemoryStore implements Database {
  rows:Rows=new Map()
  quota=Infinity
  peak=0
  fault?:(event:string,key:string)=>void

  bytes(rows=this.rows){
    const encoder=new TextEncoder()
    let size=0
    for(const [k,v] of rows)size+=encoder.encode(k).length+encoder.encode(v).length
    return size
  }

  async run<T>(prefix:string,write:boolean,apply:Apply<T>,catalogue=false,quotaAbort?:()=>void){
    const before=new Map<string,string>()
    for(const [k,v] of this.rows)if(k.startsWith(prefix)||catalogue&&k.startsWith('@')){
      this.fault?.('read:before',k)
      before.set(k,v)
      this.fault?.('read:after',k)
    }
    const after=new Map(before),result=apply(after)
    if(write){
      const next=new Map(this.rows)
      diff(before,after,(key,v)=>{
        this.fault?.('put:before',key)
        next.set(key,v)
        this.fault?.('put:after',key)
      },key=>{
        this.fault?.('delete:before',key)
        next.delete(key)
        this.fault?.('delete:after',key)
      })
      const size=this.bytes(next)
      if(size>this.quota){
        quotaAbort?.()
        throw new DOMException('Storage quota exceeded','QuotaExceededError')
      }
      this.peak=Math.max(this.peak,size)
      this.rows=next
    }
    return result
  }

  close(){}
}

export class IndexedStore implements Database {
  // A combined IndexedDB delete and insertion can reserve more space than
  // the same insertion alone. Commit proven displaced bytes before staging.
  readonly separateReclaim=true
  name:string
  closed=false
  constructor(name:string){this.name=name}
  close(){this.closed=true}

  run<T>(prefix:string,write:boolean,apply:Apply<T>,catalogue=false,quotaAbort?:()=>void):Promise<T>{
    return new Promise((resolve,reject)=>{
      if(this.closed)throw Error('Storage closed')
      // Each phase reopens the database. Never infer commit from request success.
      const request=indexedDB.open(this.name,1)
      let blocked=false
      request.onblocked=()=>{blocked=true;reject(Error('Storage upgrade blocked'))}
      request.onerror=()=>reject(request.error)
      request.onupgradeneeded=()=>request.result.createObjectStore('records')
      request.onsuccess=()=>{
        const db=request.result
        if(blocked||this.closed){db.close();reject(Error('Storage closed'));return}
        let result:T,failure:unknown
        try{
          const tx=db.transaction('records',write?'readwrite':'readonly',{durability:'strict'})
          tx.onabort=()=>{
            // A failed request or lost completion signal is not a confirmed abort.
            if(!failure&&tx.error?.name==='QuotaExceededError')quotaAbort?.()
            reject(failure??tx.error??Error('Storage transaction aborted'))
          }
          tx.oncomplete=()=>resolve(result)
          const store=tx.objectStore('records'),before=new Map<string,string>()
          const prefixes=catalogue?[prefix,'@']:[prefix]
          function read(){
            const p=prefixes.shift()!
            const cur=store.openCursor(IDBKeyRange.bound(p,p+'\uffff'))
            cur.onsuccess=()=>{
              try{
                const c=cur.result
                if(c){before.set(c.key as string,c.value);c.continue();return}
                if(prefixes.length){read();return}
                const after=new Map(before)
                result=apply(after)
                if(write)diff(before,after,(k,v)=>store.put(v,k),k=>store.delete(k))
              }catch(e){failure=e;tx.abort()}
            }
          }
          read()
        }catch(e){reject(e)}
        finally{db.close()}
      }
    })
  }
}
