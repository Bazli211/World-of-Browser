export function requireThat(ok,status=400,message='Malformed request'){
  if(!ok)throw Object.assign(Error(message),{status})
}
export const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(' ' )===keys.split(' ').sort().join(' ')&&Object.keys(o).every(k=>!k.includes(' '))
export const natural=x=>Number.isSafeInteger(x)&&x>=0
