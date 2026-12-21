# Living Civilizations · WOB-F04 evidence

## A captain returns to challenge the recruiter

In a fresh Vale, Liora recruited Neri. The two exchanged the Human crown through ordinary trials. When Liora's campaign against the Demon stronghold failed, Neri petitioned, mobilized and won the crown in a 53-tick civil trial. These entries come from the [recorded run](civilizations.json). The excerpt leaves out most routine crown exchanges. No player issued a command.

| Tick | Seed 10 · Vale · days 2–28 |
| --- | --- |
| 1200 | Human — Liora commissioned Neri |
| 1200 | Demon — Vex commissioned Ari |
| 1800 | Demon · The Vale — Ari founded an outpost through local service |
| 1800 | Human — Liora allied with Demon after cooperation |
| 3000 | Demon · The Vale — Vex expanded to Village after good harvests |
| 4800 | Human — Interests diverged from Demon · one day of peace |
| 4800 | Demon · The Vale — Vex expanded to Stronghold after good harvests |
| 6000 | Human · The Vale — Liora contested the frontier with Demon |
| 13200 | Human · The Vale — Liora declared war on Demon over a disputed site |
| 14092 | Human — Liora defeated Neri and took the crown |
| 14400 | Human · The Vale — Demon held off Liora with a stronger defense |
| 15000 | Human — Neri petitioned Liora · defeat 74 |
| 15600 | Human — Neri rallied against Liora · grievance 69 |
| 16200 | Human — Neri challenged Liora with 1 on the rebel side |
| 16253 | Human — Neri overthrew Liora in a trial |

Reproduce with Node 24 and `node tests/civilizations.mjs observed.json`. The observer calls `createWorld(10,'Idle',0,2)` for this seed and advances only `tick(w,{})`. The test collects records outside the game as they occur. The engine keeps only the most recent 64. The political close at tick 600 summarizes the first completed day.

## Natural evidence

Each row below is 60,000 ticks. V is the Vale alone. E adds Ember Reach once at setup. Each seed uses race modulo 2 and element modulo 4. All 32 idle leads ended at level one with zero kills. Every world had both base crowns, both commissions, an operating settlement and hunting during the final day. All had at least one captain win a contested succession. No playable hero had to retire. The separate observer-faction test removes the lead from both competing factions. In both runs, the frontier developed into a stronghold and the two factions became rivals.

Across 32 worlds there were 229 declarations, 36 captures, 146 defenses, 43 unresolved settlements by peace and four live campaigns at the cutoff. All 37 shortage episodes recovered. All 16 two-region runs saw one faction govern both regions. Nine resolved a campaign in Ember Reach and six worlds across both groups saw a previously defeated faction regain territory. Of 39 civil trials, seven overthrew the incumbent and 32 failed. A further 42 petitions ended in concessions. Every seed below is retained, including those with no alliances or no successful uprising. The [complete per-event counts and first observed ticks](civilizations.json) also include refusals, claims, defenses, formation and construction.

### Diplomacy and territory

The alliance column counts newly signed bilateral treaties. Peace counts draws and negotiated endings separately from victories. Open counts live wars at day 100. Claims are outstanding objectives. Aid counts successful transfers.

