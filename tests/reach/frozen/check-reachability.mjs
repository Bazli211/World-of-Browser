// Read-only diagnostic. Run from the B.1 root with the supplied tools/f05c folder.
// No game files, original evidence or saves are changed. Results go to stdout.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const pins = {
  'src/engine.ts': '160d69331f11ed286c7548c53fbf12f49d1f700649c744945d9431b4f6b5887d',
  'src/regions.ts': 'bc97b9953c738902c120ade2a23c4643489137f10cc974cda1759ab0b2d14825',
  'tools/f05c/region.mjs': 'fe9e1b8998b192dfbd0cfa0d7241b2dca608c915e5e3604471b217d13e19b1cf'
}
for (const [file, expected] of Object.entries(pins)) {
  const normalized = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
  assert.equal(createHash('sha256').update(normalized).digest('hex'), expected, file)
}
const local = file => import(pathToFileURL(resolve(file)).href)
const {createWorld, tick} = await local('src/engine.ts')
const {open, reader} = await local('src/regions.ts')
const {plan, backing, cell} = await local('tools/f05c/region.mjs')

// Test-only full-grid oracle. Use the actual four-way walkability rule.
// Colours: 0 blocked, 1 unseen walkable, 2 main component, 3 smaller components.
function survey(p) {
  const n = p.width
  const grid = {...p, [reader]: backing(p, 32).read}
  const colour = new Uint8Array(n*n)
  const stack = new Uint32Array(n*n)
  let walkable = 0
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    if (open(grid, {x,y})) {
      colour[y*n+x] = 1
      walkable++
    }
  }
  function visit(i, mark) {
    let depth = 0, size = 0
    function offer(k) {
      if (colour[k] !== 1) return
      colour[k] = mark
      stack[depth++] = k
    }
    offer(i)
    while (depth) {
      const k = stack[--depth], x = k%n
      size++
      if (x>0) offer(k-1)
      if (x<n-1) offer(k+1)
      if (k>=n) offer(k-n)
      if (k<n*(n-1)) offer(k+n)
    }
    return size
  }
  const [,x,y] = p.sites.find(([name])=>name==='west gate')
  const reachable = visit(y*n+x, 2)
  for (const [name,sx,sy] of p.sites) assert.equal(colour[sy*n+sx], 2, name)
  let isolated = 0, pockets = 0, largest = 0
  for (let i=0; i<colour.length; i++) if (colour[i]===1) {
    const size = visit(i, 3)
    isolated += size
    pockets++
    largest = Math.max(largest, size)
  }
  assert.equal(walkable, reachable + isolated)
  return {colour, result: {n,seed:p.seed,requiredSites:p.sites.length,walkable,reachable,isolated,pockets,largest}}
}

function stress(p, colour) {
  const w = createWorld(p.seed, 'Ira', 0, 0), r = w.regions[0]
  for (const h of w.heroes.slice(1)) h.mode = 'dormant'
  Object.assign(w.heroes[0], {x:16,y:8})
  assert.equal(colour[8*p.width+16], 2)
  Object.assign(r, {width:p.width, height:p.height, terrain:[]})
  Object.defineProperty(r, reader, {value: backing(p,2).read})
  assert.equal(r.beasts.length,16)
  const examples = []
  let placements = 0
  // Force respawn eligibility only. Preserve normal B.1 RNG and placement.
  // Stop before the first day change. No NPC routing, natural kills or save export.
  for (let t=0; t<599; t++) {
    for (const b of r.beasts) Object.assign(b, {spawn:r.clock+1, hp:0})
    tick(w)
    for (const {x,y,spawn,id} of r.beasts) {
      assert.equal(spawn, 0)
      assert.ok(open(r,{x,y}))
      placements++
      if (colour[y*p.width+x]===3) {
        examples.push({tick:w.tick,id,x,y,tile:cell(p,x,y),
          north:cell(p,x,y-1),east:cell(p,x+1,y),south:cell(p,x,y+1),west:cell(p,x-1,y)})
      }
    }
  }
  return {placements,disconnected:examples.length,examples}
}
const results = []
for (const n of [64,256,1000]) for (const seed of [7,21,42]) {
  const p = plan(seed,n)
  const {colour,result} = survey(p)
  if (n===1000) result.forcedRespawns = stress(p,colour)
  results.push(result)
}
console.log(JSON.stringify(results,null,2))
if (process.argv.includes('--require-connected-spawns') &&
    results.some(x=>x.forcedRespawns?.disconnected)) process.exitCode = 1

