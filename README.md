# World of Browser

![A fire knight at sunset above the Vale](docs/vale.png)

A lightweight, offline-first sandbox RPG. Start a second hero in the same world and your first can keep fighting, gain levels and become the ruler you have to beat.

## Progression and multiplayer fixes · 0.4.1

Roaming heroes now learn the prerequisites for expansion skills. To see this in an offline world, use **M → Import or update a pack** to install [Wayfarer](content/packs/wayfarer.json). A hero left on **Roam freely** can earn Ripple, Quickening and Crosswind independently. Existing characters keep their points, equipment and cooldowns on load.

Both players in a hosted room now have 90 simulated seconds of protection from automatic NPC challenges after winning a crown fight. Combat stats and the save format are unchanged.

### Combat and Skill Evolution

Press **K** at level 2. Pick Piercing Star for a line attack, Ripple for nearby enemies or Shelter for defense. Unlock a rank, then equip it in one of three slots. Press **1–3** or tap a slot to cast. The passive slot **P** works automatically. Training and skill ranks share one point per level. Old investments stay in place.

At level 3 and 12 hits, choose Fury or Ward permanently. Follow the links to Starfall or Still Veil at level 6. In the world, overlap fire and water for steam, earth and water for mud, or fire and air for a flare. Roaming heroes can learn, equip and use the same abilities in hunts and crown fights.

### Living World

Use **Legacy → View history** to see where a hero has travelled, who hunted alongside them, and who beat them for a title. NPCs now plan beyond the nearest gate and revisit places where they have unfinished business.

For an optional expansion, press **M → Add Moonrise**, then **K → Change element, technique or faction**. Try Lunar magic, join the Night Watch, or track the Eclipse Howler in The Vale. Find Pip in **Menu → Companions**. Moonrise can be installed in an existing offline world. Export a copy before upgrading.

## Play

1. Download [index.html](https://github.com/Bazli211/World-of-Browser/raw/refs/heads/main/index.html) and open the saved file in a modern browser. All code, artwork and sounds are included. If GitHub shows the source, select **Download raw file**.
2. Pick a name, Human or Demon, and one of four elements. Tap a monster to follow and attack it. Recover beside your faction's campfire.
3. At level 3, open **Crowns** to claim a vacant title or duel the ruler. Dodge incoming shots and hold Space to attack. The simulation continues after you win.
4. Open **Travel** to walk to Ember Reach. Press **J** to accept a hunt. Return to camp to forge weapons or buy tonics.
5. Open **Legacy** and choose **Roam freely** or **Go dormant** before switching characters. Roaming heroes spend skill points and can gain or lose titles. Dormant heroes relinquish office and stop acting. You can reclaim either kind.

| Action | Controls |
| --- | --- |
| Move or chase a foe | WASD, arrow keys, or tap a destination or creature |
| Attack a nearby target | Hold Space or tap Attack |
| Burst around the hero | Q |
| Invest a skill point or choose a mastery path | K |
| Cast equipped abilities | 1, 2, 3 or tap a hotbar slot |
| Travel and map packs | M |
| Hunts, trading, crafting and memories | J |
| Use a healing tonic | H |
| Equip a moth or import a custom PNG/WebP | Menu → Companions |
| Crowns and chronicle | C |
| Switch or reclaim a hero | L |
| Pause, help, sound, ASCII view, save export and import | Esc or Menu |

Local play keeps one world with up to eight playable heroes and two independent rivals. Time stops while the page is hidden, closed or in a menu. **Export world** saves a portable JSON file. Browser storage can be unavailable or tied to the file's path. Export before moving the game, replacing a world or clearing browser data. Use one tab per world.

### Moving an older world

Export your existing world from the old HTML before changing files. Open the new HTML and use **Import save**. If the browser has the earlier save at the same path, choose **Continue journey**. The original Vale is preserved. Use **M → Add Ember Reach** to add the expansion. New worlds start with both regions. Keep a backup for the old build. After saving new skills or installing an API 3 pack, use version 0.4 or later to open that world.

### Optional ways to play

- **Windows** · Open [Game tests](https://github.com/Bazli211/World-of-Browser/actions/workflows/test.yml) and select the Windows artifact on a successful run, or use Windows PowerShell to run `./desktop/build.ps1` with the .NET Framework compiler installed. The unsigned launcher embeds the offline HTML, extracts it under `%LOCALAPPDATA%\WorldOfBrowser` and opens an Edge app window or the default browser. Browser saves can differ by path. Import your exported world when moving to the launcher.
- **Private two-player room** · Follow the [hosting guide](docs/hosting.md). The server is optional and uses a separate world. For a brief test on an authorized trusted LAN, `npm run host -- --lan-test` provides an explicitly unencrypted browser-only invitation.
- **Map creators** · Use the [pack guide](docs/packs.md) and run `npm run pack` to validate content.

## Develop

Use Node.js 24. No package installation is needed for the build or simulation tests. Edit the TypeScript in [src](src) and the [content definitions](content), then regenerate the standalone file.

```sh
npm run build
npm run check
npm run test:simulation
npm run background
npm run profile
```

For focused checks, run `npm run expansion` for autonomous Wayfarer progression or `npm run duels` for both bot assignments and the full timing sweep. [Verification](docs/verification.md) describes each simulation.

The build removes erasable TypeScript syntax. It does not run a static type checker. The optional `npm run browser` smoke test needs Chrome on the path as `google-chrome`, or the full executable path in `CHROME_BIN`. It uses a disposable profile.

Read [the prototype architecture](docs/architecture.md) for the simulation rules, limits and roadmap. See [verification](docs/verification.md) for reproducible checks. The game is a prototype. See the roadmap for remaining work.

[MIT license](LICENSE)