| Seed | Alliances | Expired | Aid | Wars | Captures | Holds | Peace | Claims | Open |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| V1 | 0 | 0 | 0 | 10 | 1 | 6 | 3 | 0 | 0 |
| V2 | 1 | 1 | 1 | 7 | 1 | 6 | 0 | 1 | 0 |
| V3 | 1 | 1 | 1 | 7 | 0 | 7 | 0 | 0 | 0 |
| V4 | 0 | 0 | 1 | 8 | 0 | 6 | 2 | 0 | 0 |
| V5 | 0 | 0 | 0 | 8 | 3 | 4 | 0 | 1 | 1 |
| V6 | 0 | 0 | 3 | 8 | 1 | 7 | 0 | 1 | 0 |
| V7 | 1 | 1 | 3 | 7 | 0 | 7 | 0 | 0 | 0 |
| V8 | 0 | 0 | 0 | 8 | 1 | 7 | 0 | 1 | 0 |
| V9 | 0 | 0 | 1 | 10 | 1 | 7 | 2 | 1 | 0 |
| V10 | 1 | 1 | 1 | 7 | 1 | 5 | 1 | 1 | 0 |
| V11 | 0 | 0 | 1 | 9 | 1 | 5 | 3 | 1 | 0 |
| V12 | 0 | 0 | 0 | 8 | 1 | 5 | 1 | 1 | 1 |
| V13 | 0 | 0 | 0 | 8 | 3 | 4 | 1 | 0 | 0 |
| V14 | 0 | 0 | 1 | 8 | 1 | 6 | 1 | 1 | 0 |
| V15 | 0 | 0 | 1 | 8 | 2 | 6 | 0 | 1 | 0 |
| V16 | 0 | 0 | 1 | 9 | 2 | 5 | 2 | 0 | 0 |
| E1 | 0 | 0 | 0 | 8 | 0 | 6 | 2 | 0 | 0 |
| E2 | 1 | 1 | 0 | 6 | 0 | 5 | 1 | 0 | 0 |
| E3 | 0 | 0 | 0 | 5 | 2 | 0 | 3 | 1 | 0 |
| E4 | 0 | 0 | 0 | 5 | 0 | 5 | 0 | 1 | 0 |
| E5 | 0 | 0 | 0 | 6 | 2 | 3 | 1 | 1 | 0 |
| E6 | 5 | 5 | 1 | 4 | 1 | 3 | 0 | 1 | 0 |
| E7 | 0 | 0 | 0 | 7 | 0 | 3 | 4 | 1 | 0 |
| E8 | 0 | 0 | 0 | 5 | 2 | 1 | 2 | 1 | 0 |
| E9 | 0 | 0 | 0 | 8 | 1 | 3 | 4 | 1 | 0 |
| E10 | 1 | 1 | 0 | 7 | 2 | 4 | 1 | 0 | 0 |
| E11 | 0 | 0 | 0 | 8 | 0 | 4 | 4 | 0 | 0 |
| E12 | 1 | 1 | 0 | 7 | 2 | 3 | 1 | 1 | 1 |
| E13 | 1 | 1 | 1 | 8 | 2 | 3 | 2 | 2 | 1 |
| E14 | 0 | 0 | 0 | 5 | 0 | 5 | 0 | 1 | 0 |
| E15 | 0 | 0 | 0 | 2 | 1 | 1 | 0 | 1 | 0 |
| E16 | 0 | 0 | 0 | 8 | 2 | 4 | 2 | 0 | 0 |

### Survival and succession

Moves count defections. Short and Fed count shortage and recovery transitions. Won and Lost refer to the claimant in a civil trial. Reigns counts contested successions, including civil victories. The final two columns count days of shared ownership of both regions and campaigns concluded away from the player's camera.

