# Basin encounters · G.2 candidate

RC1 c6db13c is the control. Run tests/encounters/control.mjs from the RC1 root with Node 24. The six JSONL series are the original 66 measurements and previous-18 is the overlapping historical sample. Running python3 tests/encounters/summary.py verifies those identities. The first independent rerun matched every row and the summary. Among the first twelve seeds, waiting 3,000 ticks changed two empty journeys into six in aggregate. During those waits there were 31 deaths, 29 respawns and median displacement eight for surviving original creatures. That comparison includes autonomous hunting and movement.

## Frozen experiment

Use 1–24 for development, 101–124 only after parameter freeze and 201–224 only for independent review. Do not pool cohorts or reuse an opened holdout after tuning. North Bridge, North Pass and High Hollow in sequence are the predeclared alternative to the direct Sun Spire trip. Repeat the same command sequence after returning through Vale for the revisit. Record the 9,000-tick wait in addition to the 3,000-tick gate.

Use npm run test:encounters for smoke tests. Run npm run --silent encounters -- legacy,encounters default,other,late,walk,small,large $(seq -s, 1 24) > rows.jsonl after integration. Run npm run --silent score:encounters -- 1 rows.jsonl for the paired report. The test-only Node observer records real attacks, impacts, damage, kills, rewards and spawn refusals. PLAIN=1 disables the hooks. Compare complete simulation, ordered effect digests and RNG. Post-step visibility measures potential shots, even when the weapon is on cooldown.

Count all Basin steps including entry and excluding exit. Require the exact sign and gate. Count arrival outbound. Split episodes on 20 blank samples. Include leading and trailing gaps, retain missing sightings as null and score unfinished trips at 12,000 ticks. Report raw ticks at 10 Hz, conventional medians and nearest-rank p90. Restarted goals after a fall are automated retries. Browser cancellation is separate.

| Route | Gates per 24 seeds |
| --- | --- |
| 256 Sun Spire | All complete without falls, ≥18 early (≤300 ticks), ≤1 empty, median gap ≤500, p90 ≤900, median 3–6 episodes |
| High Hollow | All complete without falls, ≥18 outbound, ≤3 empty, median gap ≤600 |
| 3,000 wait | All complete, ≤1 fall, ≤3 empty, median gap ≤750 |
| No attack | All can pass, ≥23 without falls, zero required kills |
| 128 | All complete, no added falls, median episodes at most control plus one |
| 1000 | All complete without falls, median and p90 gap no worse. Stretch for 30% lower median and ≥18 outbound |

Investigate a contact with more than two simultaneous targets, a chase above 150 ticks, other-route gap growth above 10%, duration growth above 15%, hunting median gains above 25%, repeated deaths or passive protected-tile farming. Retired cohorts need ≥50/52 returns per persona within 10,000 steps and review for discovery losses above five. Preserve Classic bytes, cap Standard at 293,477 bytes, keep incremental warm generation p95 within 25 ms and retained placement under 32 KiB, and retain RC1 host and CPU gates.

## First placement trial

Only a fresh Standard draft calls the planner after normal generation. Browser and Standard host use the same factory. Passing legacy to the factory preserves historical fixtures. The marker on the transient ground index identifies the creation path in tests. There is no save field or load hook. The draft holds all proposals until every tile has been checked. A missing page aborts creation. A failed safe-reserve search retains the entire original roster and leaves the marker unset so tests can detect a fallback.

The first sixteen-slot trial on 256 (development seeds 1–24) improved early Sun Spire sightings from 7 to 24, median gap from 792 to 468.5 ticks and p90 from 1510 to 627. It overshot the episode target at seven. High Hollow had no empty trips. After 3,000 idle steps Sun Spire had one empty trip and median gap 737.5 ticks. One fall on the no-attack cohort also occurred in aggregate on RC1. Keep tuning separate from the historical data. Retain 128 as the unchanged control and compare a wider spread on 1000.

## Why the default size has a new ruleset

The original trial left six empty trips after 9,000 steps. The revised shoulder map alone missed the immediate and delayed median limits. Idle drift and deaths away from the player both mattered. With identical starting coordinates the following 24-seed development results justified local return and respawn in new 256 worlds.

| Idle steps | Placement alone, median gap | Local ranges, median gap | Empty before → after |
| --- | --- | --- | --- |
| 0 | 502 ticks | 323 ticks | 0 → 0 |
| 3,000 | 850 ticks | 382 ticks | 1 → 0 |
| 9,000 | 1,366 ticks | 321.5 ticks | 10 → 0 |

