# Verification · Prototype 0.1

## Repeatable checks

Run from the repository root with Node.js 24.

| Command | Scope |
| --- | --- |
| `npm run check` | Reproduce the bundled page, check JavaScript syntax and run 13 engine and storage tests plus four packaged application tests with simulated inputs. |
| `node tests/soak.mjs 60000` | Run 16 seeded worlds for 60,000 ticks apiece and validate save restoration every 100 ticks. |
| `npm run matchups` | Compare the two races and four elements against identical spawn seeds with a scripted hunting strategy. |
| `npm run browser` | Use a disposable Chrome profile for each requested window size. Check character creation, attacking, menu state, switching to ASCII, handoff, dormancy, reclaim and returning to title. |

The local Node check passed 17 tests. The longer simulation covered 960,000 ticks, or 100 in-game days per world. The former hero won a title at least once in all 16 runs. The new hero stayed idle and gained no XP. Across these seeds the first title went to a character between 15.2 and 35.2 seconds after the run began. The largest observed saved world contained 9,314 JSON characters.

These are deterministic scenarios with a small roster. They do not establish balanced races, long-term economy, a memory limit or a frame rate. The simulated document tests do not validate actual CSS or native file pickers. Check the Actions run for the separate Chrome result.

## Starting build comparison

For each combination, a controller pursued the closest creature, used a burst within three tiles, invested in attack power first and attempted the title as soon as eligible. Each of the 128 runs used a fresh world. All claimed a vacant title upon reaching level 3. The values below are median seconds to eligibility across 16 seeds each.

| Element | Human | Demon |
| --- | ---: | ---: |
| Fire | 9.45 | 9.70 |
| Water | 10.65 | 10.90 |
| Earth | 10.80 | 11.35 |
| Air | 9.80 | 11.25 |

The controller has instant targeting and keeps pursuing enemies. The result favours quick damage and the positions of the starting camps. A manual player may see a different order. The next comparison should include contested titles, longer battles, and mirrored starting positions.

## Manual play checks

1. Start as a human who uses fire. Hold Space near camp. Walk beyond it to draw attacks and return to heal.
2. Spend a skill point at level 2. At level 3 claim the throne or challenge the incumbent. Read the chronicle.
3. Create a demon through Legacy and leave the first hero roaming. Watch the first hero's kill count grow. Reclaim them and put the demon into dormancy.
4. Switch to ASCII, cross a bridge and export the world. Reload the page, resume and verify the roster. Import the exported world and compare its positions and titles.
5. Try a malformed import and confirm the current world remains intact. On a browser with storage disabled, confirm the unsaved warning appears and export a portable copy.
