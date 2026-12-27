# G.2.1 · Navigation and recurrence

Keep 86e7e28 as the negative control. Run `WOB_G2=.g2 node tests/encounters/stops.mjs` with that checkout in .g2. The two synthetic Rowan exports were regenerated from the original Standard bundle and matched the review copies byte for byte. The baseline covers both 118 returns, the million-tile 118 outbound, the 207 return and the 17 no-attack oscillation. The original road test uses only attack from tick 55 on tile (36, 8). It paid for 49 separate lives in slot 3 on seed 207.

Seeds 1–24, 101–124 and 201–224 are disclosed regression sets. Use 401–424 for fresh confirmation after freezing changes. Reserve 301–324 for independent review. Preserve the existing G.2 scorecard, the 16 slots, home vectors, damage and rewards. The scorer prints the full comparison and exits unsuccessfully on a failed route gate. Compare the eight stationary cases (201 through 222 by threes), camps, gate, crossing patrols and active hunting for 6,000 ticks each. Record level-three counts and review active gains above 25%. Neither is an automatic rejection threshold.

## Steering and recovery

The route graph still covers at most 4,096 page components. An individual step scans at most 1,024 cells in the current page. For controlled journeys in range-enabled worlds and on large maps, only doors that strictly decrease the number of remaining page crossings are ranked. With attack held, prefer the east or west approach, then line up with the target column. Peaceful walks favor north or south, then the target row. These preferences stay stable as creatures move. Only immediate occupancy can veto a combat step. Peaceful walks rank north and south openings by their distance from the center of the page edge to keep a stable approach as a pursuer moves. A peaceful walk within two tiles of a creature also considers how it splits the next page, using a temporary copy of the affected graph faces. Recompute from the current command, terrain revision and live occupants. There is no persistent path to invalidate on a manual step or a change of seat. Live blockers can still force a local approach or a pause. Retain the explicit warning for a closed route or blocked destination.

Standard keeps the original local steering for 128 and unmarked 256 worlds. Million-tile saves contain no placement marker, so both historical and new large worlds can follow different future trails. The 3,073-tick browser fixture explicitly replays the historical local directions until the existing SHA-256 check. Following import it uses current goal commands. Fresh large-world journeys have separate acceptance checks. The browser also imports the stopped 803 copy and walks it back in real time.

## Ordinary creature returns

Keep every range vector and the ranges-1 schema. Controlled and autonomous heroes exert the same pressure. Dormant heroes and other regions have no effect. A nearby den is depleted while its slot is pending or more than 16 tiles away. A hunter within 10 tiles forces dispersal. Within 32 tiles a depleted neighbour within 64 tiles or one of four existing random buckets can also trigger dispersal. The choice consumes no extra draw. Try up to 32 points, 40–80 tiles from home and at least 32 from heroes, preferring 20 tiles between living creatures on the first 24 trials. Require connectivity, legal terrain and existing site, camp, gate and projectile exclusions. A directly occupied den can defer once per 20-tick interval. Invalid placements retain the ordinary ten-tick retry. A displaced animal can drift home when local pressure clears. Normal pursuit, combat, rewards, boss rules and the initial 34-tick deadline are unchanged.

Old snapshots retain the same bytes on import. Subsequent simulation can diverge from G.2. Preserve separate copies when comparing versions. Run both seats and the server from one checkout.

## Confirmation

Use Node 24. Run npm run check with WOB_RC1 pointing to c6db13c and the pinned negative control above. For each start in 1, 101, 201, 401, 501 and 601 run node tests/encounters/confirm.mjs START GROUP OUTPUT with separate directories for groups core, sites and large. WOB_RC1 defaults to .rc1. Each group uses independent processes to run both engines, emits all trips and route scores, and fails for a failed gate or a player walk warning. Keep these separate from level reporting and the 25% economic review flag. The first CI survey opened 401–424 and exposed additional temporary seam reversals and a failed second journey. Treat those and the 501–524 confirmation cohort as regressions. The second survey caught walk warnings on 404 and 407 despite eventual returns. Both now have direct tests. Use 601–624 for the new confirmation after stabilizing the peaceful approach. The CI branch runs all groups and retains the evidence even on failure.

## Navigation consistency

