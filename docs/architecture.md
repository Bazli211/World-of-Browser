# World of Browser · Engine and roadmap

See [F05.1 migration and rollback](reinforcement.md) for world schema 4, the shared camp rule and current host compatibility. Earlier formats below describe their respective milestones.

[Candidate decisions, migration and rollback](roadmap.md)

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

## WOB-F04 · Living Civilizations

The [daily resolver](../src/civ.ts) is independent of rendering. The [engine](../src/engine.ts) injects three ordinary transitions for commissioning, pledging and crown trials. The simulation uses no external services. Its data structures follow installed faction and region order. A global day closes after movement, hazards and arena results on every 600th tick. A new captain acts on the next tick. Opening a menu, reconnecting or decoding never runs a day.

| Package | Decision and boundary |
| --- | --- |
| A · Leadership | The crown array remains authoritative. Vacancies use the normal trial path. Simultaneously eligible candidates at day close rank by renown, service and rotating ID. An NPC ruler directs policy. Council decisions use actor zero when the seat belongs to a human or is empty. A four-point preference for the current policy damps small changes. |
| B · Allegiance | Public stores pay 3 food and 2 materials for each of two lifetime commissions. Reserve the base opportunities for five inactive days. Spawn a real level-one hero at a legal Vale camp tile. The permanent origin survives defection. Invitations cost 2 food on acceptance. A disaffected traveller can found a vacant expansion faction by a free pledge. Both use the regular allegiance transition. Keep 8 owned slots, two originals and two possible captains. |
| C · Control | Six influence still claims an unsettled frontier. Once founded, a site changes hands only by campaign or abandonment. Use the existing controller. A capture loses at most one tier, resets claims, sets unrest to at least 30 and grants two days of protection. Three unprotected days without any active member release a settlement. |
| D · Stores | A faction earns up to three service credits per region each day. Gather 1 food and 1 material for service plus 1 food for at least three. A staffed landless faction also forages 1 of each. Worked sites earn two food per tier subject to households and one material per tier. Unworked sites earn half capacity in food. Siege and mobilization suspend site income. Protect six stored food and charge half the excess rounded up for spoilage. Cap each balance at 99. Pay households in rotating order before campaigns. Reserve projected upkeep before voluntary purchases. Outpost, village and stronghold cost 2/3, 4/5 and 6/8 food/materials. |
| E · Relations | Contact creates a canonical pair, pruned after five inactive neutral days. Resolve existing campaigns, claims and agreements before finalizing proposals. Shared activity earns 4, a co-hunt adds 8 and relief adds 12. Disputed days cost 12 instead. A mutually acceptable alliance needs 20 standing and is reviewed after five days. Expiry protects the pair for another day. War needs −30 standing and a specific serviced dispute. Only one war per participant and target. |
| F · Civil conflict | Two days of grievance at 60 reserve a challenger. A petition can end by concession, or displace external war with mobilization and a real arena trial. Support uses loyalty, hunting ties and rivalry. Protection applies to both seats. Cancel invalid preparations, time out after five days and finish any actual fight. The ordinary title history records the result. A five-day cooldown prevents immediate repeat petitions. |
| G · History | [Chronicle formatting](../src/chronicle.ts) resolves IDs on demand. The [UI](../src/app.ts) escapes the text, filters 64 recent tuples and links biographies. Counts saturate at one billion. Shared rendering and the [map marker](../src/world.ts) never spend public funds or advance time. |

A disputed frontier needs six hostile influence or two consecutive unprotected service days after a claim. Effective service pressure is limited by half local influence rounded up. Add local presence, full supply and a defending stronghold, then subtract one for high fatigue. Daily movement is bounded to two campaign points. A side wins at four, with local action required for capture. A draw ends after five days at most unless the global pact pauses the clock. Both sides enter three protected days. Alliances bind only the pair. Buying a pact extends each live campaign by exactly 600 ticks once and suspends its supply charge. Ordinary hunting continues.

Proposals are ranked before any voluntary payment. Resolve emergency relief first, then recruitment, construction, alliances and war. Rotating priorities break equal scores. Recheck recipients, cash, claims and occupied targets. Defections preserve the earlier service ledger. Local players and hosted seats remain excluded from autonomous commands, invitations and civil votes. A defender can face a challenger while idle. Existing exploration and combat determine where service occurs.

