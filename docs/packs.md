# Authoring content packs

[Candidate changes](roadmap.md) preserve API 1–3 and integer versions. No pack conversion is required.

## API 1 · Regions

Start with [Ember Reach](../content/packs/ember.json). Copy the JSON, replace every occurrence of `wob.ember` with a namespace you own, and give the region and its local creatures new names. Keep the file under 32,000 bytes. Only data is accepted.

1. Set a positive integer version, API 1, author and license. Use lowercase dotted pack names and namespaced identifiers such as `example.frost:pass`. The dependency map must include `wob.base` version 1 and the precise parent pack version when linking to an expansion.
2. Specify the parent region in `link.from`. The exit belongs to that parent. The entry is the return gate in your own region. Choose a reachable, unused tile away from camp. Coordinates start at zero in the upper left. The bundled Vale exit at (17, 10) is already occupied in new games. To chain after Ember Reach use `wob.ember:reach` with exit (10, 8) and add `"wob.ember": 1` to `requires`.
3. Set width 11–80, height 9–48, and a width-to-height ratio between 1.15 and 2.5. Pick forest, frost or cinder. Use one string per row. Trees `#`, rock `O` and liquid `~` block movement. Paths `:`, ground `.`, grass `,` and bridges `=` permit walking. Close the perimeter. Both camps, the entry and every walkable cell must connect.
4. Set capacity from 1 to 40. Populate the pool with base or local creature IDs. There can be up to eight local definitions and 16 pool entries. Use a lowercase glyph, sprite 0–2, HP 1–500, damage 1–40, speed interval 2–30 and XP 1–40. Leave sufficient clear ground away from gates and camps.
5. Check the pack with Node 24. Supply dependencies first. The checker uses seed 2026 by default. Set the WOB_SEED environment variable to check another Vale layout.

```sh
npm run pack
npm run pack -- content/packs/ember.json example-frost.json
```

Export a backup, then press **M → Import or update a pack**. Review its identity and dimensions. Confirm to embed it in that world. The cap is eight regions including The Vale. No content is downloaded at runtime.

To revise an installed pack, retain its namespace and increase the version. The existing region ID, camps, terrain, link, creature IDs and order must survive. A dependent pack that pins the old version blocks the update. The engine checks the existing creatures against the revised definitions. A rejected revision leaves the current world and both snapshots untouched.

## API 2 · Gameplay and companion packs

Try **Travel → Add Moonrise** on an offline world. This optional pack leaves the map count unchanged. **Skills → Change element, technique or faction** switches elements and techniques or lets you join the Night Watch. Find Pip under **Menu → Companions**. Open Travel while in The Vale to track the Eclipse Howler. It gets stronger below half health and is due back at its lair 600 regional ticks after defeat. Creatures may cross the empty lair. On return they move aside together. If the entire area lacks enough safe spaces, the boss retries every regional tick until they fit. Wait for shots crossing a new lair to finish before installing a pack.

For your own pack, copy [moonrise.json](../content/packs/moonrise.json). Give your pack a new namespace. Include all five arrays, using an empty array for any unused category. Supply one to four entries in at least one category. Every definition needs a unique name and an ID under the pack namespace. The author, license, pack name and short labels can have up to 24 characters. Keep files under 32,000 bytes. The limit is six gameplay packs per world.

| Array | Data and effect |
| --- | --- |
| skills | Set level 1–20 and power 1–6. Strike adds damage on normal attacks, burst adds burst damage, and mend recovers HP on burst hits. Use lowercase kind values. Equip one technique at a time. |
| elements | Choose a six-digit hex color, skill name, effect description and one reaction from burn, chill, root, push or drain. Drain restores 3 HP per hit. |
| factions | Supply a unique ID, display name and title. Each faction gets independent regional influence and a crown. Race and starting camp stay with the hero. A ruler must leave office before changing allegiance. |
| bosses | Give each boss a required region, reachable x and y coordinates, uppercase glyph, sprite 0–2, 50–1,000 HP, damage 1–40, speed 2–30, XP 1–40 and rage 1–20. Rage adds damage at half health or lower. Keep lairs away from camps and gates. Each boss adds one creature. |
| companions | Supply one to eight hex palette colors and one to four frames. Each frame is nine strings of nine cells. A dot is transparent and a digit is a zero-based palette index. Companions never enter combat. |

The API supports predefined actions and reactions. Unknown fields, executable scripts and remote asset references are rejected. Declare exact integer versions in `requires`. Include the base and any map containing a boss. Import dependencies first. To update a pack, increase its version and retain each category's IDs and order. Existing boss locations must stay fixed. Save validation checks equipped skills, active creatures and dependent versions before confirmation.

```sh
npm run pack -- content/packs/ember.json content/packs/moonrise.json
```

