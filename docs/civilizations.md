# WOB-F04.1 · Civilization evidence for 0.5.1

Across 48 worlds ordinary NPC contests fell **82.7%**, from 10,225 to 1,770. In every world both thrones filled, both captains were commissioned, at least one captain took an occupied throne and a settlement survived to the end. All 48 idle players stayed at level 1 with zero kills.

[Reproduction steps](verification.md) · [Machine-readable observations](civilizations.json) · [Original 0.5.0 results](v0.5.0/civilizations.md) · [Decisions and migration](architecture.md)

## The fall of Liora

Liora commissioned Tala on day 3. Tala first took the crown in an ordinary trial, founded an outpost, then lost the title back to Liora. When Vex captured the site in a food crisis, Tala petitioned her former mentor. Supplies recovered the next day. The revolt went ahead. On day 27 Tala won the civil trial in 23 ticks, or 2.3 simulated seconds.

These lines come from Vale seed 21, `createWorld(21,'Idle',1,1)` followed by empty ticks. The observer selects the shortest recorded Vale sequence ending in a captain’s successful revolt, omitting routine defenses and refusals. The two final entries describe a single duel.

| Tick | Day | Recorded event |
| ---: | ---: | --- |
| 203 | 1 | Demon — Vex claimed the vacant crown |
| 252 | 1 | Human — Liora claimed the vacant crown |
| 1,200 | 3 | Human — Liora commissioned Tala |
| 1,200 | 3 | Demon — Vex commissioned Bryn |
| 1,647 | 3 | Human — Tala defeated Liora and took the crown |
| 2,400 | 5 | Human · The Vale — Tala founded an outpost through local service |
| 3,000 | 6 | Demon · The Vale — Vex contested the frontier with Human |
| 3,600 | 7 | Human · The Vale — Tala expanded to Village after good harvests |
| 4,126 | 7 | Human — Liora defeated Tala and took the crown |
| 5,400 | 10 | Human · The Vale — Liora expanded to Stronghold after good harvests |
| 7,200 | 13 | Demon · The Vale — Vex declared war on Human over a disputed site |
| 8,400 | 15 | Demon · The Vale — Human held off Vex with a stronger defense |
| 9,600 | 17 | Demon — Bryn petitioned Vex · defeat 60 |
| 10,200 | 18 | Demon — Vex settled the grievance of Bryn |
| 10,800 | 19 | Demon · The Vale — Vex contested the frontier with Human |
| 11,400 | 20 | Demon · The Vale — Vex declared war on Human over a disputed site |
| 13,800 | 24 | Human — Supplies fell short by 3 |
| 14,400 | 25 | Demon · The Vale — Vex took the site from Human through sustained pressure |
| 14,400 | 25 | Human — Tala petitioned Liora · hunger 100 |
| 15,000 | 26 | Human — Harvests restored supply |
| 15,000 | 26 | Human — Tala rallied against Liora · grievance 100 |
| 15,600 | 27 | Human — Tala challenged Liora with 1 on the rebel side |
| 15,623 | 27 | Human — Tala overthrew Liora in a trial |
| 15,623 | 27 | Human — Tala defeated Liora and took the crown |

## What changed and how to reproduce it

