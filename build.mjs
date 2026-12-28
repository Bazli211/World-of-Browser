// Bundle the closed set of local modules as a single, offline document.
import { writeFileSync } from 'node:fs'
import { bundle,read } from './tools/bundle.mjs'
const names = ['regions','skills','fields','civ','extensions','history','arena','exploration','reinforcement','engine','storage','art','pets','camera','world','skillview','chronicle','app']
const js = bundle(names)
const html = '<!-- Built with node build.mjs. Edit src/ and content/. -->\n' +
  read('src/shell.html').replace('/*STYLE*/', () => read('src/game.css'))
    .replace('/*GAME*/', () => js.replaceAll('</script', '<\\/script'))
if (Buffer.byteLength(html)>204800)throw Error('Offline HTML exceeds 200 KiB')
if (process.argv.includes('--check')) {
  if (read('index.html') !== html) throw Error('Rebuild index.html with npm run build')
} else writeFileSync('index.html',html)
console.log('Offline build · ' + Buffer.byteLength(html) + ' bytes')
