// Bundle the closed set of local modules as a single, offline document.
import { stripTypeScriptTypes } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { Script } from 'node:vm'
const read = path => readFileSync(path, 'utf8').replaceAll('\r\n','\n')
const names = ['regions','skills','fields','civ','extensions','history','arena','exploration','engine','storage','art','pets','camera','world','skillview','chronicle','app']
const modules = names.map(name => {
  const source = read('src/' + name + '.ts')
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
const html = '<!-- Built with node build.mjs. Edit src/ and content/. -->\n' +
  read('src/shell.html').replace('/*STYLE*/', () => read('src/game.css'))
    .replace('/*GAME*/', () => js.replaceAll('</script', '<\\/script'))
if (Buffer.byteLength(html)>204800)throw Error('Offline HTML exceeds 200 KiB')
if (process.argv.includes('--check')) {
  if (read('index.html') !== html) throw Error('Rebuild index.html with npm run build')
} else writeFileSync('index.html',html)
console.log('Offline build · ' + Buffer.byteLength(html) + ' bytes')
