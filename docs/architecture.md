# World of Browser 0.2 · Engine and roadmap

The world is one persistent history with one active local hero. A new hero can meet an earlier one as a roaming rival or a reigning boss. The offline page runs without network requests and includes its default maps, art, sound and rules.

## Expandable world foundation

| Task | Implementation | Check |
| --- | --- | --- |
| F01-A | Region grids own width, height, camps, creature pool and capacity. The original generator stays specific to The Vale. | 35 × 21 Vale, 29 × 17 Ember Reach, custom map validation |
| F01-B | The browser assigns a world ID. The region ID belongs to its pack. Each hero retains a world-local numeric ID and a current region. | Round trip, reload and reclamation |
| F01-C | [Region definitions](../src/regions.ts) register namespaced content, resolve dependencies and check dimensions, connectivity and spawn space. | Duplicate IDs, bad links, missing dependencies and invalid layouts |
| F01-D | [Storage](../src/storage.ts) migrates the v1 world in memory and preserves its generated terrain, creatures, titles, history, controllers and in-flight attacks. | [Saved v1 example](../tests/fixtures/vale-v1.json) and field comparisons |
| F01-E | Cached terrain, pixel and ASCII rendering, click navigation and gate routes use the current region. | Chrome crosses, reloads and returns in a second view |
| F01-F | Autonomous travellers plan across the world and walk through the same gates as the player. Unoccupied and distant regions advance every fourth world tick. | Autonomous travel and persistent distant kills |
| F01-G | [Ember Reach](../content/packs/ember.json) adds a volcanic landscape and a Cinder imp. | Independent third pack and one versus two region profile |

A migrated world uses a seed-derived ID because the old format had no UUID. Two exports from the same original seed can share that identifier. Browser snapshots still use a single pair of rotating slots. Legacy storage remains available for recovery. The format records the pack versions and embeds their definitions. Pack imports and revisions run on a copy and require confirmation. See [pack authoring](packs.md).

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
| G03–G04 | Four elements, burning grass, steam, mud, wind, two trainable stats, mastery and one permanent branch | General material physics and larger skill trees |
| G05–G06 | Three NPC profiles, autonomous succession, direct ruler duels, faction influence, a temporary truce | Long-term relationships, alliances, full political simulation |
| G07 | Procedural base map, map packs, bounded navigation, independent regional clocks | Streaming chunks and large-world load tests |
| G08 | Regional hunts, ore, gold, crafting, tonics, renown, personal and world records | Broader quest generation, inventory and markets |
| G09 | Data-only map and creature packs, version checks, staging and compatible updates | Additional extension categories, removal and custom migration rules |
| G10 | Built-in moth, custom PNG/WebP sheets, movement and idle animation, ASCII fallback | Automated parsing of external pet packages and shared cosmetics |
| G11 | Standalone HTML and Windows launcher build | Signing, installation and real Windows gameplay checks |
| G12 | Two invited seats, authoritative actions, separate saves, reconnect and TLS configuration | Internet hosting, administration, latency and multi-device testing |
| G13 | Pack checker, profile, mirrored race comparisons, long soak and succession tests | Visual tools and larger scale benchmarks |
