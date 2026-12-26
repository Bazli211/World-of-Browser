# G.2.1 · Navigation and recurrence

Keep 86e7e28 as the negative control. Run `WOB_G2=.g2 node tests/encounters/stops.mjs` with that checkout in .g2. The two synthetic Rowan exports were regenerated from the original Standard bundle and matched the review copies byte for byte. The baseline covers both 118 returns, the million-tile 118 outbound, the 207 return and the 17 no-attack oscillation. The original road test uses only attack from tick 55 on tile (36, 8). It paid for 49 separate lives in slot 3 on seed 207.

Seeds 1–24, 101–124 and 201–224 are disclosed regression sets. Use 401–424 for fresh confirmation after freezing changes. Reserve 301–324 for independent review. Preserve the existing G.2 scorecard, the 16 slots, home vectors, damage and rewards. The scorer prints the full comparison and exits unsuccessfully on a failed route gate. Compare the eight stationary cases (201 through 222 by threes), camps, gate, crossing patrols and active hunting for 6,000 ticks each. Record level-three counts and review active gains above 25%. Neither is an automatic rejection threshold.

## Steering and recovery

The route graph still covers at most 4,096 page components. An individual step scans at most 1,024 cells in the current page. For controlled journeys in range-enabled worlds and on large maps, only doors that strictly decrease the number of remaining page crossings are ranked. Prefer the east or west approach, then line up with the target column. Near a pursuer in that column use the nearest legal exit. Recompute from the current command, terrain revision and live occupants. There is no persistent path to invalidate on a manual step or a change of seat. Live blockers can still force a local approach or a pause. Retain the explicit warning for a closed route or blocked destination.

Standard keeps the original local steering for 128 and unmarked 256 worlds. Million-tile saves contain no placement marker, so both historical and new large worlds can follow different future trails. The 3,073-tick browser fixture explicitly replays the historical local directions until the existing SHA-256 check. Following import it uses current goal commands. Fresh large-world journeys have separate acceptance checks. The browser also imports the stopped 803 copy and walks it back in real time.

## Ordinary creature returns

Keep every range vector and the ranges-1 schema. Controlled and autonomous heroes exert the same pressure. Dormant heroes and other regions have no effect. A nearby den is depleted while its slot is pending or more than 16 tiles away. A hunter within 10 tiles forces dispersal. Within 32 tiles a depleted neighbour within 64 tiles or one of four existing random buckets can also trigger dispersal. The choice consumes no extra draw. Try up to 32 points, 40–80 tiles from home and at least 32 from heroes, preferring 20 tiles between living creatures on the first 24 trials. Require connectivity, legal terrain and existing site, camp, gate and projectile exclusions. A directly occupied den can defer once per 20-tick interval. Invalid placements retain the ordinary ten-tick retry. A displaced animal can drift home when local pressure clears. Normal pursuit, combat, rewards, boss rules and the initial 34-tick deadline are unchanged.

Old snapshots retain the same bytes on import. Subsequent simulation can diverge from G.2. Preserve separate copies when comparing versions. Run both seats and the server from one checkout.

## Confirmation

Use Node 24. Run npm run check with WOB_RC1 pointing to c6db13c and the pinned negative control above. For each start in 1, 101, 201 and 401 run node tests/encounters/confirm.mjs START GROUP OUTPUT with separate directories for groups core, sites and large. WOB_RC1 defaults to .rc1. Each group uses independent processes to run both engines, emits all trips and route scores, and fails for a failed gate or a player walk warning. Keep these separate from level reporting and the 25% economic review flag. The CI branch runs all groups and retains the evidence even on failure.