* In seed 2 the previous engine retained a defeat at tick 595 through six days of dormancy. The [new regression](../tests/stabilization.test.mjs) checks loyalty 63 and grievance 37 on resumption, compared with 59 and 41 previously. The loss remains in the battle record. [Upgrade cases](../tests/civ-upgrade.mjs) also import an actual dormant 0.5.0 save.
* Ticks 0, 600 and 1,200 now display days 1, 2 and 3. A 0.5.0 trial imported at tick 16,200 in seed 10 ends with Neri overthrowing Liora at 16,253, both on day 28. The revolt remains archived through tick 60,000. Events lost before import cannot be reconstructed. New worlds can follow different paths after the political changes.
* The original 32 worlds had 6,930 defense or succession records. Subtract the 39 civil results recorded under two labels to get 6,891 ordinary contests. Repeating those seeds gives 1,202, down 82.6%. We generate the additional 16 old worlds using commit `020f9a8c`. Combining both old groups gives the 10,225 comparison above.
* A pilot reset a waiting challenger’s case each time another contender fought. The unchanged long run crowned 15 of 16 former heroes. Tracking each veteran’s own last contest restored 16 of 16. The separate displacement test also passed 16 of 16, with the latest win at tick 3,837 versus 1,136 previously. The two-day interval applies to ordinary automatic rematches. A first bid, a civil trial and a player’s direct challenge still use the respective rules in the [policy](../src/civ.ts).
* The 64 recent records and up to 32 older milestones retained both commissions and every completed civil outcome in this cohort. The observer checked each entry against its original tuple. A sufficiently long history can still displace older results.

## Natural simulation

For each layout, 24 worlds ran 60,000 ticks apiece, for 2,880,000 ticks. V uses the Vale. E includes Ember Reach at creation. Race and element are the seed modulo two and four. No scripted rival, edited resources, injected action or adjusted timer enters this cohort. External observation checks counts against the event stream before records can expire. All 4,800 daily accounts reconciled and 9,600 round trips matched. Five 1,200-tick replay pairs covered a campaign, civil trial, treaty expiry, capture and defection.

| Outcome | Events | Worlds |
| --- | ---: | ---: |
| Declarations of war | 350 | 48 |
| Captures | 30 | 26 |
| Defensive holds | 225 | 47 |
| Peace agreements and draws | 76 | 35 |
| Alliances signed | 46 | 19 |
| Defections | 17 | 17 |
| Shortages and recoveries | 69 each | 30 each |
| Civil trials begun | 75 | 30 |
| Successful revolts | 24 | 17 |
| Revolts repelled | 48 | 26 |

At the cutoff, 19 campaigns and three civil trials remained open. In a separate continuation from those saves, the last civil trial ended at tick 60,019 and the last of those campaigns at 63,000. The uninterrupted and reloaded timelines matched. Four worlds saw a previously dispossessed faction capture a site. Downgrades and abandonment remain controlled-test outcomes. New commissions, refuge and changing allegiance have separate paths. No ordinary accepted invitation occurred in this fresh cohort. The sample does not establish the probability of rare events beyond these seeds.

### Per-world results

Open counts unresolved campaigns. Revolts and repelled challenges are civil outcomes. Archive is the final number of older milestones.

