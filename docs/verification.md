# Verification · World of Browser candidate

See the [Standard checks](#f05-g--playable-geography) for the two-edition candidate. The following tables record earlier controls.

Run with Node.js 24 from the repository root. No npm install is required. Run `npm run check` for regressions and `npm run test:simulation` for the longer scenarios.

| Command | Scope | Local result |
| --- | --- | --- |
| `npm run check` | Regenerate HTML in memory, compare exactly and run engine, UI, migration, pack, arena, economy, pet and server tests | 124 passed, zero failed, one LAN interface skip locally. Check the CI logs for the private IPv4 run |
| `npm run matchups` | Eight starting builds across the same 16 seeds | 128 of 128 reached a title |
| `npm run balance` | Two policies, two camps, two races, four elements, 16 seeds | 512 of 512 reached level 3 |
| `npm run succession` | Start with an incumbent human ruler and let the former player challenge them | 16 of 16 displaced the ruler by tick 3,837 |
| `npm run exploration` | Eight synthetic regions arranged as a chain and branches, 60,000 ticks each | All three autonomous heroes explored every region in each topology, with 1,200 checked restores |
| `npm run soak` or `node tests/soak.mjs 60000` | Two regions and 100 in-game days per seed | 960,000 ticks, 9,600 checked restores and 16 of 16 former heroes crowned |
| `npm run duels` | Both bot assignments and title roles, 259 arena start times | 198,912 arena results, 3,072 full-world cross-checks, 722 replay matches |
| `npm run expansion` | Wayfarer installed from a fresh start in each of 16 worlds | All 48 autonomous heroes learned Quickening, maxed Crosswind, equipped it and cast it |
| `npm run pack` | Validate and embed the bundled pack on a fresh Vale | Three regions, including the optional 80 × 48 fixture |
| `npm run browser` | Real Chrome at 1366 × 768 and 390 × 844, then two hosted browser sessions and a fresh guest profile | See the Actions run for the tested commit |
| `./desktop/build.ps1` | Build Windows launcher | The Windows job extracts and compares the embedded HTML, then runs the headless Chrome checks |

The long run recorded 21,228 former-hero kills. The new hero stayed idle at level 1. First titles occurred 15.3–60.0 simulated seconds into each world. The largest observed save was 29,314 JSON characters. These are deterministic scenarios with a small roster.

## Reproducing WOB-F04.1

Read [the evidence, limitations and seed tables](civilizations.md). Use separate v0.4.1, v0.5.0 and v0.5.1 worktrees to generate authentic saves and compare the runtimes. Use a fourth worktree for the approved RC2 terrain reference. CI pins all four revisions and compares the output of the fresh cohort byte for byte. From the repository root run the following in a POSIX shell.

```sh
git worktree add --detach ../wob-041 0c00c9b000f6cf9e342e476c73b9a56c3e3b31f3
git worktree add --detach ../wob-050 020f9a8c018d529bcc8249bcc50911caea7591ff
git worktree add --detach ../wob-051 b77bdacbe057774e45246cea8ce9d38b62bcc998
git worktree add --detach ../wob-rc2 f77cda2762687042c23c62124e7ca920f21c0cce
export WOB_RC2=../wob-rc2
export WOB_PIN=../wob-051
export WOB_BASELINE=../wob-041
export WOB_PREVIOUS=../wob-050
npm run check
npm run terrain
npm run test:simulation
node tests/civilizations.mjs observed.json
cmp docs/civilizations.json observed.json
npm run civ:extended
npm run profile
npm run background
npm run browser
node tests/host-browser.mjs --lan-test
```

The natural cohort uses only creation, optional setup of Ember Reach, and empty ticks. A separate generated-save exercise includes early retirement, a paired observer faction and compatible content revisions. Controlled [boundary cases](../tests/civ.test.mjs) include competing attackers, failed spawns, deadlines, protected territory and recovery. The tested maximum roster and pack count are described in [the stress workload](../tests/civ-stress.mjs).

[CI](../.github/workflows/test.yml) must pass all three jobs at the candidate SHA before promotion. Inspect the output for skipped interface checks. Avoid interpreting mobile-sized desktop Chrome or same-machine private IPv4 as real hardware tests.

## Release checks

The standalone HTML measures 193,385 bytes. See [candidate notes](roadmap.md) for changes. It remains below 204,800 bytes and has no runtime network dependency.

The Wayfarer run is separate from the original soak. Both simulate 960,000 world ticks. The [expansion test](../tests/expansion.mjs) observes skill ranks, checks the equipped slots and requires a recorded cooldown from a successful cast. It includes 960 periodic reloads and 16 side-by-side replays starting while a prerequisite has been learned. The [short tests](../tests/progression.test.mjs) also cover early spending, late installation, forward references, path conflicts, dependency ranks, dormancy and reclamation.

Both invited seats win simultaneous trials as challengers and again as defenders in the [host regression](../tests/host.test.mjs). It verifies 900 ticks of protection per player after reload. It also reverses the outcome to check the original 300-tick NPC and defeat timers.

[The F02 fixture](../tests/fixtures/f03-legacy-v2.json) was captured from `b3b85a6` with Ember Reach, Moonrise, spent ranks in legacy training, a ruler and a sleeping hero. Tests compare the entire world with only the expected empty state added, then spend a point and restore twice. The original v1 fixture remains in the suite. [Combat checks](../tests/combat.test.mjs) exercise every affinity, field limits, defensive timing, autonomous use and reclamation. [Room tests](../tests/host.test.mjs) cover retries, forged actions, failed prerequisites, guest casting and persisted cooldowns.

Test a candidate on a CI branch before advancing main. Review all three jobs on the same commit, including private IPv4 checks. A successful runner with a skipped LAN check does not establish LAN coverage. Chrome tests exercise the skill graph, a locked slot, active and passive equipment, key and touch-sized button controls, cooldowns, a resume, Moonrise and a crown trial. Windows compares the actual extracted HTML with the checked-in file and reruns Chrome. See the [workflow runs](https://github.com/Bazli211/World-of-Browser/actions/workflows/test.yml) for per-commit evidence.

## Late-game trials

Each level 24 build has 23 points, a maximum blade and the same starting mastery. Each distinct build pair plays every 8 × 8 race and element combination, with both assignments to bot IDs and both challenger roles. The movement policy uses time modulo 37 and modulo 7, so 259 starting offsets cover its full cycle. The arena simulation resets all skill timers for each duel. The original four offsets also run through the full world engine and must yield the same winners. The 3,072 cross-checks overlap the sweep and are counted separately.

| Start offsets and assignment | Direct encounters | Human wins | Demon wins |
| --- | ---: | ---: | ---: |
| Original four, original IDs | 768 | 340 | 428 |
| Original four, swapped IDs | 768 | 361 | 407 |
| All 259, original IDs | 49,728 | 24,296 | 25,432 |
| All 259, swapped IDs | 49,728 | 24,108 | 25,620 |
| All 259 combined | 99,456 | 48,404 (48.67%) | 51,052 (51.33%) |

The other 99,456 fights were same-race, evenly split between Human and Demon pairs. Each build played 132,608 times. Its win rate uses those appearances as the denominator.

| Build | Original ID wins | Swapped ID wins | Combined win rate |
| --- | ---: | ---: | ---: |
| Fury + Keen Edge | 27,989 | 31,403 | 44.79% |
| Ward + Iron Skin | 35,137 | 35,574 | 53.32% |
| Fury + Quickening | 36,330 | 32,479 | 51.89% |

The existing checks on share of total wins remain in place. The combined direct race check requires 44–56% for each side. All fights resolved before timeout. At offset zero, 354 original and 368 swapped trials lasted long enough for the age-nine reload. Each replay reproduced its complete world. This measures scripted bots on base content. Combat values are unchanged in 0.5.0.

## Mirrored starts

The test holds faction, spawn camp, terrain, rivals and affinity fixed while swapping the race bonus. A close-range controller advances into melee before attacking. The ranged controller pursues the nearest target and fires as soon as possible. Times are median simulated seconds to level 3 across 64 runs per cell.

| Policy | Starting camp | Human | Demon |
| --- | --- | ---: | ---: |
| Range | West | 10.10 | 10.70 |
| Range | East | 9.90 | 10.65 |
| Close | West | 10.60 | 10.00 |
| Close | East | 11.00 | 10.50 |

Both bonuses mattered at both camps. This comparison covers early hunting only. It cannot establish overall race balance or duel fairness.

## Performance sample

Run `npm run profile` to measure 200 batches of 100 ticks per configuration across five seeds, following a warmup. Tick times are per-batch averages in milliseconds. Reload includes JSON serialization, parsing, migration checks and validation. Results vary by hardware and scheduling.

| Regions | Median tick | p95 tick | Median reload | p95 reload | Largest save, bytes |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0.033 | 0.085 | 0.895 | 1.718 | 18,743 |
| 2 | 0.019 | 0.038 | 0.976 | 1.716 | 22,304 |

Distant actors run at reduced frequency and can move between regions. These timings are specific to this sample. This test excludes canvas work, frame rate, disk writes and network latency.

## Eight-region comparison

The current `npm run background` sample across three worlds took 33,000 ticks. It recorded 1,213 kills and 301 trips. Median tick time was 0.03246 ms and p95 was 0.04910 ms. Results depend on CPU scheduling and are not a frame-rate guarantee.

On the seed 2026 network, Sora, Liora and Vex each reached all eight regions on both layouts. Each layout ran for 60,000 ticks and reloaded 600 times. The largest save measured 50,283 bytes. These synthetic regions reuse terrain under different IDs. They test routing and persistence across map connections.

## Hands-on checks still useful

1. Export a personal v0.1 world. Import it, add Ember Reach, switch controllers across regions and reclaim a roaming character.
2. Try a phone with touch input. Check the HUD and scrolling on both maps. Enter a crown fight and try to dodge.
3. Run the Windows launcher from the Windows artifact and confirm saves survive reopening.
4. Test invitations and reconnection on separate devices on a trusted network with TLS configured.

The F04.3 suite runs in npm test. To isolate it run `node --test tests/contracts.test.mjs`. The byte counts include both seats. The recovery test uses an in-memory store with interrupted writes. No browser storage migration or partial transport is enabled. Hosted Chrome starts from seed 7 with a real room file and disposable invitations, then reconnects from a clean profile.

### Camera checks

Run `node --test tests/camera.test.mjs tests/game.test.mjs` for the replay, traveller, hosted transition and offline regressions. Run `npm run browser` with Chrome and Node 24. The [camera harness](../tests/camera-browser.mjs) launches a disposable profile with a loopback DevTools port, drives trusted Chrome mouse and emulated touch events, checks emitted commands and removes the profile. The Windows job repeats it on the launcher's verified HTML. Legacy gate tests check the source layer and picked route independently of viewport size. See [the playable scenario and remaining limits](roadmap.md).

### Upgrade and rollback

Run `node --test tests/rollback.test.mjs tests/host.test.mjs` for the storage failures and file conflicts. With the historical checkouts above, run `node tests/rollback.mjs` or `npm run civ:extended`. The pinned 0.5.1 engine regenerates the two-seat seed 42 fixture at tick 1,800, including both commissioned captains. The 0.5.0 and 0.5.1 HTML readers each import their exact original JSON after Continue plus autosave, pause and blur. Each old host restarts on a copy of its backup and advances an identical tick.

The Chrome suite starts a fresh copy of the candidate HTML in the disposable profile, seeds the old pair before boot and compares the downloaded file with the pinned original, including trailing whitespace. Windows runs it on the extracted build. The simulated faults cover blocked reads, full storage, truncation, interruption between writes, corrupt slots, concurrent file changes, conflicts, retry and later imports. Physical power loss and cross-device LAN play are outside these checks.

## F05-B terrain comparison

With the worktrees above, run `npm run terrain` independently of `npm run check`. CI uses `.rc2` for the reference. The comparison loads the released and candidate modules separately and checks the original engine digest. The suite also checks that skill, arena, field, save, host and bundled pack sources remain identical to RC2.

- [B0](../tests/terrain/baseline.test.mjs) captures both seats' inputs and compares ordered effects and world state at each scripted tick. An intentional mismatch exercises the diagnostic. Candidate reloads are also read back by the uninterrupted reference's decoder.
- [B1](../tests/terrain/reads.test.mjs) and [B2](../tests/terrain/movement.test.mjs) compare all three authored grids, both directions of every Reedwater seam, bounds, shortest-path ties, boss placement, packed spawns and retries. Replay seed 42 with Arden, race 0, affinity 0 and Reedwater. Issue 12 travel commands to the fen, 146 east attacks, 146 west attacks and one travel command to Vale. Expect 15 kills, level 4 and (10,10) at tick 305. This uses direct movement. The existing camera replay uses a destination.
- [B3](../tests/terrain/actors.test.mjs) checks live occupancy, targeting ties, dormant and reclaimed heroes, distant prey and synchronized seat transfers. [B4](../tests/terrain/effects.test.mjs) checks blocked lines, a moving target, owner departure, overlapping occupants, combos, damage timing, clipping, expiry and reloads.
- [B5](../tests/terrain/pages.test.mjs) compares cold reads, forward and reverse preload, then a single resident page with eviction. Inspect the flood counters and timings printed for each mode. The 1,000-coordinate model has no generated map or global traversal. Both eight-region layouts and a guest travelling during a duel are covered.
- The [retirement control](../tests/terrain/retirement.test.mjs) runs 24 fresh seeds in each layout for 12,000 ticks per seed, with the new player idle. Check the retiree's location and kills every tick, and the entire world every 600 ticks. These cohorts add 576,000 ticks per engine.
- Compare five warmed runs of 120 batches × 100 ticks in alternating order. The median per-tick batch cost must stay within 25% of the five-hero v0.4.1 reference. Inspect median, p95 and p99 against v0.5.1 and RC2 separately. The ordinary and day-boundary p95 limits remain 1 ms and 5 ms. Build growth over RC2 is limited to 2,048 bytes for this milestone.

### F05-B.1 · Interrupted combat

With the RC2 checkout above, run `node --test tests/terrain/interrupted.test.mjs` alone or `npm run terrain` for the full suite. Seed 42 places an Air hero at (29,24) and a one-HP target at (31,24). Withhold the page starting at (32,0). Wave, Lance, Burst and a previously launched bolt must all stop at (32,24). The live world must serialize exactly as it did before that tick, including the paid launch cooldown and the last bolt step. Both decoders must accept the save.

Restore the reader and retry the same commands. Compare the effects and full state against uninterrupted RC2, then repeat from the saved interruption point. Check a late target, sequential interceptions, two seats in different regions, a missing intermediate path step, a second reaction read and repeated exceptions. A separate sweep interrupts each terrain read of a combined attack for all four affinities. Keep the original missing-mark case in the suite.

## F05-C1.1 · Reachability

Use Node 24 and LF line endings. Keep two detached reference checkouts beside the candidate and point the environment at them.

```sh
git worktree add --detach ../wob-rc2 f77cda2762687042c23c62124e7ca920f21c0cce
git worktree add --detach ../wob-b1 978458e9ffc7e635607a3f2ee196062155b1a15e
export WOB_RC2="$PWD/../wob-rc2" WOB_B1="$PWD/../wob-b1"
npm run reach:baseline
npm run check
npm run terrain
npm run reach:profile
```

The frozen runner copies only the required B.1 source and original generator into a disposable directory. A strict exit of 1 is expected **only** there, together with byte-identical observations. The original fixture exposes eight disconnected placements and the seed-21 Air landing. The candidate tests require zero disconnected placements with no skips. `npm run terrain` runs the original 39 terrain tests and then `npm run reach`. CI already checks out RC2. The negative controls and isolated profiler additionally need B.1.

The six seeds are 7, 21, 42, 31, 47 and 83. The first three are the original fixtures. Exercise 64, 256 and 1,000 cells per side, component minima, clipped seams, forced population, occupancy, gates, hunters, disabled routes, missing data and live and restored retries. Compare every placement against an independent full-grid oracle. Match each corrected trace against its cold-cache counterpart. Every placement run forces 16 respawns on 599 successive ticks. Generated restoration is a test snapshot with a rebuilt index. Only authored replay uses real save decoders.

The 24-seed eastern control retires Arden into a one-gate world. A generated reader over Reedwater offers an optional goal at (76, 24). The sealed control closes the four cardinal neighbours in the test reader only. Count entry, crossing, arrival, return, deaths, eligible approach ticks without movement and stationary ticks beyond 24. Each trip ends on first return or at 2,400 ticks. The original 12,000-tick one-gate and through-route comparisons remain separate.

Run the profiler without competing tests. It compares B.1 and candidate reader transactions on matching eight-region authored snapshots. It also times million-cell preparation and forced placement with unavailable reads. Its heap estimates combine post-collection heap deltas and explicit typed storage. They omit provider caches and native overhead and may count small inline buffers twice. Compare distributions across machines before setting performance thresholds.

### C1.1-REV-01 · Boss preservation

Run `node --test tests/reach/boss.test.mjs` for the focused checks. The terrain gate includes them. The reviewed [C1.1 candidate](https://github.com/Bazli211/World-of-Browser/commit/c400aaa22e396db03dafa81dfc74e63aa02ee9d1) lost the Howler on all five rebuild controls. Use Vale seeds 1, 7, 21, 42 and 83 with Moonrise installed through the pack loader. Both settings of `initial` must retain one Howler at slot 16, for 17 creatures at commit and after a tick.

Exercise repeated rebuilds with no bosses and multiple bosses, a fresh population, wounded and displaced bosses, delayed respawns, blocked lairs and paid shots. The combat control rebuilds once during a real shot and again after the kill. Expect one reward and one respawn at the original 600-clock deadline. On a rejected proposal compare the serialized world, old region, boss reference and live walking index. These checks cover in-memory generation only.

### F05-C1.1 · Occupied lair checks

Run `node --test tests/reach/lair.test.mjs` with Node 24. The normal terrain job includes this file. The [reviewed parent](https://github.com/Bazli211/World-of-Browser/commit/d9fef69268c3ec4b43bc54adc786a5e48846b5a0) shared the Howler's return tile on authored seeds 4 and 46, retained seed 13 and rebuilt seeds 28 and 55. In each mode, 60 of 64 seeds produced a kill on regional tick 2. The new installer also separates creatures on seeds 20 and 35. Now 62 kills per mode must each return a single Howler at full HP on 602. Seeds 29 and 37 must still intercept the opening shot one tile before the boss.

In rebuilt seed 28, start walking back from camp at tick 533. Move east 16 times and north five times, three ticks per step. At 603 shoot slot 16 from (21,5). The Howler should take 12 damage and creature 1 should take none. Verify a single mastery credit, no extra kill and no overlap after knockback.

Additional controls cover a one-cell passage, multiple visitors, another boss, protected cells and active shots, an exhausted corridor with a later vacancy, a missing read after combat, a quiet-region return and authored save/reload. Preserve the separate RC2 two-seat replay and the previous boss lifetime checks.

### F05-C2 · Basin and atlas

Run `npm run geography` with Node 24 from the repository root. The full `npm run terrain` job includes these checks. Generate a separate read-only document with `node tools/f05c/atlas.mjs basin.html` using a new output path. Open it offline and select a seed, site or map point. Use arrow keys for single tiles and Shift plus arrows for 32-tile jumps.

* Compare forward, reverse and shuffled generation for six 1,000-square worlds and five boundary fixtures. Reassemble each raster only in the offline test. Flood every four-neighbor group independently, compare 19,404,159 component classifications and check both faces of 12,841 internal seams against adjacent bytes. Verify 187 site anchors and 825 habitat cells. Pin the seed 21 raster digest. Reject coordinates outside the map and verify the last 8 × 8 page.
* Stage a million-tile region through the real loader. Reject a wrong region and a disconnected world. Interrupt the last page, retry and compare with a clean load. Enter from the Vale, walk across 31/32 and return. Complete 5,120 forced placements on 32 smaller maps. At two occupied lairs across the page boundary, interrupt every read and compare the recovered world and effects with uninterrupted play.
* Run `npm run browser` with Chrome. The camera harness also opens the generated atlas at 1366 × 768 and 390 × 844, checks seed changes, site selection, touch or mouse input, keyboard travel to (999,999) and layout. Timings report active generation and overview work, excluding waits. Buffer counts cover typed arrays in the plan and retained walking index. They exclude JS objects, temporary work space, the overview and browser rendering.
* Run `npm run check` to reproduce the standalone game. Geography remains a diagnostic entry point. Preserve the original reachability, Air, seed 28, delayed corridor, multiplayer and civilization gates.

### F05-D · Expedition checks

Use Node 24. Run `npm run navigation` for the focused checks or `npm run terrain` for the full chain. The latter also preserves the one-gate, two-gate, reachable and sealed Reedwater controls. Run the existing simulation, migration, Chrome, private hosting, Windows and performance jobs on each candidate. Browser coverage includes the standalone authored game and separate atlas. Generated trips run through the engine fixtures.

For a direct comparison, check out commit `415de4a1eb774f4f102538ec520dac3bde93656c` in a separate directory and set `WOB_C2` to its absolute path. The default is `.c2`. Run `npm run navigation:baseline` to check the three unmodified probes and `npm run navigation:compare` for paired timings. Compare all ordered effects and full worlds at each 100th step of four-hero, ten-hero and two-seat scenarios. Seed 7 warms up each roster for 600 steps. Seeds 31, 47 and 83 contribute 17,970 ordinary and 30 day-boundary samples per roster and engine. Timings are diagnostic. CI also runs the candidate against the twelve pinned C2 digests without requiring a second checkout.

* The controlled fixtures separate the local search failure from the scheduled review. Use seeds 1–24, 20261224 and 4294967294 for retired heroes. No road checkpoints or directed movement follow departure. A straight road to x 200 must arrive at tick 762 with the original deadline of 704.
* The expanded discovery cohort uses fresh seeds 1–52, one retirement and no further player inputs. Leave other characters, creatures, crowns and combat active. No coordinates, destination IDs or closures are supplied. Record the first visit of each persona through return or 10,000 ticks. Report entries, site choice and reason, arrivals, returns and falls. Stationary ticks beyond 24 can include fights or recovery. They are not proof of a stuck route.
* Reproduce contested attacks with a missing tile at every read and compare retry effects and state. Run the seed 21 closure replay cold, preloaded, reverse preloaded and with one terrain page plus route-cache eviction. Restore a test snapshot during a disconnection and interrupt the first post-reopening move. Compare effects, positions and waits every tick, complete worlds every 100 ticks and the final world. The cold run is uninterrupted. The other three restore and retry. Router counters include searches and reconstructed interiors. Source loads exclude preload and snapshot reconstruction. Replan time covers the entire first movement tick after reopening.

### F05-D.1 · Expedition integrity

Run `node --test tests/navigation/isolation.test.mjs` with Node 24 for the strict 48-case gate. Use `npm run navigation` for the full expedition suite. The existing `npm run terrain` CI job runs both. The independent probes can also be run from the checkout root with `node ../checks/isolation.mjs --require-progress` and `node ../checks/camp.mjs --require-progress` after extracting the review archive into a neighboring checks directory.

* Use seeds 1, 21, 28 and 20261224 with zero, two or three bridges closed. Reproduce an ordinary killing attack and an off-screen pending boss, plus east and west recovery camps without a boss. Require each world to advance on the first attempt before any reopening. Compare complete states and ordered effects after both a staged rebuild and a fresh reader with re-applied closures. Check one fall per lethal hit, one reward per kill and the original boss deadline.
* With all bridges closed, interrupt every terrain read in the active and quiet boss ticks with a visitor in the lair, and during an isolated camp recovery. Require identical bytes on failure, the same outcome on retry and twelve further matching ticks. Interrupt the second page of a reopening to check atomic replacement of crossing faces.
* For each first trip record the first bridge visit, first complete eastbound crossing and first self-selected discovery beyond the east bank. A zero timestamp means the event never occurred. Evict routes every 137 ticks on seeds 25–40. Expect 52 Explorer crossings, nine Warden bridge visits with zero crossings, 153 discoveries and 156 returns. Include the three Warden retreats.
* Reattach fresh readers at tick 1,001 on seeds 41, 44, 47 and 50. Compare 17,881 subsequent world states and ordered effects across 178 route evictions. In six separate assigned trips with combat suppressed, close the outbound bridge on arrival, reconstruct the region and compare each return step. Seed 21 must take 953 moves out and 969 home via a different bridge. These test snapshots exercise recovery before the F05-E save format.

### F05-E · Generated persistence

See [the data contract and reproduction commands](persistence.md) and [the review record](F05-E-Review.md). The existing Linux verification job runs the Node persistence suite under `npm run check` and the dedicated offline Chrome harness under `npm run browser`. Other jobs retain the protected Classic, Windows and Node 22 checks. For a local machine with no private interface, distinguish an environment skip from the mandatory CI LAN test.

For the synthetic portable exports and exact first-hop traces, run `node tools/persistence/trace.mjs ../e-examples`. The `Arden-200.json` sample opens on the first tick in Ember Reach. `Basin-million.json` contains a closed bridge and a reversible surface change. The test-only migration fixture is created from frozen current records in the migration test. No real user's exports are needed.

### F05-E.1 · Interrupted checkpoint recovery

Use Node 24. Run `node --test tests/persistence/{recovery,retry,vault}.test.mjs` in Bash or use `npm run persistence` on any platform. The REV-01 test runs seeds 1–16, both intact roots or either world body missing, then zero, one or two stopped saves at the same simulated times. The 60,000-byte cap counts UTF-8 keys and values in the deterministic test store. Require the prior bytes after each interruption, exact continuation on retry and a readable previous checkpoint after removing the repaired slot. Header damage tests extend to twelve interruptions and fresh ownership.

The original fault matrix is pinned by the digest of its ordered, normalized responses. Twelve additional ownership changes cover both sides of each save phase with a damaged older checkpoint. Retain the 16/16 assertion in `npm run soak`. The old 6,000-tick shortcut ended too early on three seeds.

Run `npm run persistence:browser` with Chrome. Set `WOB_E_CONTROL` to the original **9340d46** offline harness to repeat the historical comparison locally. Without it, the local runner prints a historical-control skip. GitHub Actions fetches that pinned public revision into a temporary directory and checks the rebuilt HTML hash before opening the control. This dependency is confined to the CI comparison. The application always runs offline.

In disposable Chrome profiles, compare six stopped IndexedDB saves for each missing body or truncated header. Count per-instance UTF-8 data and record counts separately from browser usage. After a full process restart, verify the surviving bytes and take control, then impose a one-byte DevTools origin quota on the test loopback page. Require a native quota failure and an unchanged checkpoint. Restart without the override, publish and inspect each checkpoint in isolation. A shared geography record removed from both generations still requires an independent portable export. See the [recovery guide](checkpoints.md).

E.1 runs the independent matrix in addition to the earlier E gates. When comparing versions, load the exact previous and candidate modules separately. Pass storage bytes between them. Each restored world must tick through its own engine because a generated terrain reader belongs to that module instance. The control page SHA-256 is `7e973d9cf8d2afc4d77215645a9eae3109ba46e24c70b2d5b19210c578dd0d37`.

For the seed 1 adapter probe with a missing older body and six interruptions, F05-E grew from 36,046 to 111,451 bytes. The E.1 run stayed between 36,113 and 36,171 bytes. For a 288 × 288 map with 65 changed chunks, 100 rotations retained 37,916 bytes in 12 records. The peak increased from 54,019 to 54,106 bytes with staging ownership metadata. No rotation rewrote unchanged terrain. The 172,237-byte offline demonstration remains separate from the 191,422-byte Classic game.

### F05-E.2 · Checkpoint cleanup recovery

Use Node 24 from the candidate root. Put a trusted, clean checkout of E.1 at `../e1-base` pinned to `e9d3d4fc27504ec897e8e5620ad99cd70acb6524`. The paired profile checks the old vault digest before importing the checkout. Run the full suites above as well.

```sh
node tests/persistence/rotation.mjs
WOB_ROTATION_SAMPLES=1 node --test tests/persistence/transfers.test.mjs
node --test tests/persistence/cleanup.test.mjs tests/persistence/pressure.test.mjs
node --expose-gc tools/persistence/cleanup-profile.mjs ../e1-base
(cd ../e1-base && node tools/persistence/build.mjs ../e1.html)
WOB_E1_CONTROL=../e1.html WOB_E_CONTROL=../e.html npm run persistence:browser
```

The three new test files also run under `npm run check`. The historical failure is reproduced only on E.1. Copy the two A-stage fixtures `rotation.mjs` and `e1-control.json` into a disposable E.1 test tree under `tests/persistence/`, then run `node tests/persistence/rotation.mjs --reference` there. Expect 16 healthy requests and 48 quota failures at 60,000 logical bytes. On the candidate all 64 must verify tick 203 on the first user request. A quiet save after the 32nd early handoff must leave zero unused records. The four 256-transfer runs compare every restored world and ordered effects. Mixed edits are bounded by the unique records displaced in the most recent rotation.

The profile passes only strings between the two versions. It tests pending stages, deferred cleanup and equal-tick saves with shared edits in both directions. After warmup it alternates the engines over six pairs per fixture and condition. Reads and puts count logical UTF-8 key and value bytes. The maximum two-millisecond heartbeat gap includes scheduling noise. Decoder calls are counted separately in an untimed test module. An ordinary save requires one decode. Recovery of displaced records requires two additional validations. Review synchronous gaps of 100 ms or more independently of the simulation median gate.

The browser runner requires the E control above as `../e.html` and SHA-256 `d732002b962a0e908558a7efb3f82f0c5db7c37d8f690f4b022f7dda9b50a898` for rebuilt E.1. CI retrieves both exact controls automatically. Local runs missing a control report the gap. Two isolated tabs share each test instance. Compare publication boundaries, committed rows after process restart, independent root restores and 32 transfers. A one-byte origin override must produce a real refusal with a usable live export. The separate common-cap experiment checks ten limits from 24 KiB to 1 MiB above reported clean usage, each on a fresh loopback origin shared across three disposable profiles. It reports whether clean E.1 and deferred E.2 both succeed while deferred E.1 fails. If both E.1 controls succeed, E.2 must also save. An overlapping allocation threshold leaves that physical comparison unverified. Use the adapter matrix for exact byte boundaries.

## F05-F · Frontier

Use Node 24. Run the new commands independently from the repository root.

```sh
npm run test:large-host
npm run test:large-browser
npm run profile:large-host
npm run replay:large-host
node tests/large/profile.mjs ../loopback.json
```

The browser runner expects Google Chrome or CHROME_BIN. It launches isolated desktop and mobile-sized profiles and operates the normal page. Its server advances fixed ticks between input samples for reproducibility. It compares both heroes, NPCs, clocks, political state and local effects to a separate E.2 engine instance. The test deliberately loses both resolving responses, restores the friend first, reloads the guest, restarts from disk and swaps browser sizes. JPEG log fragments contain the game viewport only. No physical device is simulated by those network tests.

The four replay workers run seeds 25–40 for 1,200 ticks per assignment. They compare every commit, poll every five ticks, mix identity and gzip round trips, and replace the world with a decoded copy every 100 ticks. The arena fixture begins with a real trial and continues through its outcome. Use `node tests/large/layouts.mjs` to run all assignments serially. F-T01 through F-T12 also use synthetic fixtures for relocations, wounded bosses, disconnected terrain, roster limits and unavailable storage. The reference controls, actual packet sample and test names distinguish these from natural play.

The profile uses real loopback HTTP and a manual simulation clock. Inspect paired response bytes separately from requests and estimated headers. The mixed rate is normalized to 10 paired polls per second. Active-loop delay excludes synchronous fixture creation. Cold frame time starts at join and excludes loading the HTML. The 12-hero stress test samples retained memory, verifies generation count and reopens the last checkpoint. Test process death at six stages on Linux. A process kill does not reproduce power loss.

The existing workflow invokes the new suites through check, browser and background. Keep the E.2 checks above, including the four pinned historical checkouts and quota calibration. Windows still verifies the Classic executable and Node 22 compatibility path. The new host targets Node 24. See [the wire example](coop-3.json) and [rollback](hosting.md#operator-recovery).

## F05-F.1 · Multiplayer input integrity

Use the Frontier commands above on Node 24. The repairs affect the experimental host and its served page. Leave the original F05-F parent at `e9bbc7b4873db627aca7c125844feb8ad81d4660` for comparison. No save conversion is needed.

### Quick retest

1. With both players connected, follow the northern road in Basin to X=64. Challenge the ruler. Starting on (2, 4), select (6, 4). The fighter should move east. Check that holding right from the same starting save has the same result. Repeat from Y=64. World position stays fixed during the trial.
2. Use a compatible save with an empty active slot. Its number key should leave the connection and current movement alone. Press B for a ready Burst. Verify one acknowledgement and one local effect. Try a ready skill, then its shortcut during cooldown.
3. Reload during a trial. Check the displayed position and aim again. On return to the world the previous arena destination must be gone.

### Automated controls

Run `npm run test:large-host`. The natural approaches in `tests/large/trial-route.mjs` enter Basin via its gate. For the vertical approach walk east to X=17, south to Y=53, west to X=16 and south again. Both routes save at 63, 64 and 68. Independent engine controls receive the requested action directly. The first four fighter X positions should be 3, 3, 4, 4. Additional controlled tests place the hero at an existing distant pass, arrange both crown roles and advance a trial to its last tick. They also check letterboxing, transitions, input expiry, reconnection and terrain failure. A simulated page probes queue state and cooldown boundaries.

Run `npm run test:large-browser` with Chrome. The original tick-674 recovery trial runs first. The additional driver opens independent profiles at 1360 × 940 and 390 × 844. It checks both seat assignments at 63 and 64 on both axes, with additional zoom checks. The browser receives mouse, emulated touch and keyboard events. Look for `F1_MOVE` pairs with matching four-tick paths, `F1_SLOT` summaries and `F1_COMPLETE`. The host drives fixed ticks. Use real devices separately for physical network and touch testing.

Run `npm run replay:large-host` for the four historical layouts. Each `F1_PARITY` line verifies a group of 32 rows against F05-F run 51563710223. The digest covers ordered JSON including seed, seat assignment, checkpoint hash and all counters. The original replay used directions. The goal tests above exercise the additional input path.

## F05-G · Playable geography

Use Node 24 from a fresh checkout. No dependency installation is required. [Standard](standard.md) documents the sample route, two invitations, save boundaries and rollback. For the pinned prior engines, use the refs and paths in [.github/workflows/test.yml](../.github/workflows/test.yml).

| Command | Required observation |
| --- | --- |
| `node build.mjs --check` and `npm run check` | Exact Classic bytes, historical suites, then the rebuilt Standard suite including the 500 KiB check |
| `npm run test:standard` | Repeat just the new checks. Require 72 G2_START rows, 84 G3_BOUNDS frames, three G4_ROUTE rows, four interrupted scenarios and a G6_ROOM reunion |
| `npm run browser:standard` | Desktop and phone-sized Chrome, offline play, two copies before and after process restart, fallback, Sun Spire import, two independent browser profiles, dropped reply and disk restart |
| `npm run browser` | Includes Standard, Classic, hosted Frontier, F.1 controls and historical IndexedDB quota experiments |
| `npm run test:simulation` and `npm run terrain` | Combat, autonomous play, succession, long simulation, terrain and navigation |
| `node tests/civilizations.mjs observed.json` then `cmp docs/civilizations.json observed.json` | Exact 48-world record |
| `npm run civ:extended`, `npm run profile`, `npm run background` | Migration, matched-roster comparison, old room profile and 128 frozen paired replays |
| `npm run profile:standard` | Three seeds per solo roster and size, paired loopback HTTP with 10/25/100 ms p95/p99/deadline budgets |
| `node --expose-gc tests/large/retention.mjs --standard` | Extended check outside routine CI. Two thousand disk rotations, two seats reconnecting, bounded queues and exact restart |
| `./desktop/verify-editions.ps1` after building both files | On a disposable Windows account, extract each edition twice and compare every file after each launch |

Run the browser and performance commands separately. Retain failed attempts. Browser frame measurements time the requestAnimationFrame callbacks, including light frames. They exclude display scanout. Solo profile samples are in milliseconds. Combat samples contain visible effects. Save measures a verified in-memory writer. Two-seat processing sums synchronous capture, request handling and the shared step. The client view and request headers are measured separately. The paired rate uses a 10 Hz model. These are synthetic loads, independent of physical LAN latency.

Recreate the portable seed-1 example at an unused path with `node --input-type=module -e "import {visit} from './tests/standard/spire.mjs'; await visit('Sun-Spire-3073.wob.json')"`. The generator checks the original digest and compares the last ten tiles with and without attack input. Import it from the title screen and choose Sun Spire in the atlas. The recorded traveller is returning from North Pass.
