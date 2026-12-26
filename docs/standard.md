# A first expedition in Standard

Build with Node 24 and `npm run build:standard`. Open **Standard.html** directly in a browser. The HTML contains the solo game and its art. Play requires no installation or connection. Keep Classic **index.html** for existing Classic saves and installing packs.

## From the Vale to Sun Spire

1. Choose Rowan, Human, Fire, seed 1 and 256 × 256. Enter the Vale. The second playable slot belongs to a former adventurer named Arden (Kara if you chose Arden). Use **Legacy** to follow their travels, reclaim them or let them rest.
2. Press **M** or tap **Travel**. Choose **Basin → Travel**. The hero walks to the gate. After arriving, open Travel again and select **Walk** beside **Sun Spire**. Hold Space to attack in range. The default trail takes about 80 simulated seconds from a new game.
3. Watch for bridges across the river and passes through the ridge. A sign in the atlas shows a possible destination. A check mark records a visit by this hero to that particular tile. Crossing elsewhere on a bridge can leave its sign unchecked. The trip awards no extra currency, XP or equipment.
4. Press **M → The Vale → Travel** to return. Reopen the atlas at home. Each hero has their own visits. Compare your route with the roaming traveller's recent discoveries.

Use arrows, WASD or a tile tap to cancel travel. After a menu, loss of focus or reload, set a new waypoint. A blocked trail offers a retry or cancellation. Death ends that route. NPC plans survive saving. Solo pauses in menus and while closed, with no offline catch-up. Use **Z** or the scale button for three zooms, and Menu to switch between pixel and ASCII views.

The 128-square option makes a shorter trip. The million-tile Basin has the same 16 ordinary creatures. Expect long stretches alone. The first playtest question is where you wanted to stop or change course. Creature density and combat values stay fixed for this comparison.

## Keep a separate copy

Use **Menu → Save now** and wait for **Saved** with a tick. Closing during **Saving** can lose unacknowledged progress. Choose **Export world** for an independent file before moving the HTML, switching browsers or clearing local data. A browser may isolate local files by location or deny storage. **Portable only** means export is the way to keep this session. For **Unsaved**, export first and retry.

Use **Saved worlds** on the title screen to inspect copies. Taking control of a copy replaces its previous writer. Export any unsaved work in the old tab. The list shows the verified tick and marks a recovery from the other checkpoint. Both generations can depend on a shared geography record. Losing that record can make both unreadable. **Import copy** validates a portable file, asks for confirmation and assigns a separate storage identity. A Classic export must be opened in Classic.

Standard uses a fixed catalogue of the Vale, Basin and Ember Reach with Moonrise and Wayfarer. Classic pack replacement cannot safely operate on an attached terrain reader. Standard keeps the generated checkpoint format and the `wob-standard-v1` database separate from Classic's rotating saves. The cosmetic pet preference can be shared.

## Private play

Run `npm run host:standard` in a private Node 24 terminal. Open the Host and Friend invitations in different browsers. Loopback is the default. Keep the terminal running and the links private. For another computer, see the network precautions in [Hosting](hosting.md). Physical-device verification remains separate.

Rowan and Mira start at level one. Earn points by hunting, then learn, equip and use a skill. Solo Burst uses **Q** and hosted Burst uses **B**. The shared ASCII client shows nearby signs and your own visits. Walk near a gate to reveal its route. The host advances the shared world while a player has a menu open. Type `save`, `retry`, `export` or `stop` in the host terminal. Wait for confirmation before closing.

The room defaults to `.wob-standard`, seed 21 and size 256. Set `WOB_ROOM` to a fresh directory and set `WOB_SEED` and `WOB_SIZE` before starting a different world. Existing rooms resume their own settings. For recovery, set `WOB_RESTORE` to a portable file and choose a new room folder. Inspect the proposed Host and Guest before typing `YES`. Use only compatible worlds with owned hero 1 active and owned hero 4 roaming, whose players agree to those seats. This does not assign arbitrary solo characters to a friend. A room export imported into solo becomes a separate world where a former guest can act autonomously.

## Implementation and rollback

The build resolves edition markers before bundling. Both editions share the fixed-step simulation. Standard draws the current camera window over the generated terrain reader. The cache keys on the terrain reader, visible rectangle, ASCII setting and roadblocks. Future in-place tile edits must invalidate it too. The world holds sparse changes and discoveries. Camera surfaces, player clicks and route caches are transient.

Standard speaks `wob-coop-4`. The host sends the controlling hero's mastery choice and local sign labels, coordinates, visit and closure flags. Each seat receives at most nine 32 × 32 pages. The host validates movement, resolves combat and observes visits after a successful tick. An arena view contains no Basin signs. Legacy `npm run host:large` retains `wob-coop-3` and the prepared Frontier demonstration. Incompatible clients must reconnect with the matching entry.

To withdraw this candidate, export first, stop the host cleanly and copy the entire room folder. Keep Standard with its matching files and a separate browser profile. Use Classic with its original data, or check out F.1 (`6ba5abf`) in another worktree for the older Frontier host. Keep new Standard rooms away from older writers. Restore into a disposable copy before resuming. No migration of live saves is required.