G.2.2 supersedes the G.2.1 steering rule above. On df12931, pressing Space could reverse a step even on an empty road. A seed 301 walk that began on tick 11 cycled between six tiles and paused on tick 65.

For a controlled walker on the generated route graph, attack is passed through to combat. Steering never reads the button. Walks to landmarks favor east or west. Level-one gate journeys favor north or south to avoid the southern bottleneck. The preference changes at most once with progression. Level-one heroes check for pursuit within two tiles using temporary obstacle overlays. After the first promotion only immediate occupants can veto the next step. This keeps passing creatures from repeatedly diverting the approach during a fight. Both strategies take the closest legal exit on the preferred axis with fewer crossings remaining. Neither can enter a creature's tile. Disconnected requests stop before local movement can take over.

There is no new save field or cached heading. A changed destination, actual obstruction, defeated creature, promotion or manual step can change the path. Real blockages still warn. A paused import needs a new Walk request. Successful replay means identical current-engine results under the same input from the same snapshot. The earlier paths can change after import. Preserve the original copy for rollback. The hosted protocol still accepts a visible waypoint, a gate or a movement sample with attack. A new sample replaces the older request. The solo keyboard allows Space while Walk stays active.

Run the following from the candidate with the original df12931 tree in .g21 and c6db13c in .rc1. Use Node 24. The first command verifies the negative transcript digest and the exact paused portable copy.

```bash
WOB_G21=.g21 node tests/encounters/transitions.mjs --control
node tests/encounters/transitions.mjs
node tests/encounters/transitions.mjs --mixed
WOB_RC1=.rc1 npm run check
npm run browser:standard
for seed in 301 304 307 310 313 316 319 322; do
  node tests/encounters/fairness.mjs patrol "$seed"
done
for start in 1 101 201 301 401 501 601 701; do
  for group in core sites large; do
    node tests/encounters/confirm.mjs "$start" "$group" "routes-$start-$group"
  done
done
```

The 51-case transcript overlaps three schedules in the 120-case run. Report them separately. Inspect all 20 itineraries for each cohort including warnings. Seeds 301–324 are now regression inputs. Keep the first 701–724 observations with their commit and leave 801–824 for independent review. The active hunt intentionally includes an unrestricted nearest-prey policy. Report it separately from patrol and stationary measurements. No reward formula, encounter population, autonomous policy or save format changes here.

## Terrain boundary navigation

F05-G.2.3 changes player steering in generated regions that already use the long-distance router. The selected landing tile and the first move can differ when approaching an entrance along the seam. At a page edge the player asks whether the landing still has a way onward past live creatures within its two-tile avoidance range. If the exit leads into a pocket, the normal bounded local search can choose a detour while still on the original side. The existing temporary routing overlay is the fallback. An impassable corridor can still stop travel. Reconsider on the next command. No closure, waypoint, threat, cache or route preference is written to the save.

A page-wide check proved too broad on the seed 311 return. A creature at a distant pass could veto every western opening and send the traveller back and forth along the seam. Keep this mixed-input control alongside the four rotated test corridors and the completely blocked case. Preserve the existing warning and manual controls. Creature movement, rewards, combat, NPC decisions, world generation, movement input and save formats retain their existing rules.

### Reproduction

Use Node 24 from the checkout. Point `WOB_G22` at a clean 480083c tree, `WOB_G21` at df12931 and `WOB_RC1` at c6db13c. Use separate directories for route outputs.

```sh
node tests/encounters/boundary/gate809.mjs --control
node tests/encounters/boundary/gate809.mjs --previous
node tests/encounters/boundary/gate809.mjs
node --test tests/encounters/boundary.test.mjs
node tools/standard.mjs
node tests/encounters/boundary/replay.mjs
node tests/encounters/boundary/cohort.mjs repeat
node tests/encounters/boundary/cohort.mjs turn
node tests/encounters/boundary/cohort.mjs mixed
node tests/encounters/transitions.mjs
node tests/encounters/transitions.mjs --mixed
for first in 1 101 201 301 401 501 601 701 801 901; do
  for group in core sites large; do
    node tests/encounters/confirm.mjs "$first" "$group" "routes-$first-$group"
  done
done
```

