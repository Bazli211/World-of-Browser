# World of Browser · Prototype architecture

This first playable slice explores one question. Can an earlier hero become a credible rival through the same rules as the current player? The controls, map size, rewards, death rules and title thresholds are provisional.

## Runtime boundaries

| File | Responsibility |
| --- | --- |
| content/base.json | Versioned definitions for two starting factions, four elemental attacks and three enemy archetypes |
| src/engine.ts | Seed, terrain, pathfinding, character identity, combat, progression and title succession. Runs headlessly. |
| src/storage.ts | Save format validation and two rotating local storage snapshots |
| src/art.ts | Pixel sprites, procedural title landscape and visual random stream |
| src/world.ts | Cached terrain layer, ASCII or pixel rendering and short-lived visual effects |
| src/app.ts | Input, menus, sound, simulation clock, local import and export |
| src/shell.html and src/game.css | Accessible HTML controls and responsive layout around the map |
| build.mjs | Inlines the known modules and base data into a self-contained page |

The app uses real-time input and a fixed 100 ms simulation step. Each step clears expired fire patches, visits heroes in stable identity order, moves projectiles, then resolves creature actions and returns transient effects. Actor order can decide simultaneous hits. Rendering consumes a separate random stream and never changes combat. Catch-up is capped after a stall. No elapsed real time is credited to a closed world.

## Character lifecycle

A single array holds heroes with stable, world-local IDs. A switch changes who supplies commands. There is one active hero. Owned characters are reclaimable. Independent rivals remain autonomous. Dormancy cancels outstanding attacks, releases any office and preserves progression. Defeat returns a character to camp with full health. Other heroes are unaffected.

Autonomous controllers seek prey or return to camp when hurt. They consider movement and attacks every 24 ticks. The same execution path checks cooldowns, range and obstacles for both controllers. There is no passive XP. Kills award 12, 16 or 20 XP. Level thresholds start at 44 and increase by 12. Each level grants one point, spent on attack power or maximum health. Human ranged and demon close attacks get equivalent situational bonuses.

Fire leaves burning ground on grass. Water extinguishes nearby patches and slows enemies. Earth prevents movement temporarily. Air pushes a creature towards a walkable square. A burst affects visible targets within three tiles and takes six seconds to recharge.

## Succession and memory

A faction stores one ruler ID or zero. Level 3 unlocks challenges. The first eligible claimant takes an empty office. A contested title uses three times level plus twice spent points, with each input capped at ten, plus a seeded roll from 0 through 19. The incumbent wins ties. Challengers and displaced rulers must wait 30 seconds to challenge again. This is an abstract contest, not a playable boss battle.

The most recent 80 events form a rolling chronicle. A character's kill count, number of reigns and defeats survive older entries being dropped. The prototype has no detailed relationship or political simulation.

## Persistence and future content

World format 1 pins the base content as `wob.base@1`. A snapshot includes the terrain, generator state, world clock, characters, creatures, attacks in flight, fire patches, rulers and recent events. The app validates a complete snapshot before writing to the older slot. Loading picks the highest readable revision. The two slots belong to one local world and are not independent save games.

The initial 35 × 21 region and its three bridges are generated once. Editing base data currently requires a rebuild. Before introducing drop-in packs, add manifest validation, dependency and conflict checks, namespaced definition IDs, per-world content locks and explicit migrations. Never regenerate an explored region on pack installation. New effects require engine capabilities. Do not execute pack-supplied scripts.

## Roadmap from the master plan

| Stage | Prototype coverage | Next acceptance evidence |
| --- | --- | --- |
| G00–G02 · Foundations | Seeded loop, headless tests, offline HTML, two renderers, local snapshots | Validate storage and controls on target low-end hardware. Define a stable content registry. |
| G03–G04 · Elements and growth | Four effects, two base races, two upgrade paths | Test matched race and element builds. Add mastery and branching skill trees. |
| G05–G06 · Legacy and succession | Retire, reclaim, rest, autonomous progression, two titles | Preserve personal histories over multiple successions. Test balanced title challenges and add playable encounters. |
| G07–G08 · World and activities | One seeded region with respawning creatures | Verify chunk transitions, distant NPC outcomes, reputation, inventory and optional quests. |
| G09–G10 · Expansions and companions | Design only | Prove that adding and removing packs preserves saves. Keep followers cosmetic. |
| G11–G13 · Distribution and scaling | Portable local HTML only | Profile desktop builds, verify opt-in server authority and test expansion tools before distribution. |

The first slice does not mark any entire milestone as accepted. Permanent death, secondary affinities, leadership while dormant, terrain destruction, cross-server transfers and multiplayer balance remain design decisions.
