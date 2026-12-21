# Verification · World of Browser 0.3

Run with Node.js 24 from the repository root. No npm install is required.

| Command | Scope | Local result |
| --- | --- | --- |
| `npm run check` | Regenerate HTML in memory, compare exactly and run engine, UI, migration, pack, arena, economy, pet and server tests | 54 passed, including the original 17 cases and five boundary regressions |
| `npm run matchups` | Eight starting builds across the same 16 seeds | 128 of 128 reached a title |
| `npm run balance` | Two policies, two camps, two races, four elements, 16 seeds | 512 of 512 reached level 3 |
| `npm run succession` | Start with an incumbent human ruler and let the former player challenge them | 16 of 16 displaced the ruler by tick 1,605 |
| `npm run exploration` | Eight synthetic regions arranged as a chain and branches, 60,000 ticks each | All three autonomous heroes explored every region in each topology, with 1,200 checked restores |
| `node tests/soak.mjs 60000` | Two regions and 100 in-game days per seed | 960,000 ticks, 9,600 checked restores and 16 of 16 former heroes crowned |
| `npm run pack` | Validate and embed the bundled pack on a fresh Vale | Two regions, 28 creatures |
| `npm run browser` | Real Chrome at 1366 × 768 and 390 × 844, then two hosted browser sessions and a fresh guest profile | See the Actions run for the tested commit |
| `./desktop/build.ps1` | Build Windows launcher | The Windows job extracts and compares the embedded HTML, then runs the headless Chrome checks |

The long run recorded 15,986 former-hero kills. The new hero stayed idle at level 1. First titles occurred 15.2–35.7 simulated seconds into each world. The largest observed save was 17,256 JSON characters. These are deterministic scenarios with a small roster.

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
| 1 | 0.010 | 0.022 | 0.257 | 0.650 | 12,483 |
| 2 | 0.010 | 0.021 | 0.536 | 1.002 | 15,877 |

Distant actors run at reduced frequency and can move between regions. These timings are specific to this sample. This test excludes canvas work, frame rate, disk writes and network latency.

## Eight-region comparison

Run `npm run background` on the current build and the same script against the three-fix baseline `df8ded8`. Five alternating samples on one machine each simulated 33,000 ticks across the same three seeds. The median of the five per-run median tick times fell from 0.01769 to 0.01421 ms. Distant NPC kills per run rose from 893 to 1,142. Results depend on CPU scheduling and are not a frame-rate guarantee.

On the seed 2026 network, Sora, Liora and Vex each reached all eight regions on both layouts. Each layout ran for 60,000 ticks and reloaded 600 times. The largest save measured 37,750 bytes. These synthetic regions reuse terrain under different IDs. They test routing and persistence across map connections.

## Hands-on checks still useful

1. Export a personal v0.1 world. Import it, add Ember Reach, switch controllers across regions and reclaim a roaming character.
2. Try a phone with touch input. Check the HUD and scrolling on both maps. Enter a crown fight and try to dodge.
3. Run the Windows launcher from the Windows artifact and confirm saves survive reopening.
4. Test invitations and reconnection on separate devices on a trusted network with TLS configured.