The v3 envelope contains a version 3 political section. Legacy migration begins with neutral diplomacy, no captains or fabricated events and the number of already completed days. Validate existing titles, seats, packs, hero identities, scores, deadlines, canonical pairs and civil participants before rotating snapshots. The 512,000-unit guard applies before parsing and after migration. Large imports also reserve space for growing histories and skills. The build rejects output above 204,800 bytes. See [measured limits and remaining work](civilizations.md).

## WOB-F04.1 · Stabilization decisions

* **A · Dormancy.** Entering rest clears work, shared hunts, defeats for the current day and the streak toward a petition. Cleanup covers all members at day close. Loading a validated dormant member from the previous version clears the same fields. Public service already credited to a site, persistent relationships, skills, roles in old battles and memories survive.
* **B · Dates.** One event clock uses `1 + floor(tick / 600)` in the world, news, memories, biographies and Chronicle. The economy records the number of completed days independently. A closure at tick 600 accounts for day 1 and emits events on day 2.
* **C · Ordinary contests.** [The policy](../src/civ.ts) computes legitimacy from the current reign without another stored title. Start at 45, add 2 per full day and 8 per recorded defense (each component capped at 20), plus 5 with at least five food. Deduct 25 during a shortage, 20 after a recent loss and one per five fatigue. Clamp to 0–100. Daily loyalty drops by 16 on shortage days. Otherwise it gains 3 below 65 and 1 above or at 65. Add one per shared hunt and subtract 10 per daily defeat, 17 on a new campaign loss and 3 at fatigue 50 or more. All contenders still pass normal eligibility and the ruler’s trial protection. A contested reign needs at least 1,200 ticks after its last duel before another ordinary NPC bid. A petition streak or civil crisis blocks an ordinary bid. A never-contested hero may make a first bid. Claiming a vacancy spends it too. Later bids weigh local work, level advantage and renown (together capped at 20), grievance, shortages and 10 per full day waiting (capped at 120) against legitimacy plus one quarter of loyalty, rounded down. Each veteran waits from the later of their allegiance start and their own last bout in it, independent of display history. Another rival winning a rematch therefore cannot keep resetting that wait. Vacancies, human challenge commands and civil trials keep their own rules. The arena and character statistics are unchanged.
* **D · Retention.** Keep 64 recent records. On displacement, prioritize commissions, then founding, vacant crowns and civil outcomes, then alliances, allegiance changes, campaigns, petitions and uprisings. Discard the oldest record of lowest priority above 32 archived milestones. Both lists share the same event shape, filters and biography links. Reading or archiving an event never increments its lifetime counter again. A political v1 save gains an empty archive and keeps its log and totals. Already lost detail cannot be restored.
* **E · Packaging.** Compact line starts, full-line comments and excess blank lines in the generated JavaScript. Preserve line breaks between statements and skip modules containing backticks or continued string literals. The build checks syntax, size and reproducibility without a runtime dependency.
* **F · Hosting.** The [server](../host/server.mjs) negotiates gzip on full authoritative snapshots. Unsupported response encodings fail before consuming input. Seat authorization, command order and the poll interval stay unchanged.
* **G · Regression.** [Fresh worlds and migrations](civilizations.md) test natural outcomes separately from controlled edge cases. Prior versions are pinned in CI. Physical LAN play remains a separate check.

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
| G05–G06 | Personal goals, allies, rivals, three NPC profiles, autonomous succession, direct ruler duels, faction influence, treaties, campaigns and uprisings | Larger civilizations and optional political content |
| G07 | Procedural base map, map packs, bounded navigation, independent regional clocks | Streaming chunks and large-world load tests |
| G08 | Regional hunts, ore, gold, crafting, tonics, renown, personal and world records | Broader quest generation, inventory and markets |
| G09 | Data-only map, creature, element, technique, skill tree, faction, boss and companion packs, version checks, staging and compatible updates | Removal and custom migration rules |
| G10 | Built-in moth, custom PNG/WebP sheets, movement and idle animation, ASCII fallback | Automated parsing of external pet packages and shared cosmetics |
| G11 | Standalone HTML and Windows launcher build | Signing, installation and real Windows gameplay checks |
| G12 | Two invited seats, authoritative actions, separate saves, reconnect and TLS configuration | Internet hosting, administration, latency and multi-device testing |
| G13 | Pack checker, profile, mirrored starts, level 24 duels, long soak and succession tests | Visual tools and larger scale benchmarks |

## F04.3 · Limits before generation

See the [six executable contracts](roadmap.md) and [failure cases](../tests/contracts.test.mjs). The authoritative engine still uses complete API 1 grids with one settlement and one clock per region. Only legacy flood queues get a new runtime precondition. Generated terrain, sparse recovery and partial views are deferred.