Early trials on eight seeds with 10 and 16 tile idle radii had 3.5 and 2.5 median episodes after 3,000 idle ticks. Six tiles alone had a 768.5 tick delayed gap. Local respawn with six reduced it to 446.5 ticks. We tested four tiles on the revised map to limit idle drift and ensure camp clearance. The bias uses the existing random draw and applies only to idle movement. A pursuit can leave the range. A blocked return waits for legal steps. Respawn checks up to 32 nearby tiles, avoids actors within six and uses the existing no-space retry. Boss code still runs first. Species are drawn normally on respawn. Habitat associations describe initial residents.

A new 256 game stores 16 tile numbers by ordinary slot under wob.frontier:ranges-1. The manifest discriminator and the region vector must agree. Old files retain Classic rules through every export, generation and handoff. Unsupported readers fail before treating the world as damaged. Keep a separate original export for rollback. The original Frontier demo cannot host range worlds. At G.2, Standard retained the same pack, seat bindings and wob-coop-4, since the authoritative host computes movement and sends normal visible entity deltas. There is no new command. The 128 layout stays unchanged. The 1000 layout spreads the second trail and landmark slots along longer legs, without ongoing range rules.

## Choice and progression review

On seed 1 the central detour went through Alderwick, Central Bridge, Central Pass, Sun Spire and both southern crossings. Rowan made it home at tick 1601 with 79 HP and zero kills. The predeclared northern route is also retained even where it follows the shortest path. Arden independently chose North Pass in the idle Standard run, crossed at 744, arrived at 867 and returned at 1521. All 52 of each persona returned in the separate million-tile fixture. Three Wardens retreated. The historical discovery test stays unchanged.

An intentional 6,000-step hunt on seeds 1, 2, 7 and 24 raised median kills from 7 to 73 and median XP from 114 to 1164. That harness can select the nearest slot anywhere in the region. Even a simple alternating bridge and pass route with ordinary auto-attack raised median XP from 6 to 210. Short travel back to respawn areas allows repeat kills. Stationary gate and camp trials gave zero kills. Keep this candidate under economy review. Do not grant balance clearance on the strength of sighting metrics alone. The frozen comparison changes neither rewards nor combat formulas.

Run node tests/encounters/travellers.mjs matrix and node tests/encounters/travellers.mjs standard 1 24 for the two autonomous cohorts. Run node tests/encounters/fairness.mjs seats 1 and use economy followed by each seed above for the paired resource tests. Capture each as JSONL and pass all files to node tests/encounters/review.mjs. The seats experiment mirrors race and element in a pre-play guest fixture. The public demo still creates Mira as Human Water. The optional visible mode chases within six tiles on the same fixed loop.

## Trying the candidate

Create a fresh Standard world. The 256 setting has more wildlife along trails and near crossings. Expect quiet stretches between them. The signs can help you find likely hunting grounds. Creatures can wander, fight and die before you get there. Pick a different crossing to avoid a group. An imported journey keeps its original wildlife and rules. Keep your RC1 backups and host directory separate. Use this candidate or a compatible newer build to reopen a new 256 journey.

## Independent rerun

The gameplay freeze is 2cece2e. Keep development, held-out and independent files separate. From the repository root with Node 24 and Bash, this example runs all 20 routes in the held-out cohort. For a quicker check run one group at a time. The slow full survey is separate from commit checks.

```bash
routes=default,other,walk,late,later,small,large,detour,revisit,quarry,alder,habitat-0,habitat-1,habitat-2,bridge-0,bridge-1,bridge-2,pass-0,pass-1,pass-2
node tests/encounters/survey.mjs legacy,encounters "$routes" "$(seq -s, 101 124)" > held.jsonl
node tests/encounters/score.mjs 101 held.jsonl > held.json
git worktree add --detach .rc1 c6db13c0ad1b96b78ce2cff67707bb96a1cbcb1b
WOB_RC1=.rc1 npm run check
node --expose-gc tests/encounters/profile.mjs
node --expose-gc tests/large/retention.mjs --standard
```

