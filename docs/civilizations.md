# Civilization evidence · F04.2

[Reproduction](verification.md) · [48 seed rows](civilizations.json) · [Previous observations](https://github.com/Bazli211/World-of-Browser/blob/b77bdacbe057774e45246cea8ce9d38b62bcc998/docs/civilizations.md)

Vale and Ember Reach, seeds 1–24 each, 60,000 empty steps per world. All 48 filled both thrones, commissioned two captains and retained a settlement. All idle heroes stayed at level one. The observer reconciled 4,800 daily accounts and restored 9,600 snapshots. The original 32 cases fell from 6,891 ordinary bouts in 0.5.0 to 1,192. Across all 48, ordinary bouts changed from 1,770 in 0.5.1 to 1,776.

| Observation | Count | Worlds |
| --- | ---: | ---: |
| open | 2,891 | 48 |
| eligible | 1,939 | 48 |
| proposed | 1,757 | 48 |
| selected | 1,497 | 48 |
| superseded | 368 | 48 |
| refuse | 1,372 | 48 |
| defect | 17 | 17 |
| refuge | 0 | 0 |
| pledges | 0 | 0 |
| commission | 96 | 48 |
| alliance | 46 | 19 |
| war | 351 | 48 |
| capture | 30 | 26 |
| hold | 227 | 47 |
| peace | 75 | 35 |
| pending | 19 | 19 |
| returns | 4 | 4 |
| recaptured | 4 | 4 |
| petition | 166 | 43 |
| rise | 74 | 30 |
| repel | 48 | 26 |
| revolt | 24 | 17 |
| ordinary | 1,776 | 48 |

**Offers.** Open counts faction-days able to consider paid recruitment. Eligible counts individual target opportunities, potentially several per day. Only one target reaches proposal per faction-day. Of 1,757 proposals, 260 lost before local selection and 108 selected offers never executed. Those 368 are superseded. The remaining 1,389 produced 1,372 refusals and **17 acceptances in 17 worlds**. Each acceptance is logged once as a defection. Refuge, player pledges and commissions are separate. The 0.5.1 cohort also had 17 paid transfers. Prior logs lacked the opportunity denominators, so a change in acceptance propensity cannot be inferred. No thresholds were tuned.

**Campaigns.** 332 resolved plus 19 in progress. Returns count any later capture after loss. Recaptured requires the original site, counting each outstanding loss once. The counts coincide here. Two trials were still fighting at cutoff. The other 72 produced a verdict.

**Bounds.** Fresh save peak 26,421 bytes, political peak 4,782. In the eight-region, 12-hero, 26-faction workload the largest save reached 80,825 bytes including 11,324 political bytes. Both branched and linear worlds restored across 110 rotating checkpoints.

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

## Matched engine measurements

Node 24.24.0, alternating order after warm-up, two regions, five seeds × 120 batches × 100 steps. Values in milliseconds. Batch columns measure per-step batch averages. Daily and ordinary columns measure single ticks. Rendering excluded.

| Engine | Batch median | p95 | p99 | Ordinary p95 | Day p95 | Reload p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.4.1 (three heroes) | 0.00703 | 0.01400 | 0.03080 | 0.01928 | 0.02042 | 0.66001 |
| 0.4.1 (five) | 0.00977 | 0.01662 | 0.02042 | 0.02478 | 0.02343 | 0.53690 |
| 0.5.0 | 0.01077 | 0.01771 | 0.02294 | 0.02704 | 0.17304 | 0.84206 |
| 0.5.1 | 0.01059 | 0.01683 | 0.02160 | 0.02671 | 0.14502 | 0.81039 |
| F04.2 | 0.01053 | 0.01660 | 0.02033 | 0.02638 | 0.15253 | 0.78561 |

Timings depend on load. Thresholds are 1 ms ordinary p95 and 5 ms daily p95. The two-seat HTTP fixture measured 43,530 raw or 9,630 gzip bytes per pair of snapshots at tick 12,000. At 95 ms per pair that is about 101,369 compressed payload bytes/s excluding headers and latency. Physical LAN remains unverified.
