# World of Browser · v0.6.0-rc.1

**New two-player launcher** · [Open a shared world without installing Node](docs/friends.md). Exchange an invite and a reply in your private chat.

**First outing** · [Play alone or with a friend](docs/first-evening.md). Try an ordinary Runescript campaign, meet at Ash Camp and reopen your saved world. Practice trials use separate copies.

This free, offline-first game welcomes local experiments under the [MIT license](LICENSE). Keep the notice. Export your world before experimenting, label your build, and use a separate browser profile and a separate room folder. Keep the original backup untouched. Friends should use matching content and the host’s client. Never post a private invitation or campaign save.

[Release notes and save compatibility](RELEASE-NOTES.md) · [Standard guide](docs/standard.md) · [Private hosting](docs/hosting.md)

**F06 playtest.** Choose [Runescript in Standard](docs/F06.md) to try Breathcaller or Emberheart in a separate world. Read the [workshop and save transfer guide](docs/reinforcement.md) before opening a previous save.

The earlier RC1 remains available. For a ready-to-play copy, download **World-of-Browser-Offline** from the successful [Game tests run](https://github.com/Bazli211/World-of-Browser/actions/workflows/test.yml?query=branch%3Aci%2Fwob-v0.6.0-rc.1) for this candidate. Unzip it first. Open **index.html** for Classic or **Standard.html** for a generated world. Both run offline.

![A fire knight at sunset above the Vale](docs/vale.png)

A lightweight, offline-first sandbox RPG. Start a second hero in the same world and your first can keep fighting, gain levels and become the ruler you have to beat.

## Standard · A journey to Sun Spire

Build with Node 24 using `npm run build:standard`. Open **Standard.html** offline and choose seed 1. Press **M → Basin → Travel**, then **M → Sun Spire → Walk**. Watch the atlas for your roaming companion. For shared play use `npm run host:standard` in a private terminal. [Play, save and recover a Standard world](docs/standard.md).

Classic stays in **index.html**. Existing Classic saves and installable packs belong there. Both files work independently. This is a candidate for review.

## Try the scrolling map in Classic

Use **Z** or the scale button to change zoom. For a longer trip, download [reedwater.json](content/packs/reedwater.json), open **M → Import or update a pack**, and travel to Reedwater from the Vale. Follow the central road east over the bridge. Click or tap an enemy to hunt. See [the full route and test notes](docs/roadmap.md). This optional map is for offline play.

## Living civilizations · [Candidate notes](docs/roadmap.md)

Open **Crowns (C)** to see why an established ruler can keep the throne longer. A loyal captain may reconsider after a shortage or a lost campaign. Open **J → Read chronicle → Earlier milestones** to find recruitments and revolts after they leave recent history. Events share the same day as personal memories. A sleeping hero keeps their past without carrying yesterday’s work or defeat into the next active day.

**Upgrading Classic from 0.5.0 or 0.5.1** — Classic leaves the earlier browser saves untouched. Open **Previous version saves** on the title screen or pause menu to download an original. The [hosting guide](docs/hosting.md) covers automatic room backups. Keep an external export before changing paths or clearing storage.

A ruler can train a captain who later unseats them. Leave the game running with no input for two simulated minutes, then open **J → Read chronicle**. Filter by character, faction or region. Select a name to see that hero’s history. Each day takes 60 seconds of play. An idle hero can still be attacked.

* **Journal (J)** shows food, materials, fatigue, priorities and current conflicts. A council handles public decisions while a human holds the crown.
* **Travel (M)** shows who controls each region and how many households live there. The banner marks a settlement. In ASCII, 1 means outpost, 2 village and 3 stronghold. Walk through the same gates as before.
* **Crowns (C)** shows claimants, protection, war progress and treaty timers. Only an arena victory can replace an incumbent in a rebellion. A personal peace pact pauses territorial war for one day.
* **Legacy (L)** lets an earlier hero roam, join another faction and fight for power. Choose dormancy to freeze their progress and release any title. Reclaim them between fights. Captains belong to the world and never consume a playable slot.

Read [a real uprising in the Vale](docs/civilizations.md) and the [reproduction guide](docs/verification.md).

## Progression and multiplayer fixes · 0.4.1

Roaming heroes now learn the prerequisites for expansion skills. To see this in an offline world, use **M → Import or update a pack** to install [Wayfarer](content/packs/wayfarer.json). A hero left on **Roam freely** can earn Ripple, Quickening and Crosswind independently. Existing characters keep their points, equipment and cooldowns on load.

Both players in a hosted room now have 90 simulated seconds of protection from automatic NPC challenges after winning a crown fight. Version 0.5 retains those combat values and upgrades the save format.

### Combat and Skill Evolution

Press **K** at level 2. Pick Piercing Star for a line attack, Ripple for nearby enemies or Shelter for defense. Unlock a rank, then equip it in one of three slots. Press **1–3** or tap a slot to cast. The passive slot **P** works automatically. Training and skill ranks share one point per level. Old investments stay in place.

At level 3 and 12 hits, choose Fury or Ward permanently. Follow the links to Starfall or Still Veil at level 6. In the world, overlap fire and water for steam, earth and water for mud, or fire and air for a flare. Roaming heroes can learn, equip and use the same abilities in hunts and crown fights.

### Living World

Use **Legacy → View history** to see where a hero has travelled, who hunted alongside them, and who beat them for a title. NPCs now plan beyond the nearest gate and revisit places where they have unfinished business.

For an optional expansion, press **M → Add Moonrise**, then **K → Change element, technique or faction**. Try Lunar magic, join the Night Watch, or track the Eclipse Howler in The Vale. Find Pip in **Menu → Companions**. Moonrise can be installed in an existing offline world. Export a copy before upgrading.

## Play Classic

1. Download [index.html](index.html) and open the saved file in a modern browser. All code, artwork and sounds are included. If GitHub shows the source, select **Download raw file**.
2. Pick a name, Human or Demon, and one of four elements. Tap a monster to follow and attack it. Recover beside your faction's campfire.
3. At level 3, open **Crowns** to claim a vacant title or duel the ruler. Dodge incoming shots and hold Space to attack. The simulation continues after you win.
4. Open **Travel** to walk to Ember Reach. Press **J** to accept a hunt. Return to your home camp to [reinforce your hero](docs/reinforcement.md) or buy tonics.
5. Open **Legacy** and choose **Roam freely** or **Go dormant** before switching characters. Roaming heroes spend skill points and can gain or lose titles. Dormant heroes relinquish office and stop acting. You can reclaim either kind.

| Action | Controls |
| --- | --- |
| Move or chase a foe | WASD, arrow keys, or tap a destination or creature |
| Attack a nearby target | Hold Space or tap Attack |
| Burst around the hero | Q |
| Invest a skill point or choose a mastery path | K |
| Cast equipped abilities | 1, 2, 3 or tap a hotbar slot |
| Travel and map packs | M |
| Cycle zoom | Z or the scale button |
| Hunts, trading, crafting and memories | J |
| Use a healing tonic | H |
| Equip a moth or import a custom PNG/WebP | Menu → Companions |
| Crowns and chronicle | C |
| Switch or reclaim a hero | L |
| Pause, help, sound, ASCII view, save export and import | Esc or Menu |

Classic keeps one world with up to eight playable heroes and two original rivals and up to two commissioned captains. Time stops while the page is hidden, closed or in a menu. **Export world** saves a portable JSON file. Browser storage can be unavailable or tied to the file's path. Export before moving the game, replacing a world or clearing browser data. Use one tab per world.

### If Classic reports a changed save

Open **Menu → Review saved world**. Export your journey before leaving it. You can also export the stored world, then compare both files before deciding which one to play. **Keep playing without saving** leaves progress in memory only. Export again before you close the page. Classic does not combine levels, ore or purchases from different journeys.

If a slot is temporarily unreadable, use **Check again**. A newly available save requires a fresh choice. Classic coordinates cooperating windows with Web Locks where available. Use one window when playing offline, especially in older browsers or when switching versions. See [save recovery and backup steps](docs/save-freshness.md).

### Moving an older world

Export your existing world from the old HTML before changing files. Open the new HTML and use **Import save**. If the browser has the earlier save at the same path, choose **Continue journey**. The original Vale is preserved. Use **M → Add Ember Reach** to add the expansion. New worlds start with both regions. Keep a backup for the old build. Classic writes v4 saves. It reads v1 through v3 without overwriting their slots. If both v4 snapshots are damaged, **Recover older save** offers the earlier version when available. Export immediately after recovery. The 0.5.0 and 0.5.1 readers cannot load worlds resaved with political section 3.

### Returning to an earlier version

Select **Previous version saves**, check the hero, seed and tick, then download the matching version. Open the older HTML and choose **Import save**. With the original browser profile and path, the older build can also continue its original slots directly. Keep the newer export separately. Progress after the upgrade stays in the newer game.

Classic preserves the first validated pre-upgrade world it saves in this browser storage area. Later imports keep that backup, even for worlds with the same seed. Keep their source files. When the old and new builds have different browser storage, move the file using export and import. If both original slots were already overwritten in 0.5.2 RC1, recovery requires a separate old copy. If saving fails, export your running world before closing and keep the original.

### Optional ways to play

The experimental [Frontier two-player candidate](docs/hosting.md#frontier--f05-f) runs separately with `npm run host:large` on Node 24. A friend joins from a browser. Use a fresh room folder.

- **Windows** · Select **World-of-Browser-Windows** on the same candidate run. To build locally with Windows PowerShell and the .NET Framework compiler, run `./desktop/build.ps1` for Classic. For Standard run `npm run build:standard` followed by `./desktop/build.ps1 -Standard`. The unsigned launcher embeds the offline HTML, extracts it under `%LOCALAPPDATA%\WorldOfBrowser` and opens an Edge app window or the default browser. Browser saves can differ by path. Import your exported world when moving to the launcher.
- **Classic two-player room** · Follow the [hosting guide](docs/hosting.md). The server is optional and uses a separate world. For a brief test on an authorized trusted LAN, `npm run host -- --lan-test` provides an explicitly unencrypted browser-only invitation.
- **Map creators** · Use the [pack guide](docs/packs.md) and run `npm run pack` to validate content.

## Develop

Use Node.js 24. No package installation is needed for the build or simulation tests. Edit the TypeScript in [src](src) and the [content definitions](content), then regenerate the standalone file.

```sh
npm run build
npm run build:standard
npm run check
npm run test:simulation
npm run background
npm run profile
```

For focused checks, run `npm run expansion` for autonomous Wayfarer progression or `npm run duels` for both bot assignments and the full timing sweep. [Verification](docs/verification.md) describes each simulation.

The build removes erasable TypeScript syntax. It does not run a static type checker. The optional `npm run browser` smoke test needs Chrome on the path as `google-chrome`, or the full executable path in `CHROME_BIN`. It uses a disposable profile.

Read [the prototype architecture](docs/architecture.md) for the simulation rules, limits and roadmap. See [verification](docs/verification.md) for reproducible checks. The game is a prototype. See the roadmap for remaining work.

[MIT license](LICENSE)
