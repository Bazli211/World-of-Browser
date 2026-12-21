# World of Browser 0.4.1 · Engine and roadmap

The world is one persistent history with one active local hero. A new hero can meet an earlier one as a roaming rival or a reigning boss. The offline page runs without network requests and includes its default maps, art, sound and rules.

## Expandable world foundation

| Task | Implementation | Check |
| --- | --- | --- |
| F01-A | Region grids own width, height, camps, creature pool and capacity. The original generator stays specific to The Vale. | 35 × 21 Vale, 29 × 17 Ember Reach, custom map validation |
| F01-B | The browser assigns a world ID. The region ID belongs to its pack. Each hero retains a world-local numeric ID and a current region. | Round trip, reload and reclamation |
| F01-C | [Region definitions](../src/regions.ts) register namespaced content, resolve dependencies and check dimensions, connectivity and spawn space. | Duplicate IDs, bad links, missing dependencies and invalid layouts |
| F01-D | [Storage](../src/storage.ts) migrates the v1 world in memory and preserves its generated terrain, creatures, titles, history, controllers and in-flight attacks. | [Saved v1 example](../tests/fixtures/vale-v1.json) and field comparisons |
| F01-E | Cached terrain, pixel and ASCII rendering, click navigation and gate routes use the current region. | Chrome crosses, reloads and returns in a second view |
| F01-F | Autonomous travellers plan across the world and walk through the same gates as the player. Distant regions with NPCs advance every third tick. Empty regions maintain timers every fourth tick. | Autonomous travel and persistent distant kills |
| F01-G | [Ember Reach](../content/packs/ember.json) adds a volcanic landscape and a Cinder imp. | Independent third pack and one versus two region profile |

A migrated world uses a seed-derived ID because the old format had no UUID. Two exports from the same original seed can share that identifier. Browser snapshots still use a single pair of rotating slots. Legacy storage remains available for recovery. The format records the pack versions and embeds their definitions. Pack imports and revisions run on a copy and require confirmation. See [pack authoring](packs.md).

## Living World · WOB-F02

| Task | Implementation | Evidence |
| --- | --- | --- |
| A · Exploration | Plan a world destination, follow one gate at a time and record actual stays separately from crossings. | Chained and branching eight-region runs |
| B · Integrity | Validate the entire walkable grid, stage imports and disclose fallback to another snapshot. | Isolated camps, walkable islands and damaged snapshots |
| C · Character history | Keep recent battles and reigns, goals, allies and rivals. View a hero in Legacy. | Co-hunts, dethronement, dormancy and migration |
| D · Background work | Full rate for either connected player, reduced rates for distant NPCs and inactive regions. | Clock, hazard, path equivalence and performance tests |
| E · Extensions | API 2 accepts techniques, elements, factions, special bosses and cosmetic frames separately from map packs. | [Moonrise](../content/packs/moonrise.json), loadout, update and rollback tests |
| F · Hosting | Numbered commands, acknowledgements, retries and separate browser profiles. | Lost-response replay and fresh-profile handoff. Physical LAN coverage remains open. |

[Character records](../src/history.ts) store up to eight recent duels and eight reigns per hero. Relations use stable hero IDs. Sharing damage on the same kill within 50 regional ticks builds a hunting partnership. Crown matches record wins and losses. Repeated hunting can turn a rival into an ally and influences return travel. NPC goals change with discoveries, territory, eligibility and the throne. Old records keep the known title and mark unknown dates without inventing previous opponents.

Heroes keep a starting camp when they change faction. New factions have independent crowns and influence. Current content definitions are embedded with the save. Add-ons require explicit confirmation and live in one world. The host only accepts its pinned base maps. See [pack authoring](packs.md) for limits.

## Combat and Skill Evolution · WOB-F03