| World | Ordinary | Wars | Taken | Held | Peace | Open | Alliances | Defections | Trials | Revolts | Repelled | Archive |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| V1 | 40 | 10 | 0 | 5 | 5 | 0 | 0 | 0 | 4 | 1 | 3 | 21 |
| V2 | 41 | 6 | 1 | 4 | 1 | 0 | 1 | 0 | 7 | 2 | 5 | 22 |
| V3 | 21 | 8 | 1 | 7 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 5 |
| V4 | 41 | 8 | 1 | 7 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 11 |
| V5 | 37 | 7 | 2 | 4 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 8 |
| V6 | 36 | 10 | 2 | 4 | 4 | 0 | 0 | 1 | 2 | 0 | 2 | 14 |
| V7 | 42 | 7 | 1 | 4 | 2 | 0 | 1 | 1 | 2 | 0 | 1 | 10 |
| V8 | 37 | 7 | 1 | 6 | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 12 |
| V9 | 37 | 8 | 1 | 7 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 12 |
| V10 | 40 | 4 | 0 | 3 | 1 | 0 | 3 | 0 | 2 | 0 | 2 | 12 |
| V11 | 34 | 11 | 1 | 4 | 5 | 1 | 0 | 1 | 4 | 1 | 3 | 21 |
| V12 | 35 | 8 | 0 | 6 | 1 | 1 | 0 | 0 | 2 | 0 | 2 | 17 |
| V13 | 43 | 8 | 1 | 5 | 1 | 1 | 1 | 1 | 0 | 0 | 0 | 10 |
| V14 | 35 | 9 | 2 | 6 | 1 | 0 | 0 | 1 | 1 | 0 | 1 | 11 |
| V15 | 50 | 7 | 0 | 7 | 0 | 0 | 0 | 0 | 3 | 0 | 2 | 13 |
| V16 | 49 | 7 | 1 | 4 | 1 | 1 | 0 | 0 | 5 | 4 | 1 | 19 |
| V17 | 37 | 8 | 2 | 5 | 0 | 1 | 1 | 1 | 1 | 1 | 0 | 14 |
| V18 | 38 | 6 | 0 | 6 | 0 | 0 | 2 | 0 | 1 | 0 | 1 | 11 |
| V19 | 28 | 8 | 1 | 7 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 8 |
| V20 | 23 | 8 | 1 | 6 | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 5 |
| V21 | 42 | 9 | 1 | 2 | 5 | 1 | 0 | 0 | 6 | 1 | 5 | 20 |
| V22 | 22 | 9 | 1 | 7 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 6 |
| V23 | 55 | 7 | 1 | 5 | 1 | 0 | 0 | 1 | 3 | 3 | 0 | 21 |
| V24 | 40 | 6 | 0 | 5 | 0 | 1 | 2 | 0 | 3 | 1 | 2 | 11 |
| E1 | 45 | 9 | 1 | 4 | 3 | 1 | 0 | 0 | 3 | 1 | 2 | 18 |
| E2 | 43 | 8 | 0 | 5 | 2 | 1 | 0 | 0 | 1 | 0 | 1 | 12 |
| E3 | 47 | 9 | 0 | 6 | 2 | 1 | 0 | 0 | 1 | 0 | 1 | 16 |
| E4 | 29 | 8 | 0 | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 12 |
| E5 | 46 | 7 | 1 | 4 | 2 | 0 | 3 | 0 | 3 | 1 | 2 | 20 |
| E6 | 32 | 2 | 0 | 0 | 2 | 0 | 10 | 0 | 0 | 0 | 0 | 11 |
| E7 | 36 | 6 | 0 | 3 | 2 | 1 | 1 | 0 | 0 | 0 | 0 | 7 |
| E8 | 29 | 9 | 1 | 5 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 12 |
| E9 | 41 | 8 | 0 | 4 | 3 | 1 | 0 | 0 | 3 | 2 | 1 | 14 |
| E10 | 37 | 7 | 0 | 5 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 11 |
| E11 | 39 | 9 | 0 | 5 | 3 | 1 | 0 | 0 | 0 | 0 | 0 | 12 |
| E12 | 29 | 5 | 0 | 3 | 2 | 0 | 1 | 0 | 0 | 0 | 0 | 7 |
| E13 | 24 | 8 | 1 | 6 | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 6 |
| E14 | 33 | 8 | 1 | 3 | 4 | 0 | 0 | 0 | 2 | 1 | 0 | 12 |
| E15 | 37 | 7 | 1 | 6 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 9 |
| E16 | 37 | 5 | 0 | 3 | 2 | 0 | 0 | 1 | 1 | 1 | 0 | 11 |
| E17 | 37 | 8 | 0 | 4 | 3 | 1 | 0 | 0 | 0 | 0 | 0 | 8 |
| E18 | 33 | 7 | 0 | 5 | 1 | 1 | 1 | 0 | 2 | 1 | 1 | 11 |
| E19 | 31 | 4 | 1 | 1 | 2 | 0 | 2 | 0 | 2 | 0 | 2 | 13 |
| E20 | 34 | 3 | 0 | 2 | 1 | 0 | 10 | 0 | 2 | 1 | 1 | 17 |
| E21 | 42 | 8 | 0 | 6 | 1 | 1 | 0 | 0 | 3 | 1 | 2 | 15 |
| E22 | 33 | 6 | 0 | 4 | 2 | 0 | 3 | 0 | 3 | 1 | 2 | 16 |
| E23 | 38 | 7 | 1 | 2 | 4 | 0 | 0 | 0 | 1 | 0 | 1 | 13 |
| E24 | 35 | 6 | 0 | 5 | 1 | 0 | 1 | 0 | 1 | 0 | 1 | 14 |