Gameplay packs are currently offline-only. Hosted rooms pin the base and Ember Reach for both clients.

## API 3 · Ranked skill trees

Copy [Wayfarer](../content/packs/wayfarer.json) and replace its namespace. Set `api` to 3. Retain the five API 2 arrays, which may all be empty. Add `tree` with integer `version` 1 and a `nodes` array of 1–12 records. The pack's own version tracks revisions independently. See [the base graph](../content/skills.json) for IDs. Wayfarer adds Crosswind after Quickening without changing terrain.

| Required node field | Accepted values |
| --- | --- |
| `id`, `name` | Unique pack-prefixed ID, then a colon and a lowercase slug starting with a letter, up to 24 characters. Name is a plain display label up to 24 characters. |
| `kind`, `effect` | Active nodes use `active` and one of `lance`, `wave`, `storm`, `block`, `veil`. Passive nodes use `passive` and `edge`, `hide` or `haste`. |
| `level`, `costs` | Minimum level 2–60. List one to three integer rank costs, each 1–5 points. Each entry is the cost of that rank alone. |
| `requires` | Object mapping up to three prerequisite IDs to positive minimum ranks. Use `{}` for a root. A parent must exist, offer the rank and have no higher minimum level. |
| `path` | Empty string, `fury` or `ward`. All ancestors must allow the same path. |
| `cooldown` | Integer 24–120 world ticks for an active skill, zero for a passive. Ten ticks equal one second. |

Roaming heroes may spend earned points on prerequisites from multiple packs. Put preferred goals first within a pack. Keep some skills open to each mastery path if both should participate. A compatible node can be learned without being equipped. Running `npm run expansion` checks that Wayfarer is learned, equipped and actually cast in autonomous play.

Pack-level `requires` pins exact integer versions for the base and every direct external prerequisite pack. Load dependencies first. A node can refer forward inside its own tree. Unknown keys, duplicate IDs, circular requirements, incompatible branches, unknown effects and scripts fail validation. All effects use existing engine behavior.

```sh
npm run pack -- content/packs/ember.json content/packs/moonrise.json content/packs/wayfarer.json
```

Use **Travel → Import or update a pack**. Confirm only after reviewing the preview. Revisions can change display names or add nodes. Retain existing IDs, effects, kinds, levels, costs, prerequisites, paths and cooldowns. A dependent pack pinned to a previous version blocks the revision. The game checks a staged copy including all heroes before switching worlds. Removal, refunds and custom migration scripts are unsupported.

## Civilizations in version 0.5

API 1 maps and API 2/3 add-ons need no political fields. A new map gets an empty site and ordinary influence. A faction requires its stable ID, name and title. Installing one extends influence, contribution arrays and empty public stores in the same staged copy. It begins without a ruler, diplomatic obligations or spawned heroes. A willing traveller can pledge to a dormant faction after day five. Government, relief and trials then use the shared rules.

Keep definition IDs and their order on revision. Renaming a compatible faction updates historical labels too. Six add-ons with four factions each support 26 factions including the base pair. The two lifetime commissions apply across the world. No executable policies, removal or automatic transfer of existing territory are supported. The [test pack generator](../tests/faction-pack.mjs) demonstrates a faction-only pack.

### Future record ownership

F04.3 reserves no new API number. The [prototype](../tools/geography.mjs) pairs a habitat, recipe, rune or creator with its owning pack, exact integer version (1–9999) and permanent ID such as `wob.sample:hill`. Reject collisions and malformed records before swapping registries. Never recycle names or silently remap missing references. Retain a referenced revision or pause dependent play until restored. Authors supply explicit old-to-new record mappings. The engine owns application and validation. Keep using the existing readers for playable packs.

### Reedwater camera fixture

[Reedwater](../content/packs/reedwater.json) is a standalone 80 × 48 API 1 example. It needs only wob.base version 1. The Vale exit is (10,10), distinct from Ember Reach. The destination gate is (3,24). Three road crossings link both banks. All positions use zero-based region coordinates, including pointer targets. Camera dimensions never restrict pack geometry. Run `node tools/pack.mjs content/packs/ember.json content/packs/reedwater.json` to validate coexistence.

### F05-B · Terrain boundaries

Keep API 1 row strings, region-wide coordinates and existing dimensions. Gates, camps, beasts and boss lairs use the same validated tiles. A bridge remains walkable. Water blocks walking and lets ordinary bolts pass. Crossing x 31 to 32 or x 63 to 64 requires no extra pair of gates or duplicate spawn. Do not split layout rows into pages or add a reader property. The optional test reader cannot be supplied by a JSON pack. Use the [terrain checks](verification.md#f05-b-terrain-comparison) when testing engine changes.