| Stage | Decision | Reason |
| --- | --- | --- |
| Registry and migration | [Core definitions](../content/skills.json) and API 3 nodes use tree version 1. Store ranks by ID and keep the old training counters. | A learned node need not be equipped. Versioned prerequisites and a single ledger prevent free points on reload. |
| Combat and autonomy | [Skill rules](../src/skills.ts) run inside the fixed step. The engine, [arena](../src/arena.ts) and private host share commands and cooldowns. | Players and NPCs pay the same costs. Reclaiming a hero, moving a skill and entering a trial cannot reset a cooldown. |
| Interface | [Tree and hotbar](../src/skillview.ts) read the validated graph. Canvas rendering draws marks and defensive rings. | Presentation does not advance time, spend points or select outcomes. |
| Compatibility | Keep the two save slots, map API 1, add-on API 2 and the separate Moonrise technique slot. | Existing maps, title records, active duels and optional content can be used in place. |

**Accounting.** The v2 envelope gains `skillVersion: 1`. An older v2 world with no skill data receives empty builds and fields. The v1 converter supplies the same defaults. Decoding checks every rank, prerequisite, slot type, owning skill and cooldown. A marked save missing data is rejected. Spent rank costs plus Power, Guard and unspent points must equal level minus one. No migration grants XP, levels or points. Old heroes with all points invested earn their next one by levelling. Fury and Ward remain exclusive lifetime choices at level 3 with 12 hits. Equipment includes three active slots and one passive. Unequipping preserves ownership and cooldowns.

**Combat.** A line cast traverses up to six tiles. A wave reaches two tiles and Starfall reaches three. Trees and rocks block sight. Up to 32 distinct walkable tiles per region carry marks for 24 regional steps. New marks replace the oldest at capacity. Fire damages, water chills, earth roots and air delays strikes. Steam damages and delays, mud chills and roots, and a flare increases fire damage. Effects resolve every fifth regional step. Dormancy removes the hero’s marks and attacks. Old burning grass uses the existing per-cell list. Lunar drain remains a hit effect.

**Ruler fights.** The duel grid has no persistent terrain marks. Slots, cooldowns, defenses, affinity reactions and the passive apply. Both defenses start before either attack resolves. Separate arena scaling gives Humans +7 from three tiles and Demons +2 within two tiles. Field bonuses stay +3 from four tiles or within two tiles respectively. Ranged bots try to keep distance, melee bots close in. The [duel benchmark](../tests/duels.mjs) swaps challengers and rulers and checks broad win-rate bounds. Results only characterize these scripted policies.

**NPC policy.** A Warden prioritizes defensive ranks. Hunters and Explorers start with offense. The hero’s existing path takes precedence. The policy can reserve points for a rank, fill empty slots, pursue a capstone and select eligible pack nodes. It issues the same learn, slot and cast requests as local play. Dormant heroes receive no turns. No runtime model, remote API or extra map is required.

## WOB-F03.1 · Progression and multiplayer stabilization

| Task | Decision | Evidence |
| --- | --- | --- |
| A · NPC planning | Prefer foundational ranks, then new compatible branches, then upgrades. Resolve required ranks recursively in the validated graph. | Multi-rank, shared, incompatible and cross-pack prerequisites in [progression tests](../tests/progression.test.mjs) |
| B · Crown protection | Use the server's controller map at the end of the fight. Preserve the guest's stored mode and the existing single-player save schema. | Simultaneous hosted victories, defenses and losses in [host tests](../tests/host.test.mjs) |
| C · Duel analysis | Keep combat stats fixed. Swap bot assignments and title roles independently. Record direct Human–Demon outcomes separately across all 259 movement offsets. | [Duel experiment](../tests/duels.mjs) |
| D · Expansion regression | Start untrained heroes and verify the individual progression steps through the first successful cast and reload. | [16-world Wayfarer run](../tests/expansion.mjs) |
| E · Device handoff | Deferred to a physical LAN session on the owner's devices. | [Hosting guide](hosting.md) |

The planner computes one purchase at a time from the hero's saved ranks. A temporary lookup table avoids revisiting shared prerequisites within a decision. A level or mastery conflict anywhere on a required branch skips that goal before spending. An affordable goal uses the regular command path. Otherwise the hero holds points for its next purchase. Packs and their nodes are considered in installed order. No planner state needs migration.

