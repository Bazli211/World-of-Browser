# Verification · World of Browser 0.4

Run with Node.js 24 from the repository root. No npm install is required.

| Command | Scope | Local result |
| --- | --- | --- |
| `npm run check` | Regenerate HTML in memory, compare exactly and run engine, UI, migration, pack, arena, economy, pet and server tests | 67 passed, zero failed, one LAN interface skip locally. Check the CI logs for the private IPv4 run |
| `npm run matchups` | Eight starting builds across the same 16 seeds | 128 of 128 reached a title |
| `npm run balance` | Two policies, two camps, two races, four elements, 16 seeds | 512 of 512 reached level 3 |
| `npm run succession` | Start with an incumbent human ruler and let the former player challenge them | 16 of 16 displaced the ruler by tick 1,136 |
| `npm run exploration` | Eight synthetic regions arranged as a chain and branches, 60,000 ticks each | All three autonomous heroes explored every region in each topology, with 1,200 checked restores |
| `node tests/soak.mjs 60000` | Two regions and 100 in-game days per seed | 960,000 ticks, 9,600 checked restores and 16 of 16 former heroes crowned |
| `npm run duels` | Level 24 builds, all base race and element pairs, four timing offsets and both title roles | 1,536 resolved before timeout, 354 mid-trial replays matched |
| `npm run pack` | Validate and embed the bundled pack on a fresh Vale | Two regions, 28 creatures |
| `npm run browser` | Real Chrome at 1366 × 768 and 390 × 844, then two hosted browser sessions and a fresh guest profile | See the Actions run for the tested commit |
| `./desktop/build.ps1` | Build Windows launcher | The Windows job extracts and compares the embedded HTML, then runs the headless Chrome checks |

The long run recorded 21,309 former-hero kills. The new hero stayed idle at level 1. First titles occurred 15.3–65.7 simulated seconds into each world. The largest observed save was 20,095 JSON characters. These are deterministic scenarios with a small roster.

## Release checks

The standalone HTML measures 160,170 bytes (156.4 KiB), up from 135,595 bytes in the previous build. The additional 24,575 bytes cover registry data and validation, combat, the responsive tree and hotbar, and rendering. It remains below 204,800 bytes and has no runtime network dependency.

[The F02 fixture](../tests/fixtures/f03-legacy-v2.json) was captured from `b3b85a6` with Ember Reach, Moonrise, spent ranks in legacy training, a ruler and a sleeping hero. Tests compare the entire world with only the expected empty state added, then spend a point and restore twice. The original v1 fixture remains in the suite. [Combat checks](../tests/combat.test.mjs) exercise every affinity, field limits, defensive timing, autonomous use and reclamation. [Room tests](../tests/host.test.mjs) cover retries, forged actions, failed prerequisites, guest casting and persisted cooldowns.

Test a candidate on a CI branch before advancing main. Review both jobs on the same commit, including private IPv4 checks. A successful runner with a skipped LAN check does not establish LAN coverage. Chrome tests exercise the skill graph, a locked slot, active and passive equipment, key and touch-sized button controls, cooldowns, a resume, Moonrise and a crown trial. Windows compares the actual extracted HTML with the checked-in file and reruns Chrome. See the [workflow runs](https://github.com/Bazli211/World-of-Browser/actions/workflows/test.yml) for per-commit evidence.

## Late-game trials

Three equal-budget builds pair Fury with Keen Edge, Ward with Iron Skin, and Fury with Quickening. Each receives 23 points, full weapon training and the same starting mastery. Every distinct pair faces all 8 × 8 race and element combinations. Each pair swaps the title and challenger roles at four clock offsets. Sampled duels are saved at age nine and replayed to a matching world.

| Measurement | Wins in 1,536 duels |
| --- | --- |
| Keen Edge / Iron Skin / Quickening | 497 / 595 / 444 |
| Fire / Water / Earth / Air | 431 / 390 / 364 / 351 |
| Human / Demon | 724 / 812 |
| Incumbent / challenger | 749 / 787 |

The test flags a race or title role outside 44–56%, a build outside 24–42%, an element outside 17–33% or any timeout. These are regression thresholds for scripted fights. The initial pass favored Demons 934 to 602. Letting ranged bots retreat, using the full burst radius and tuning arena-only bonuses reduced the gap. Ward remains the strongest of these three policies. Human play, pack matchups and network latency need separate playtesting.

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
| 1 | 0.026 | 0.060 | 0.425 | 2.046 | 14,775 |
| 2 | 0.020 | 0.069 | 0.843 | 3.031 | 18,169 |

Distant actors run at reduced frequency and can move between regions. These timings are specific to this sample. This test excludes canvas work, frame rate, disk writes and network latency.

## Eight-region comparison

The current `npm run background` sample across three worlds took 33,000 ticks. It recorded 1,238 kills and 289 trips. Median tick time was 0.01525 ms and p95 was 0.02789 ms. Results depend on CPU scheduling and are not a frame-rate guarantee.

On the seed 2026 network, Sora, Liora and Vex each reached all eight regions on both layouts. Each layout ran for 60,000 ticks and reloaded 600 times. The largest save measured 39,375 bytes. These synthetic regions reuse terrain under different IDs. They test routing and persistence across map connections.

## Hands-on checks still useful

1. Export a personal v0.1 world. Import it, add Ember Reach, switch controllers across regions and reclaim a roaming character.
2. Try a phone with touch input. Check the HUD and scrolling on both maps. Enter a crown fight and try to dodge.
3. Run the Windows launcher from the Windows artifact and confirm saves survive reopening.
4. Test invitations and reconnection on separate devices on a trusted network with TLS configured.
