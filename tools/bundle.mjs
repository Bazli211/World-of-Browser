// Both documents embed a closed, explicit set of trusted local modules.
import { stripTypeScriptTypes } from 'node:module'
import { readFileSync } from 'node:fs'
import { edition } from './edition.mjs'
import { Script } from 'node:vm'
export const read = path => readFileSync(path, 'utf8').replaceAll('\r\n','\n')
export function bundle(names){
  const modules = names.map(name => {
    const source = edition(read('src/' + name + '.ts'),false).replace(/^.*\/\/ @(?:host|basin)\n/gm,'')
    // Type stripping preserves offsets with spaces. Compact only gaps that
    // replaced source text, retaining a separator and all literal whitespace.
    let js = stripTypeScriptTypes(source).replace(/ {2,}/g,
      (gap,i)=>source.slice(i,i+gap.length)===gap?gap:' ')
    const exports = [...js.matchAll(/^export (?:function|const|class) (\w+)/gm)].map(m => m[1])
    js = js.replace(/^import (\w+) from '(.+?\.json)' with .*$/gm,
      (_,name,path)=>'const '+name+' = '+JSON.stringify(JSON.parse(read('src/'+path))))
      .replace(/^import (\{[^}]*\}) from ['"]\.\/(\w+)\.ts['"].*$/gm, 'const $1 = modules.$2')
      .replace(/^export /gm,'')
      .replace(/[ \t]+$/gm, '')
    // Compact only line starts. Preserve line breaks for ASI and leave modules with
    // template literals or continued strings alone, including data imported from JSON.
    if(!/[\x60]|\\\r?\n/.test(js)){
      js=js.replace(/^[ \t]+/gm,'').replace(/^\/\/[^\n]*/gm,'').replace(/\n{2,}/g,'\n')
    }
    return 'modules.' + name + ' = (() => {\n' + js + '\nreturn {' + exports + '}\n})()'
  })
  const js = '"use strict";\nconst modules = {};\n' + modules.join(';\n')
  new Script(js)
  return js
}