When all active slots are occupied, an expansion ability can replace a matching effect or use slot three. Among eligible actions on a bar with an expansion active, the NPC prefers the skill whose cooldown expired earliest. Unused skills lead, with slot order breaking ties. Base-only bars retain their previous priority. The player always controls their own casts.

## Runtime rules

The fixed step is 100 ms. Each tick snapshots the acting heroes by region before anyone moves. This prevents a hero from acting twice on arrival. Projectiles, creatures, local hazards and navigation belong to one grid. Movement and skill cooldowns use world time while local creatures and hazards use regional time. A bounded breadth-first search visits at most the cells in the current region. A seed and independent random stream per region keep installation from regenerating the original map. Rendering and cosmetic animation have their own state.

[The engine](../src/engine.ts) handles combat, experience, inventory, NPC choices, travel and faction control. Heroes earn their experience through kills. Roaming heroes have distinct retreat thresholds, travel intervals and skill priorities. They take hunting contracts, can spend their earnings, and compete for the same titles. Dormancy halts progression, removes outstanding attacks and releases a title. Every hero keeps a bounded list of explored regions, the last stay in each, an unfinished route and six recent memories. Travellers seek unknown destinations first and then weigh time away, contracts, available prey, faction influence and distance. A gate crossing on the way to another destination counts as a discovery. Only an actual stop refreshes the return timer. Older saves seed discovery with the Vale and the current map. The world keeps 80 recent events.

[Arena fights](../src/arena.ts) use a 15 × 9 grid. A vacant title is claimed immediately. Occupied titles require a duel with the ruler, including earlier player characters. Trial health, movement, projectiles and cooldowns persist through saving. World locations and health remain separate. Fighters cannot switch or train mid-battle. Both fighters can land hits in one tick. After 24 seconds or a knockout, the greater fraction of health wins. The ruler keeps a tie. A defeated hero can try again after 30 seconds.

The [browser UI](../src/app.ts) pauses local play in menus and while hidden. A [hosted room](../host/server.mjs) injects a separate transport and renders server snapshots. The host owns both player seats, NPCs, combat and the save file. A guest sees their seat as active. Offline storage and hosted worlds are separate. [Companions](../src/pets.ts) live entirely on the device.

## Roadmap status

These are playable slices. The following areas remain open for later milestones.

| Milestones | Working in this build | Remaining scope |
| --- | --- | --- |
| G00–G02 | Seeded ticks, player commands, controller handoff, import/export, pixel and ASCII views | Formal event and replay contracts, more device testing |
| G03–G04 | Four base elements and optional pack elements, burning grass, steam, mud, wind, training, ranked branches, three active slots, a passive and two exclusive mastery paths | More effects and field balance from player sessions |
| G05–G06 | Personal goals, allies, rivals, three NPC profiles, autonomous succession, direct ruler duels, faction influence, a temporary truce | Faction alliances and wider political simulation |
| G07 | Procedural base map, map packs, bounded navigation, independent regional clocks | Streaming chunks and large-world load tests |
| G08 | Regional hunts, ore, gold, crafting, tonics, renown, personal and world records | Broader quest generation, inventory and markets |
| G09 | Data-only map, creature, element, technique, skill tree, faction, boss and companion packs, version checks, staging and compatible updates | Removal and custom migration rules |
| G10 | Built-in moth, custom PNG/WebP sheets, movement and idle animation, ASCII fallback | Automated parsing of external pet packages and shared cosmetics |
| G11 | Standalone HTML and Windows launcher build | Signing, installation and real Windows gameplay checks |
| G12 | Two invited seats, authoritative actions, separate saves, reconnect and TLS configuration | Internet hosting, administration, latency and multi-device testing |
| G13 | Pack checker, profile, mirrored starts, level 24 duels, long soak and succession tests | Visual tools and larger scale benchmarks |