Read the issues and review fields even when the scorer completes normally. It checks sample identities and reports failures as data. In the paired timing report discard warm-up trial zero only. Creation includes full generation. Placement isolates repeated proposals against a fresh original layout. The record estimate measures 8,192 separately copied range vectors after collection. The paired sample covers a server step and compressed incremental responses in memory, with eight nearby threats at the start. Use the existing Standard HTTP profile for network gates.

### Held-out failure

Keep the candidate on hold. In seed 118 the High Hollow return stopped on both policies. On the 1000 layout the candidate also stalled en route to Sun Spire where RC1 finished. The browser warns after 24 repeated tiles. The survey continues to the original timeout. At the stop, removing occupancy from the next-step query still gives no move. Local player steering can reach its 4,096-cell search limit without finding a closer tile. The chunk router finds a legal step away from the goal. A northern bridge waypoint rescued the High Hollow return in a separate run. Keep both timeouts in the score.

```bash
node tests/encounters/trace.mjs 118 256 hollow legacy
node tests/encounters/trace.mjs 118 256 hollow encounters
node tests/encounters/trace.mjs 118 256 hollow encounters bridge-0
node tests/encounters/trace.mjs 118 1000 spire encounters
node tests/encounters/trace.mjs 118 1000 spire encounters directions
```

The last diagnostic issues ordinary single-tile commands using the expedition router after the warning. It changes no game state directly. A future steering repair needs its own compatibility checks and fresh evaluation. No route in this candidate uses that diagnostic during normal play.

### Hosted navigation checks for G.2.5

Run the independent clicks with Node 24. Use separate clean checkouts in .pin/src (3876a92), .g23 (6f7b92b), .g0 (dcab72c) and .rc1 (c6db13c). The baseline creates new files under .pin/out. Use an empty fixture directory.

```sh
node tests/hosted/baseline.mjs .pin/src .g23
node tests/hosted/routes.mjs .pin/out/saves
node tests/hosted/upgrade.mjs .pin/src .pin/out/saves
node tests/hosted/clicks.mjs .pin/out/saves > clicks.jsonl
grep '"mode":"fresh"' clicks.jsonl > first.jsonl
node tests/hosted/assert-route.mjs first.jsonl
node tests/hosted/delayed.mjs .pin/out/saves
node tests/hosted/browser.mjs .pin/out/saves
node tests/hosted/cost.mjs
WOB_G0=.g0 node tests/hosted/crash.mjs
node --expose-gc tests/large/retention.mjs --standard
```

A bounded local search identifies the planned crossing before considering temporary threats. A route prefix cut short at 4096 cells cannot certify a crossing. The player may have to select a new destination if there is no safe alternative. The host never initiates an attack to clear a walk.

The paired itinerary jobs retain the 11 historical blocks. The independent cohort beginning at 1101 has a known delayed density miss. The ordinary scorer still exits nonzero on that miss. A separate regression test requires the same failed metric and identical records for those 24 delayed trips, plus all 480 candidate journeys without pause or fall. Do not infer density acceptance from a green reproduction. The 1201 cohort repeats some earlier small-map checks. 1401 is the new development block. Keep 1301–1324 for independent acceptance.

## G.2.5.1 · Progress after the first promotion

On eligible Standard gate routes, level 1 prefers the vertical axis and later levels prefer the horizontal axis. The solo watcher keeps the same destination, repeat count and 16-tile history on promotion. From a recent new tile it can recognize a turn along the recorded approach. Three consecutive steps in reverse order confirm the turn. Ordinary waiting, a wrong turn and loops over two or three positions earn no credit. Distinct movement then uses the same 24-repeat deadline. This bounded heuristic can still warn on a longer, more irregular detour. An explicit retry is a new intent. The watcher is transient and tracks one observation per world tick.

Run `node --test tests/encounters/{progress,promotion}.test.mjs` with Node 24. Seed 1305 reaches Central Bridge at 517, promotes at 546, retraces its approach and returns on the original order at 989. Seed 1315 encounters a genuine interruption at 145. Its separate recovery requires a deliberate two-tick retreat. After `node tools/standard.mjs`, run `node tests/standard/progress-browser.mjs` with Chrome. The test controls animation frame delivery, drives the offline UI and checks visible stops, positions, returns and completed saves in both viewport sizes.

The 1301 cohort now belongs to the regular comparison set. Include its three groups alongside all existing blocks. The new branch, pushes to main and pull requests targeting main run all 45 survey jobs plus six other jobs. The 1101 delayed result retains its original threshold and separate exact-match check. The held-out independent cohort stays outside this workflow.