## Compatibility and load

The [0.4.1 cohort](../tests/civ-legacy.mjs) covers 16 authentic worlds, including a dormant hero, an incumbent and previously played characters. All 16 replays matched. Four expansion rulers and four refuge outcomes appeared. Two of 24 early retirees defected and were reclaimed in the new simulation (seeds 11 and 19). The old seed 7 defector is generated under the previous rules, then imported and reclaimed. Sixteen additional 0.5.0 worlds at tick 60,000 retained every field except the explicit political upgrade and matched over 1,200 subsequent ticks each. The main save envelope stays at v3. Keep a backup for rollback.

The largest sampled fresh save was 26,247 bytes, with separate peaks of 4,608 bytes for politics and 4,202 for the additional heroes. [Stress tests](../tests/civ-stress.mjs) use 12 heroes, 26 factions and eight regions. A branching map ran 600,000 ticks and a chain 60,000. The larger observed save was 80,402 bytes, including 10,901 political bytes. Both retained working gates and all eight owned slots. All 110 rotating saves restored exactly.

## Performance and transport

Local Node 24.24.0, same machine, two regions. The [benchmark](../tests/civ-performance.mjs) alternates engine order, excludes one warmup round and records five seeds with 120 batches of 100 ticks each. Units are milliseconds. Batch figures are per-tick means within a batch. The ordinary and day columns time individual ticks. Reload includes JSON serialization, parsing and validation.

| Engine • heroes | Batch median | Batch p95 | Ordinary p95 | Day p95 | Reload median | Reload p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.4.1 • three | 0.00998 | 0.01874 | 0.02634 | 0.02283 | 0.47043 | 1.01529 |
| 0.4.1 • five | 0.01457 | 0.03090 | 0.03924 | 0.04110 | 0.57707 | 1.22048 |
| 0.5.0 • five | 0.01743 | 0.04128 | 0.04571 | 0.61532 | 0.87478 | 2.21054 |
| 0.5.1 • five | 0.01634 | 0.03533 | 0.04594 | 0.34043 | 0.82748 | 1.64368 |

The 0.5.1 median was 6.3% lower than 0.5.0 and 12.1% above the matched five-hero 0.4.1 median, inside the 25% target in this sample. Compared with the original three-hero configuration it was 63.7% higher. The worst individual daily step measured 1.203 ms on 0.5.1 versus 0.963 ms on 0.5.0. Moving from three to five heroes on 0.4.1 alone increased the median by 46.0%. Timings vary with runner load and exclude rendering. The automated timing checks require an ordinary p95 under 1 ms and a day boundary p95 under 5 ms.

* Standalone HTML fell from 198,635 to 186,085 bytes. The 204,800-byte cap leaves 18,715 bytes free. Compaction preserves the single offline file.
* At tick 12,000 in seed 7 the [two-seat HTTP test](../tests/host.test.mjs) received 43,122 combined identity bytes and 9,570 gzip bytes, a 77.8% reduction with byte-identical decompression. The previous engine sent 49,908 combined bytes in the same scenario. Changed world state accounts for some of the difference between versions.
* At zero latency and 95 ms between polls, the sample payload estimate for both seats falls from 525,348 to 100,737 bytes/s, excluding headers and transport overhead. Host and guest median JSON checks were 0.433 and 0.765 ms respectively. Compression and network time are outside the JSON timing. This is a payload estimate. Physical Wi-Fi throughput and cross-device play remain unverified.
