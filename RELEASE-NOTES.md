# World of Browser v0.6.0-rc.1

**Release candidate for testing · 26 December 2026**

Choose Classic to continue your existing world. Choose Standard to explore a generated Basin, follow retired adventurers and share a world with a friend. Both editions run offline in a browser. Neither needs an account or an installation for solo play.

| Edition | Open after extraction | Windows launcher | World data |
| --- | --- | --- | --- |
| Classic | `index.html` | `World-of-Browser.exe` | Existing Classic saves and optional map packs |
| Standard | `Standard.html` | `World-of-Browser-Standard.exe` | Separate generated worlds with a fixed catalogue including Moonrise and Wayfarer |

## A first expedition

Start Standard with seed 1 and the default 256 × 256 Basin. Open **Travel** with **M**, select **Basin** and choose **Travel**. When you arrive, open the map again and choose **Walk** beside **Sun Spire**. Follow the route across the river and ridge. Look in **Legacy** to see where your retired adventurer went. Each hero keeps their own discoveries.

## Changes since 0.5.2 RC2

- **Generated geography.** Standard offers 128 × 128, 256 × 256 and 1,000 × 1,000 Basins. The camera follows your hero. Try **Z** to change zoom and the menu to switch between pixel and ASCII views.
- **Autonomous journeys.** Roaming heroes choose destinations, remember discoveries and resume unfinished expeditions when the world reloads. Simulation stops while the solo game is closed.
- **Persistent worlds.** Standard recreates geography from versioned world information and records terrain changes, heroes, battles and political history. Verified checkpoints and portable exports support recovery.
- **Private multiplayer.** Two players can travel in different regions. The host resolves actions and sends each player a local view. Arena pointer movement works far from the world origin. Empty skill shortcuts leave the connection intact.
- **Guest handoff.** Approving a travelling guest ends that hero’s expedition on the hosted copy. Affected verified rooms from the earlier preview receive a one-time correction before play resumes. The original solo file remains unchanged.

This candidate packages the independently reviewed [G.1 game](https://github.com/Bazli211/World-of-Browser/commit/c9b6c743a141d23d8993fa4908b58e261f19c551). It keeps both standalone games byte-identical to that build. Combat values, character progression, encounter distribution and save formats are unchanged from G.1.

## Protect your progress

1. Export your current world from its original game before changing files, browsers or launchers. Keep the old game and the export together. Classic and Standard use different save formats.
2. In Standard, choose **Save now** and wait for **Saved** with a tick. Use **Export world** for a separate backup. Both browser checkpoints can depend on the same geographical data. If storage is unavailable, export before closing.
3. To restore a Standard export, use **Import copy**. For a Classic export, use **Import save** in Classic. Keep only one active writer for a world.
4. For a hosted upgrade, stop the old host and copy its entire room folder first. Use the updated host on the copy. To roll back, stop the new host and pair the original folder with its original software. A restart cannot recover ticks the old process never saved.

## Optional hosting and builds

Use the source checkout for this candidate with Node.js 24. No npm install is required. The HTML files and Windows launchers are solo games. Hosting runs separately.

| Task | Command from the source directory |
| --- | --- |
| Build Classic | `npm run build` |
| Build Standard | `npm run build:standard` |
| Start a private Classic room | `npm run host` |
| Start a private Standard room | `npm run host:standard` |

Use the two private invitations in separate browsers. Hosting defaults to loopback. To restore a portable Standard world for two players, set `WOB_RESTORE` to the file and `WOB_ROOM` to a new empty folder. Check the proposed heroes before confirming. Clear `WOB_RESTORE` for subsequent starts. See `docs/standard.md` and `docs/hosting.md` in the source checkout for compatibility, room recovery and network options.

## Known limitations

- Large Basins have the same 16 ordinary creatures as smaller ones. Long quiet journeys are possible. Start at 256 × 256.
- Chrome sometimes refused a save at a 114,688-byte test quota. Keep portable backups. File storage can also depend on the browser profile and path.
- Windows launchers are unsigned. Automated checks do not cover manual Windows gameplay, physical-device LAN play or real phones.
- Soul Rune reinforcement, forge migration and Runescript remain future work.

## Verify the standalone files

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `index.html` | 191,422 | `fcf8e627dc56e8b901ae89dcbbe6017c33e25d61ec6bfc5377c84c7dad9c0524` |
| `Standard.html` | 281,189 | `3e347c66681ac144804940ea068dbf7ff71283221b845906cedd3d37aab898b3` |