| Stage | What to verify |
| --- | --- |
| A | Reproduce five blocked walks and one manual control on 480083c. Compare all six with df12931. |
| B | The five automatic paths must reach the sign and come home without attacking, dying or needing help. Retain the manual control. |
| C | Rotate the occupied corridor, remove and restore the blocker, clear the cache and verify the seed 311 return. |
| D | Compare source and standalone state, effects, portable reloads and delayed retries. Import the tick 1809 save in Chrome and choose Walk toward Sun Spire. |
| E | Repeat the reviewed seeds, both families of attack schedules and the patrol measurements. Check actual arrival on the second trip even though the journal already lists the sign. |
| F | Keep existing gates for both editions, the host, persistence, terrain, historical simulations, Windows and Chrome. Compare 20 itineraries across ten cohorts against RC1. |

Seeds 801–824 have entered regression coverage. Record the first 901–924 results before tuning. Leave 1001–1024 for independent acceptance. Retain 256 as the default and revisit active hunting progression with F05.1. To roll back the candidate, return to the previous build with a preserved copy of the original world. The old steering problem can then recur on the saved walk.

Seed 904 exposed another reversal during the second attack-enabled return. A fighter moving along a seam can face an occupied passage with a route that reverses directly away from the destination. While the fighter is still cooling down from an exchange with that opponent, wait for the passage to clear and reconsider every tick. This uses the existing cooldown and hit attribution. It reads no attack button, grants no free hit and creates no saved state. A peaceful traveller can still take the escape route. The ordinary blocked-trail warning still applies.

## Small-world navigation and warning accounting

The 128 × 128 Basin used a new local search at every step. On the way home from Sun Spire, a wandering creature could alternately open and close the preferred crossing from well outside pursuit range. On both RC1 and G.2.3 this caused the following interruptions with a valid path still available.

| Seed | Pre-warning save | First pause | Position | Home after a new command with attack held | G.2.4 uninterrupted return |
| --- | --- | --- | --- | --- | --- |
| 1006 | 413 | 449 | 55, 94 | 733 | 713 |
| 1007 | 349 | 385 | 91, 94 | 721 | 693 |

For controlled travel on that map, treat a distant living creature one step off the crossing lane as a possible obstruction. The lane covers the three crossing tiles and the first two approach tiles at either end. Use a free alternative if available. For an explicit destination past an obstructed crossing on its own row, first try another crossing with the existing temporary routing overlay. Exclude the requested endpoint from planning obstacles and check actual occupancy on the step itself. Real closures still apply. The ordinary local search remains available if the extra exclusions seal the route.

The decision uses current positions only. No attack input, saved route, new random draw, permanent closure, additional warning grace period or change to NPC orders is involved. A creature on the sole exit can still stop a peaceful walk. Wait for clearance, choose another destination or take manual control. Keep that case distinct from a reachable route with unjustified reversals.

### Reproduction

Use Node 24 in this checkout. Put separate source trees for c6db13c and 6f7b92b in .rc1 and .g23.

```sh
node tools/standard.mjs
node tests/encounters/small.mjs control .rc1
node tests/encounters/small.mjs control .g23 ../small
WOB_RC1=.rc1 WOB_G23=.g23 node --test tests/encounters/small*.test.mjs
node tests/encounters/small-replay.mjs ../small
WOB_SMALL="$(realpath ../small)" node tests/standard/browser.mjs
WOB_RC1=.rc1 node tests/encounters/confirm.mjs 1001 sites
```

Each export is recreated from ordinary travel and checked against the independent save digest. Import either pre-warning file and walk to the Vale once. An already paused export requires a fresh travel request. The hosted probe instead clicks visible points beyond the two crossings, comparing uninterrupted rooms with three restarts per walk.

The survey now applies the trail watcher to both policies, stops at the first pause and tracks interruption separately from arrival. Old records that continued through a pause cannot pass as uninterrupted. An interrupted run retains the existing incomplete-trip penalty for scoring. Its penalty is not an observed quiet stretch. Score the first leg even if a second expedition was scheduled.

Use seeds 1001–1024 for regression and leave 1101–1124 for independent review. Keep active hunting progression under review for F05.1. Roll back to the previous build with a preserved copy of the world. Saves need no conversion, but older engines may repeat the interruption.
