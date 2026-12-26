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

A new 256 game stores 16 tile numbers by ordinary slot under wob.frontier:ranges-1. The manifest discriminator and the region vector must agree. Old files retain Classic rules through every export, generation and handoff. Unsupported readers fail before treating the world as damaged. Keep a separate original export for rollback. The original Frontier demo cannot host range worlds. Standard retains the same pack, seat bindings and wob-coop-4, since the authoritative host computes movement and sends normal visible entity deltas. There is no new command. The 128 layout stays unchanged. The 1000 layout spreads the second trail and landmark slots along longer legs, without ongoing range rules.