## F05-A · Presentation coordinates

[Camera](../src/camera.ts) holds only the last displayed frame. Follow the controlled hero with a two-tile dead zone. The default is 35 × 21 tiles or 21 × 21 on narrow screens. Clamp to each edge independently. A negative origin centres a smaller map, with half tiles resolved as eight backing pixels. A single integer translation positions the terrain, actors, companion, HP, effects and labels inside a clip. The draw path crops the cached legacy layer and culls distant actors. It still prepares one complete static layer on map change or view-mode switch, at most 1,280 × 768 pixels for current packs. Never allocate that layer for generated regions.

Mouse and touch use the same click path. Normalized CSS position times visible tile count is equivalent to scaling into backing pixels and dividing by tile size. Add the displayed origin before flooring once. Reject bars, bounds and stale actor or area. A 15 × 9 arena uses its own 24-pixel frame. Its exit resets field selection. The camera can neither advance time nor reveal new sites. The existing region-level atlas lists recent visits. Tile discovery and navigation overlays belong to later stages.

## F05-A.1 · Preserve the previous reader

The outer save version alone does not establish compatibility. Political section 3 is incompatible with 0.5.1 even though both use envelope 3. The offline reader first checks `wob.world.v3.civ3.a/b`, then the original `wob.world.v3.a/b` pair, then the older v2 and v1 pairs. Only the first pair rotates. Revision counters are local to a pair. Old sessions can keep playing their own timeline without being silently promoted over newer sessions.

Loading and import preview do not write. On the first save of an earlier format, validate the original text, store it unchanged at `wob.world.before-civ3` if absent and verify that record before rotation. This is one preserved original per storage area, independent of the seed and world ID. Later upgrades cannot replace it. The recovery UI can also export the most recent valid pre-upgrade world in the original v3 pair, even when RC1 wrote a newer slot. Export uses the source JSON without serializing the migrated world. A blocked read or failed write reports unsaved progress. Browser storage is single-tab and origin-dependent. Keep portable exports for different profiles and files.

