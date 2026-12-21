# Make a region pack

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

Export a backup, then press **M → Import or update a map pack**. Review its identity and dimensions. Confirm to embed it in that world. The cap is eight regions including The Vale. No content is downloaded at runtime.

To revise an installed pack, retain its namespace and increase the version. The existing region ID, camps, terrain, link, creature IDs and order must survive. A dependent pack that pins the old version blocks the update. The engine checks the existing creatures against the revised definitions. A rejected revision leaves the current world and both snapshots untouched.