| Seed | Moves | Short | Fed | Petitions | Conceded | Won | Lost | Reigns | Both | Away |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| V1 | 1 | 4 | 4 | 5 | 3 | 0 | 2 | 75 | 0 | 0 |
| V2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 51 | 0 | 0 |
| V3 | 2 | 0 | 0 | 3 | 2 | 0 | 1 | 92 | 0 | 0 |
| V4 | 3 | 2 | 2 | 4 | 2 | 0 | 2 | 38 | 0 | 0 |
| V5 | 2 | 2 | 2 | 2 | 0 | 0 | 2 | 97 | 0 | 0 |
| V6 | 1 | 1 | 1 | 1 | 1 | 0 | 0 | 90 | 0 | 0 |
| V7 | 1 | 0 | 0 | 3 | 2 | 1 | 0 | 85 | 0 | 0 |
| V8 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 76 | 0 | 0 |
| V9 | 1 | 3 | 3 | 0 | 0 | 0 | 0 | 76 | 0 | 0 |
| V10 | 1 | 1 | 1 | 4 | 1 | 1 | 2 | 105 | 0 | 0 |
| V11 | 1 | 5 | 5 | 6 | 2 | 0 | 4 | 46 | 0 | 0 |
| V12 | 1 | 2 | 2 | 8 | 5 | 1 | 2 | 54 | 0 | 0 |
| V13 | 3 | 2 | 2 | 8 | 3 | 2 | 3 | 108 | 0 | 0 |
| V14 | 1 | 1 | 1 | 1 | 1 | 0 | 0 | 55 | 0 | 0 |
| V15 | 2 | 1 | 1 | 6 | 4 | 0 | 2 | 80 | 0 | 0 |
| V16 | 1 | 3 | 3 | 2 | 0 | 0 | 2 | 93 | 0 | 0 |
| E1 | 1 | 0 | 0 | 4 | 4 | 0 | 0 | 85 | 97 | 0 |
| E2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 87 | 96 | 0 |
| E3 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 82 | 78 | 2 |
| E4 | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 33 | 96 | 0 |
| E5 | 1 | 1 | 1 | 1 | 1 | 0 | 0 | 99 | 88 | 1 |
| E6 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 74 | 42 | 4 |
| E7 | 0 | 0 | 0 | 8 | 5 | 0 | 3 | 75 | 97 | 0 |
| E8 | 1 | 1 | 1 | 1 | 1 | 0 | 0 | 78 | 77 | 3 |
| E9 | 1 | 0 | 0 | 3 | 1 | 0 | 2 | 73 | 92 | 0 |
| E10 | 1 | 1 | 1 | 1 | 0 | 0 | 1 | 69 | 87 | 1 |
| E11 | 1 | 0 | 0 | 2 | 1 | 0 | 1 | 56 | 97 | 0 |
| E12 | 1 | 2 | 2 | 1 | 0 | 1 | 0 | 37 | 76 | 2 |
| E13 | 1 | 1 | 1 | 2 | 1 | 1 | 0 | 97 | 74 | 2 |
| E14 | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 89 | 97 | 0 |
| E15 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 56 | 81 | 2 |
| E16 | 1 | 1 | 1 | 3 | 2 | 0 | 1 | 66 | 76 | 1 |

### Deadlines, saves and replay

* The latest checked save in every natural run was tick 60,000. The suite reconciled 3,200 daily ledgers and decoded 640 periodic saves. It also compared ordered trace totals against the in-game counts and final ring. No emergency repair or snapshot rollback was needed.
* Four campaigns were in progress at the cutoff (V5, V12, E12, E13). Each had a five-day limit, 3,000 ticks. The longest observed civil age at a daily sample was 1,800 ticks. No civil proceedings remained open. Claims can persist while serviced. Ordinary trials and dormant members do not create permanent new factions.
* Full-state replay for 1,200 ticks starts on either side of tick 600 and at campaign, civil arena, impending defection and protection boundaries. See `replays` in the JSON for the natural fork ticks. Separate fixtures exercise the tick before capture, the last protected tick, stalled preparations, supply, conflicting targets and an in-progress global pact.
* A pinned 0.4.1 engine generated 16 two-region saves. All 16 preserved the complete prior world except the version and new politics section. Five had active pacts, two travel in progress, two live trials and all 16 occupied thrones. Every former hero governed and fought. Dormant heroes were unchanged in 16/16. Thirteen worlds developed pack rulers and five founded the synthetic faction. The established former rulers stayed loyal in all 16. In a separate early retirement from seed 7, Sky left the Demon side at tick 25,800. Reclaim preserved the new allegiance and all accrued history.
* Controlled tests exercise vacancy and abdication, 899/900 ticks of human protection, mobile and desktop controls, damaged slots and earlier formats. Two server profiles read the same normalized timeline at a real petition in seed 1. The server then persists, restarts and advances 1,800 more ticks against a direct reference run.

## What changed after measurement

1. All eight initial 32-day pilots (seeds 1–4 in each layout) accumulated at least 89 food. In the first campaign pilot no side went short. Keeping six protected food and charging half of excess opening stock, rounded up, made siege supply consequential without touching personal income. Spoilage is a paid public cost in the ledger.
2. In the next full pilot only Vale seed 3 formed an alliance. The other 15 missed cooperation by alliance. All 16 Vale seeds missed capture, and none of the 32 runs saw a recapture. Full local service regularly tied at three credits. The final rule limits effective campaign service to half of local influence rounded up, preserving gathering. The alliance threshold fell from 30 to 20. The landless claim preference moved from 9 to 11 food. Willing partners must still both accept and may split on review.
3. A final review tied the declaration to the exact serviced region. A dispute elsewhere against the same opponent can no longer justify attacking a quiet site. The published tables include this fix. Controlled starvation covers downgrades and abandonment. Neither occurred spontaneously in these 32 runs. The idle cohorts never bought personal pacts or introduced pack-only pledges. Those checks run separately.
4. The fixed combat data, combat actions, skill costs, duel rules and creature budgets are unchanged. The longer two-region regression recorded 19,833 former-hero kills against 21,309 previously. Two new hunters compete for the same prey, take contracts and cause different routes and crown schedules. All 16 former heroes still became rulers. The isolated arena and full-world duel results reproduce the prior numbers.