The host checks both the original envelope and political version after validation. It verifies an exclusive backup and rechecks the original and backup on retries. See the [room procedure](hosting.md#civilizations-and-upgrades). This change needs no gameplay migration, pack changes or multiplayer protocol updates.

## F05-B · Bounded terrain access

- Coordinates belong to the region. [The grid adapter](../src/regions.ts) checks integral bounds before public reads or keys. Outside points block movement and sight. Invalid keys fail before arithmetic, so (80,23) cannot alias (0,24) on Reedwater. The private cell reader also serves the flood and straight-path loops, whose range checks establish valid indices before each read. Only construction, import, save checks and the existing small-map art cache need raw rows.
- Movement excludes trees, rocks and water. Projectile sight excludes trees and rocks. Preserve horizontal-then-vertical movement and east, west, south, north flood priority. Restrict full floods to the legacy dimensions and guard the 16-bit queue before allocation. The maximum legal search visits 3,840 cells. A 32-tile boundary inside a region never transfers an actor or advances a clock.
- Ordered scans use existing bounded rosters. An explicit attack radius limits local selection. An autonomous search may still consider all live prey in that region. Matching by array order resolves ties. Tick-start groups own turns, while every later lookup sees deaths, pushes and departures immediately. The viewport plays no part.
- [Combat](../src/engine.ts) reads at most six cells per line, preserving integer rounding. Storm hits at radius three and keeps a two-tile mark radius. Determine target and mark lists before committing a cast. Check the first live occupant on each projectile step. Only the final step may use the adjacent original target. Field rules and the local clock stay in [fields.ts](../src/fields.ts) and the tick loop.
- The optional reader uses an engine-owned symbol. [The paged test adapter](../tests/terrain/pages.mjs) uses authored cells and the F04.3 address contract. Page residency and the optional queue counter stay outside world state. Missing cells in a provider raise an error. Production uses the validated row grid throughout. Large-region generation and routing remain separate work.

### F05-B.1 · Retry a failed terrain read at the tick boundary

A push can land beyond the cast footprint. A later projectile can hit a beast displaced by the first one. Checking only the initial area cannot cover all such reads. When a region has an engine-owned reader, `tick` advances a private draft of the bounded mutable simulation records. Immutable terrain rows, map definitions and add-on content stay outside the copy. The same rules run in live order. Surviving records are applied back to their original objects and effects are returned only after success. The ordinary authored game has no reader and advances directly.

A reader must be synchronous and must never mutate the simulation. It can return an unavailable cell or throw. A missing or malformed cell raises an error with its coordinates. The caller should restore the page and submit the identical host and guest commands for the same tick. The failed step publishes no new clock, random state, turn, cooldown, mark, damage or reward. Cache residency can change outside the world. A previously launched bolt keeps its paid cost and its unconsumed path. Resolution inspects the next cell and live occupants before removing the step.

This is a bounded small-world fallback. Its cost scales with mutable records even in other regions. Measure that cost again before making a page reader the default or increasing roster limits. No retry loop, asynchronous loader, new save data or hosted protocol is included here.

## F05-C1.1 · Walking areas

The default game continues to load authored rows. The experiment uses a trusted function behind the existing reader symbol. Its optional walking index survives B.1's transaction without entering serialized state. JSON cannot supply a function or a symbol. The standalone build contains the small checks at decision sites. The experimental loader, generator and index construction remain separate modules. No pack or hosted command enables them.

A generation attempt owns its candidate until commit. Pause simulation during loading. Present the status from `stageRegion` and call `slice()` once per scheduled loading step. The loader processes at most one 32 × 32 page per call. A missing page leaves progress unchanged. A failed required site or insufficient population capacity cancels publication. Discard a failed proposal. A successful replacement invalidates the old index and outstanding gate destinations. The page producer and tile reader must describe the same immutable revision. Supply a new revision for every edit, including a bridge removal. Rebuild instead of adding unions to the old index.

The key covers the region, seed, schema of the generator, terrain revision, dimensions, walking rule and entry. A page names each local group by its first row-major tile. Cardinal edge pairs join groups as pages arrive. Track a minimum world index independently of union rank. Revisit pages after all edge joins, starting from the entry page. The sparse variant retains non-entry open cells and their canonical groups. A blocked cell has no walking group. The two benchmark alternatives retain an extra access mask or rebuild local labels from a single resident page. The full raster oracle never enters gameplay.

Use entry membership for ordinary placement. Use the actor's current area for a walking goal or a push. Verify both sides of gate travel. A legal hit still applies once if the push is impossible. A missing required read instead abandons the whole step. Check ranged opportunities through the existing line rule. For future interactions, pass a bounded range and a legal standing-position predicate to the index. A target can be visible without offering a legal standing position.

Each spawn makes at most 100 random attempts. First population can also inspect up to 128 precomputed reserve cells. Exhausted respawns defer 10 local ticks. The reserve is conservative and may reject a crowded proposed map even if distant capacity remains. Steering considers current occupancy afresh, with an axis shortcut of at most 96 steps and at most 4,096 discovered cells per search. It can fail to progress through a long detour. Global connectivity proves that a walk exists under static terrain, without promising a particular local steering result. No global flood runs inside a tick.

### C1.1-REV-01 · Expansion bosses during a rebuild

The generated-region loader treats ordinary capacity and the ordered expansion roster separately. A retained population keeps every creature. An ordinary rebuild preserves each boss object at its original numeric slot, including its current location, wounds, effects, kill credit and local respawn deadline. An empty starting population creates bosses with the same initializer as pack registration. A populated roster missing a declared boss fails validation, so a rebuild cannot silently reset combat progress.

Check both the lairs and the current positions of live bosses. Reserve lairs for the duration of the generated region. Also reserve living boss positions and outstanding projectile paths while rolling the ordinary population. If a paid shot would lose its target or an existing interceptor, refuse the proposal. Let the shot resolve on the original region before rebuilding. Only after validation succeeds may the loader replace the region, clear obsolete travel goals and invalidate the previous walking index. Generated terrain remains experimental and outside the save format.

### F05-C1.1 · Occupied boss lairs

Lair reservations constrain ordinary placement on generated ground. An empty lair remains open for walking and knockback, even in a one-tile passage. At installation or respawn, the owner takes its fixed tile. Displace visiting creatures in slot order to the nearest distinct free cells, using cardinal breadth-first order (east, west, south, north). Exclude live creatures, active residents, camps and their immediate surroundings, gates, other lairs and remaining projectile paths. A search only expands excluded cells and tentative destinations. It draws no randomness and runs only on an occupied arrival.

Find every destination before moving anyone. On missing terrain the existing reader transaction rolls back the entire tick. If the connected area has too few safe cells, keep the expired deadline due and retry each regional step. Installation instead fails on the staged copy if room is unavailable or a shot crosses the new lair. A quiet region follows its own reduced clock.

Projectiles still resolve before monsters. A creature between the shooter and the boss can intercept. Air still resolves damage, terrain reactions and defeat at the impact tile. If a survivor would stack with a boss entering, occupying or leaving its own lair, the pushed creature rebounds to its starting tile. Other collisions retain their existing order. Loading a legacy save leaves its recorded positions intact.

### F05-C2 · Basin generation

The experimental basin plan uses a namespaced region ID, unsigned 32-bit seed, pinned generator version 2, two integer dimensions from 128 through 1,000 and base revision zero. The small benchmark generator keeps its original version 1. The basin rejects incompatible versions and dimensions. Its channel and coordinate hashes never consume simulation randomness. A future persistent format must retain the entire plan identity and implement explicit version resolution.

The plan stores river and ridge centers by row, a tree line by column and road and spur locations by row. Five typed arrays cost 9,000 bytes at 1,000 square. The river and ridge change by at most one column per row. Three roads cut bridges and passes across them. Two north-south roads join the crossings, settlements and landmarks. Short paths reach the entry camps and three 5 × 5 habitat clearings. Each habitat names base species, capacity, food pressure, recovery and a migration link. These are definitions. No additional population or rewards are created.

Every chunk uses the same world-coordinate function as a single tile read. Each page has 1,024 bytes with stride 32 and zero padding. A face has one unsigned bit per pair of walkable tiles across that boundary. Bits run west to east on horizontal faces and north to south on vertical faces. The neighboring sample comes from a one-tile halo with no page dependency. External faces and unused bits are zero. A feature belongs to the page containing its anchor. An edge may have several disconnected walking groups, so path planning must still check the movement index.

A draft with a declared region ID must match its destination. Validate all required sites against the entry group before publishing a new region or completing an atlas survey. Loading can pause on an absent page. Rejected proposals leave the old region and its clock untouched. The atlas renders a bounded 500 × 500 overview during the first pass and inspects exact tiles in a 25 × 13 window. It has no storage or host connection. The game and atlas share a build helper with separate explicit module lists.

### F05-D · Experimental expeditions

The atlas chooses the smallest squared distance up to 49 and keeps the earlier marker on a tie. Atlas selections never issue commands. Generated version 2 regions opt into a separate navigation hook in the existing decision loop. Authored regions have no hook. A controlled seat supplies its own authoritative action. Reclamation cancels a trip before the next input. Movement, combat, ownership, rewards and politics retain their existing resolvers.

**Routing.** During the walking scan, retain 128 unsigned 16-bit boundary labels per page. Pair matching positions across a seam only when both local groups are walkable. A reverse breadth-first search visits at most 4,096 groups per field. A local breadth-first search visits at most 1,024 cells and returns a single cardinal step toward a group one hop nearer, or toward the actual target inside the final group. Even two sites in the same page can require an external detour. Tie order is east, west, south, north. Paths minimize group transitions before local walking distance. This does not guarantee the fewest global steps.

At most eight hero IDs per world tick may make expedition decisions. Rotate the window every three world ticks so that distant regions get turns. The cache holds eight interiors and eight reverse fields per region. With 1,024 pages the router uses up to 282,624 bytes of retained typed arrays and up to 32,768 map entries for distances. This count excludes object overhead, the original walking index, terrain and temporary buffers. Costs never influence turn order. Highly fragmented maps exceeding the field bound may refuse a route. The tested basins fit.

**Changing access.** A temporary test closure blocks three tiles at a named bridge or pass. Check protected locations and stage every affected face before updating the active region. The walking index still identifies static pockets. While restricted, a second graph check also tests current access. The plan key and sorted closure IDs determine trip invalidation. Cache history and diagnostic counters never do. An occupied route retries after three regional turns, at most twelve attempts without progress. Lost connectivity allows sixty regional turns for recovery. A changed crossing resets the wait. Unavailable data throws and discards the tick draft. Test snapshots restore the terrain reader and reconstruct the closures separately.

**Autonomy.** Actor state records purpose, phase, origin, target, last movement, retry, pursuit and interruption reason. Routine travel reviews yield to an active expedition. Injury can redirect a hero to camp, political duties can end a trip and a duel suspends travel. Hunters pursue for up to sixteen regional turns per sixty-four. A road survey observes at most 24 tiles per direction, stops at junctions and allows 96 segments per trip. Eligible sites need a walkable approach with at most one bend within 20 steps. Persona, distance, nearby risk and recent visits determine the choice. Each hero remembers up to 24 known and 24 visited IDs. News and personal memories keep their existing limits of 80 and six entries. No per-step journal is added to the world.

### F05-D.1 · Fixed sites during an access change

A lair or home camp is validated during staging against the original four-neighbor walking area. A temporary closure can cut that area in two. The reader retains the original predicate as `staticSame` before adding dynamic connectivity to `same`. Only a scheduled boss return and a fallen hero's recovery use `fixedLanding`. It checks that the tile is currently open and belongs to the original walking area. For readers without closures it uses the existing predicate. Missing data still interrupts the draft. Permanent pockets, walls and invalid sites stay ineligible.

Keep ordinary spawning, movement, displacement, gate travel, pack validation and route choice on their existing checks. Recovery never opens a crossing. A boss keeps its deadline in regional ticks. The existing lair resolution moves visitors only to legal nearby cells or holds the due timer if there is no room. Camp recovery uses the victim's registered home, independently of which side the victim fell on. It records the fall and restores HP in the same transaction.

Crossing measurements run in the test observer. Only a continuous walk from dry ground over both ends of the same span to dry ground on the opposite side counts. Either end can have a side approach at a bend. Pausing or retracing steps is legal. Jumping a tile or changing spans breaks the trace. A separate measure requires the traveller to arrive at a self-selected site beyond the eastern bank after crossing. It uses the site's own row to account for the river's bends. None of these measurements inform the actor's decisions.

### F05-E · Persistence boundary

The [generated checkpoint codec](persistence.md) reconstructs the static map and pinned content in a detached world before applying temporary closures. Map replacement invalidates itineraries. Restoring the same geography keeps the original decisions, including old observed road revisions. The simulation never reads from IndexedDB during a tick. An independent [two-generation store](checkpoints.md) persists immutable completed ticks. Neither the hosted room format nor the Classic decoder changed.

## F05-F · Scoped two-seat host

**Decision 1 · Preserve the simulation.** Frontier has a separate entry and HTTP handler under host/large. Both inputs run in one fixed 100 ms engine step, in hero order, with a neutral input for a disconnected seat. Existing movement clocks, pre-movement actor grouping, politics and combat remain in charge. The guest stays reserved even though its stored mode is auto. Projection never selects an active simulation region.

**Decision 2 · Publish after commit.** The guest map optionally supplies trusted callbacks for pre-tick commands, observation of regional effect arrays and observation around each arena fight. Only the host constructs that map. The command callback forces the normal generated-world draft even for the authored test fixture. Input packets cannot define callbacks. Draft failures publish no commands or acknowledgements. A successful step advances both ledgers before projection. Projection failure requires view recovery. The marked host-only lines are excluded by both offline bundlers. The test oracle checks the remaining engine against the E.2 source hash. A duel can begin inside an NPC turn, so observe the fighters immediately before the fight.

**Decision 3 · Separate interests.** The [wire contract](coop-3.md) carries local world coordinates and compact changes over the existing HTTP model. Each seat has a context generation, one acknowledged view and one pending view. A neighborhood contains at most nine 32-square pages. The server reads the permitted tiles afresh to catch sparse edits and closure changes. The camera uses Classic transforms within the authorized area and adds bars where required. Navigation structures, seeds, unobserved plans and other players' inventories stay on the host. The browser draws the current visible segment of paid shots. The consistency check serves cache repair. Use TLS for transport protection.

**Decision 4 · Separate live and durable progress.** The host copies E.2's detached portable representation into each complete generation, signs off on the matching tick, content and seat metadata by checking a SHA-256 digest, flushes a temporary file, decodes it and atomically replaces the alternate generation on local disk. It then rereads the publication. Only that verification advances the durable tick. On POSIX the parent directory is also synced. The digest detects damage and is not an authenticity signature. Only one save can be active. Later requests coalesce into one latest capture. No invitation, live controller, command queue, view or visual history is persisted. Restart issues new credentials. Two disk generations and a separately stored portable backup have different failure domains. The E.2 IndexedDB quota limitation remains a browser issue.

**Decision 5 · Keep distribution budgets distinct.** Classic retains a hard limit of 204,800 bytes. Standard and this experimental browser entry target 512,000 bytes. Review optional Expanded delivery at 1 MiB and obtain a size decision above 2 MiB. Count mandatory browser assets once before compression. Measure optional packs, Node, Windows, saves and runtime memory independently. F05-G owns normal playable integration.
