# F06.1 · Autonomous survival and workshop objectives

Review candidate based on F06-R1.1 at `4ea7bd552b63ee07886b9a41322cff738dc099d7`. No edition, protocol or save-format change. Existing Runescript worlds use the new policy on eligible future turns.

## What a player can observe

Start Standard with Runescript, seed 2201, Basin 256 and Rowan. Retire Rowan into autonomous play and create Sky with the other origin. Leave Sky idle. A camp receipt in Rowan’s recent memories records a purchase. The six-entry list rolls over. To watch the transition closely, use a copy of one of the portable examples produced by the story test.

| Rowan | First step toward service | In range | Three purchases | Leaves after the last purchase |
| --- | ---: | ---: | --- | ---: |
| Human | 1479 | 1509 | 1512, 2109, 5043 | 5502 |
| Demon | 1491 | 1515 | 1518, 2040, 2430 | 2449 |

These are observations for one seed. Nobody escorts the retiree or orders a purchase. Reclaiming an actor before payment cancels the uncommitted plan. Reclaiming after payment keeps the rank, remaining ore and history.

## Decisions

- Only a skipped local search signals an idle opportunity for a defensive shot. After normal spell selection, a ready autonomous hero can use one existing basic attack against a visible adjacent threat. Recheck the same target at release. A departing or dead threat cannot redirect this request to a distant creature. Normal interception, cooldowns, rewards and danger remain.
- A free, funded adventurer below the rank cap may take an ordinary step toward their origin workshop in this region. Pending spells, existing journeys, retreat thresholds, trial duties, crown crises and due departures take priority. No new trip is stored. Generated terrain uses the existing rotating navigation budget, a known connected camp within eight tiles and one local route request. A rejected or blocked opportunity leaves ordinary planning available.
- The existing service branch still decides what to buy. It rechecks funds, location and rank, spends three personal ore per success, and can complete consecutive payments on separate turns. Retreat, a gate or a fall can also lead to real camp service. Those payments do not count as deliberate returns.
- No player, bound guest, dormant character or duelist delegates control by leaving an input empty. No added goals, cooldowns, debug logs or policy toggles are saved.

## Evidence and selection

Freeze the cohorts and review thresholds in `tests/survival/cohorts.json`. The accepted control remains executable in its own checkout. Counterfactual policies in `career.mjs` run in separate Node processes. Parent and walk disable the new guard. Parent and defense disable the new detour. The break variant waits for a gap in combat before departing. The production policy uses the normal movement cadence.

On the 48 development Explorers both combined policies avoided all falls, bought deliberately and crossed a seam before returning home. Normal travel had 16 Human and 11 Demon crown participants. Waiting for a break widened this to 18 and 9 while reducing early caps from 47 to 46. Keep normal travel for confirmation. Both the fast pace and the crown gap need owner review. Crown participation in a campaign measures a different outcome from a matched duel. Keep balance changes for F06.2.

## Replay on Node 24

Use three sibling checkouts. Use `../accepted` for the parent and `../f06` for `403d312dabe6714021b6365661a43a0250fce953`. Run in the candidate root.

```sh
node build.mjs --check
node tools/standard.mjs
node --test tests/survival/*.test.mjs tests/refund/*.test.mjs tests/runes/*.test.mjs
node tests/survival/frozen.mjs ../accepted ../f06
mkdir -p examples
STORIES=examples node tests/survival/story.mjs ../accepted
node tests/survival/career.mjs combined 2201
node --expose-gc tests/survival/cost.mjs ../accepted
```

The refund job runs the historical fixtures in the parent before checking the original and delayed openings separately in the candidate. Preserve the adjacent fight even when a new defensive kill changes later history. The Chrome job uses real imports, cold profiles and downloads. The survival jobs produce one ZIP per development seed, with the corresponding confirmation seed 100 higher. Download the files as `survival-2201.zip` through `survival-2224.zip` in one directory. Run `python3 tests/survival/panels.py DIRECTORY --confirm` to check coverage and print the statistics. No development or CI run may open the independent set.

Funding begins when a hero has enough ore. Opportunity measures the first admitted workshop step or in-range service turn. Living turns count local field decisions across regions. Delays use completed intervals and report waiting intervals separately. Consecutive payments form a single visit for measuring resumption. Report both origins separately and distinguish natural Explorers from test-assigned Hunters and Wardens. Report permanent losses, failed checks and pacing flags even when play continues.

## Rollback

Keep pre-test exports and two original room generations offline. Import a copy in an isolated browser profile or a new room directory. Stop the candidate host before switching binaries. For rollback, open the preserved copies with R1.1 and verify tick, identity, pending casts, rank and ore. The story test also asks R1.1 to read and re-encode the candidate snapshots. Future actions can diverge under the old AI. Do not run two hosts against the same directory.

Independent acceptance and explicit owner approval are required before promotion. Physical LAN, phone use and interactive Windows play require separate verification.