## Runtime and storage

Local Node 24.24.0, alternating order, five warmed runs per group. Each measured 12,000 ticks after 2,400 warmup ticks. The matched baseline adds two real roaming heroes using the original handoff system. They have the same roster size as the candidate with two captains, but different individual paths. Timings are in milliseconds. The batch columns divide each block of 100 steps by 100. Reload includes JSON encoding and checked decoding. The boundary columns time the entire individual tick, including any politics.

| Two regions | Batch median / p95 | Ordinary p95 | Day median / p95 / worst | Reload median / p95 |
| --- | --- | --- | --- | --- |
| 0.4.1, three heroes | 0.01092 / 0.02383 | 0.02902 | 0.01100 / 0.02553 / 0.10535 | 0.52727 / 1.09850 |
| 0.4.1, five heroes | 0.01536 / 0.02701 | 0.04051 | 0.01634 / 0.04041 / 0.21042 | 0.61737 / 1.15150 |
| 0.5.0, five heroes | 0.01717 / 0.03122 | 0.04385 | 0.12405 / 0.29394 / 0.69292 | 0.91012 / 1.48249 |

The median rose 11.8% at a matched roster, inside the 25% target. Adding two roaming heroes on the old engine alone cost 40.7%. The combined median increase from three heroes was 57.2%. The older foreground profile (a different roster) measured 0.014 / 0.029 ms per tick in two regions versus 0.021 / 0.052. The eight-region background sample moved from 0.01617 / 0.02995 to 0.03390 / 0.12809 with the additional actors. These short wall-clock samples vary with machine load. The matched run isolates the largest source of added work.

* The uncompressed standalone file went from 162,044 to 198,635 bytes (194.0 KiB), leaving 6,165 bytes under the hard cap. Steps 1–7 measured 167,437, 174,949, 178,607, 184,921, 190,129, 196,939 and 198,635 bytes. The final build is 1,591 bytes over the planning target following the last validation and cross-site checks. The launcher verifies the extracted file hash.
* Natural cohorts peaked at 3,917 political bytes, 4,498 bytes for the pair of captains and 26,178 bytes for a snapshot. These maxima need not coincide. The two-region legacy soak peaked at 29,907 characters. With 26 factions, 12 heroes and eight regions, 600,000 branching ticks reached 79,799 units and bytes, including a political peak of 9,548. The 60,000-tick chain reached 77,348 units and bytes and 9,450 political bytes. Across both layouts 110 slot rotations reloaded successfully. The stress scenarios test capacity. No campaign occurred on the maximum branching layout.
* Two hosted seats at tick 12,000, seed 7, grew from 14,890 to 24,954 bytes per snapshot (+10,064). Politics used 3,818 and captains 4,119. At zero network latency with the existing 95 ms delay, the two clients together would receive up to 313,474 versus 525,348 JSON bytes/s before headers. These estimates exclude latency and transport overhead. Host/guest median checked decode went from 0.325/0.286 to 0.596/0.590 ms. Candidate p95 was 0.992/4.215 ms, including an outlier on the guest.
* Browser storage is path-dependent and quota-limited. The engine rejects oversized imports, before or after conversion, and large static content loads that would consume the reserve. The tests cover realistic maximum rosters and malformed inputs. They do not exhaust every possible combination of custom content, browser quota, network conditions and device.

## Scope still open

No real phone, cross-device LAN, signing or interactive Windows installation test is included. Browser smoke tests use Chrome with desktop and mobile-sized viewports. The civilization model uses one settlement per existing region, bounded household counts and short campaign records. It has no off-session catch-up, army entities, political scripts in packs or permanent rebel factions. Politics pauses in local menus and keeps running while a hosted seat is connected.
