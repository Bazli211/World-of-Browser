# Candidate milestones

Each change has an independent branch run. Keep main at [0.5.1](https://github.com/Bazli211/World-of-Browser/commit/b77bdacbe057774e45246cea8ce9d38b62bcc998) pending owner approval. Use Node 24, the three pinned trees and the [verification commands](verification.md). Run the offline game from index.html. Export before changing builds. Stop hosted rooms and copy their files too. Roll back with the prior HTML, matching host and untouched export. F05-A.1 adds automatic backups for political changes within envelope v3.

## F04.2 · Personal title bids and gate transitions

The old fallback used a ruler's recent duel when a decorated recruit had never fought for the new faction. A rival could repeatedly erase accumulated waiting. Political section 3 stores the current membership start, latest relevant personal bout and whether the first bid was spent, including a vacancy. Rejoining resets the dates but keeps the spent flag. The recruitment throttle is separate. Migrate older sections once using available evidence and the import tick for unknown membership. Truncated records cannot establish exact missing dates. Older readers reject the new section. Combat values and politics thresholds are unchanged.

On a simultaneous gate and arena step the destination must be prepared before the arena return path. Clear old selection. To play, load Ember Reach, take its gate, challenge a reigning ruler and return. For exact timing run the seed 42 gate tests at clocks 300 and 301, including hosted snapshots, reload and both render modes. The [pinned comparison](../tests/pinned.mjs) first recovers skipped bids in Vale seeds 3, 7, 20 and 22 at ticks 13,952, 48,003, 13,803 and 17,002. It also imports forge levels 0–3, pack builds, dormant and active heroes and ongoing battles. See [measurements and chronicle](civilizations.md).

HTML 187,139 bytes, up 1,054 from 186,085. The 204,800-byte ceiling leaves 17,661, including a 4,096-byte camera allocation.

## F04.3 · Geography and recovery contracts

For a live small-world example, use M to install Ember Reach, cross its gate and export the world. Start a second character, then re-import the export. In a private room send the two seats to different regions. The only bundled engine change is a guard on legacy flood queues. No migration or protocol change since F04.2. To revert use the matching F04.2 game and host. Run `node --test tests/contracts.test.mjs` for the following executable prototypes, all excluded from the game.

* [Coordinates and sites](../tools/geography.mjs) use integral region coordinates checked before reads. Partition each axis into 32s. The last tile at 999 has local offset 7. Local queues use stride 32 even for a partial edge. Route across an edge with region, chunk and local coordinates. A one-cell move reads one destination, including 500 to 501. The current full-grid queue refuses more than 65,536 cells. One legacy site per region remains. Future disjoint rectangular districts use named site IDs, independent of chunk cuts. A hunt credits only its containing district, and wilderness gets no service. Overlapping or duplicate sites fail registration.
* Live clocks remain full for either seat, one in three for distant travellers, one in four for empty regions. In the future model an unresolved encounter pins exact updates until resolution. A shot has one owner across seams and a world-tick deadline, tested at departure, reload and guest arrival. At equality expiry precedes impact. Actors and tasks transfer once. Legacy bolts still use the region clock. No renderer input affects either rule.
* [Checkpoints](../tools/checkpoints.mjs) use a new local UUID for each import, independent of deterministic world identity. One writer per instance. The portable inventory includes every body, ID, byte length and checksum. Validate via the normal decoder, write immutable pages, reread them, replace the alternate root atomically, then verify the published root. Compact only unreachable pages. Keep both generations. Missing or damaged pages, lost writes, quota errors and partial imports leave the last good generation readable. Checksums detect damage, without establishing authorship. This memory adapter exercises failure semantics. Real IndexedDB transactions, quota probing, concurrency and sparse page migrations remain F05-E. Keep the 512,000-unit production guard.
* [Partial views](../tools/views.mjs) are separate from saves. Bind schema, session, world and seat. A full view establishes region or arena context. An incremental packet needs that same context, the current revision as its base and the next revision even at equal ticks. Drop stale data and replace on resync. Check sequence, context, controlled hero, live target, real bounds, reach, slot, cooldown and cost before spending. Retries already acknowledged cost nothing. This demonstrates acceptance logic with a sample cast, without installing a second combat engine.
* Records use stable namespaced IDs from creation. The engine owns save migrations, pack authors own declarative version mappings, and the engine validates them atomically. Persist a creator's world and stable hero ID for personal creations. Pinned definitions with absent revisions retain their references but cannot be executed. See the [pack guide](packs.md).

### Measurements

Five matched Node 24.24.0 runs, milliseconds per tick in 100-step batches. The release median / p95 / p99 was 0.01046 / 0.01684 / 0.02456 and F04.3 measured 0.01040 / 0.01686 / 0.02544. Daily p95 was 0.14306 ms. HTML 187,227 bytes (+88), leaving 17,573 bytes. Reserve 4,096 for F05-A.

Twelve in-memory rotations, including validation and compaction, took 63.89 ms locally. The last export measured 20,892 string units and 23,092 UTF-8 bytes with six retained keys. The view experiment sends two complete 96 × 96 windows then eight changes per seat. Figures are paired raw / gzip bytes. Full processing time includes construction, JSON, compression and application, excluding network.

| Seats | Full resync | Eight changes each | Full processing | Change bytes/s at 95 ms, gzip |
| --- | ---: | ---: | ---: | ---: |
| Shared | 189,992 / 60,076 | 450 / 324 | 22.21 ms | 3,411 |
| Distant | 196,520 / 59,390 | 458 / 327 | 6.69 ms | 3,443 |

These are synthetic tile payloads. They omit actors, effects, discovery filtering and headers. The current 101 KB/s full-world estimate includes much more data. No live bandwidth reduction is claimed. Profile the complete protocol before F05-F.

## F05-A · Follow camera and playable route

Open the candidate HTML in a separate folder or profile. Start a hero, press **M**, choose **Import or update a pack**, select [reedwater.json](../content/packs/reedwater.json), and confirm. Travel to Reedwater from the Vale. Use **Z** or the scale button to cycle the view. Follow the road east from (3,24), hunt by clicking a foe, and cross the three bridge tiles at x 39–41 on row 24. Reach level 3, wait for a ruler in your faction, open **C** and issue a challenge. Check the spot you return to. The west gate leads home.

There is no new save or protocol revision. The normal API 1 pack is optional, 5,030 bytes outside the HTML. Older F04.2 and F04.3 candidates can read the same map but will draw it at full size. Restore an earlier export to remove the map. See F04.2 above for rollback to 0.5.1. Hosted rooms still use Vale and Ember Reach only.

**Evidence.** Seed 42 reaches x 76 with eight kills at tick 167 in the scripted walk. The independent camera replay compares all 200 steps including four reloads. Its final SHA-256 is `c00c27a5f3d05d47c011c653786c42d20eb394f6fa86f023b089c135051a9c7b`. Different draw schedules, camera origins, zoom, pixel and ASCII layers never change the world.

In the basic two-region experiment retired Arden visited and hunted in Reedwater but reached only x 10 in seeds 7, 21 and 42 over 60,000 ticks each. With no onward destination the current AI takes few steps between return trips. To demonstrate autonomous through-travel, the [test](../tests/camera.test.mjs) attaches the existing Ember layout at (76,24) for a fresh three-region world. After retirement the player stays idle. In 12,000 ticks each, all three Ardens hunted in Reedwater, crossed its river and visited Ember. Final levels were 16, 17 and 20, with 21, 22 and 28 gate crossings. This measures route following, without claiming complete roaming coverage. The distributed pack leaves Ember untouched.

**Budget.** HTML 188,866 bytes (184.44 KiB), up 1,639 bytes for the camera and 2,781 cumulatively. This leaves 15,934 bytes under the cap. Reserve 2 KiB provisionally for F05-B query adapters and remeasure before generation. In five warm matched runs, per-tick batch median / p95 / p99 were 0.01046 / 0.01728 / 0.02272 ms versus 0.01060 / 0.01630 / 0.02003 on 0.5.1. Daily p95 was 0.12497 ms. These CPU timings exclude presentation. Browser logs separately record 60 frames with forced pixel readback. They are diagnostics on headless runners.

### Following stages, outside this candidate

F05-B bounded world queries → C generation and edge contracts → D distant autonomy and routing → E sparse persistence and discovery → F hosted large worlds → G playable geography release. Keep rune forging, techniques, teaching, wardrobe and optional story content separate. No changes to blade values, pack APIs, combat balance or production transport in this camera slice.

## F05-A.1 · Automatic rollback protection (0.5.2 RC2)

RC1 could rotate away both readable 0.5.1 snapshots after Continue and one more save. A hosted room with a changed political schema kept its envelope version and bypassed the backup. RC2 separates browser write locations and compares both versions for hosted migrations. See [browser recovery](../README.md#returning-to-an-earlier-version), [room recovery](hosting.md#civilizations-and-upgrades) and [failure tests](verification.md#upgrade-and-rollback).

The offline build measures 191,423 bytes, up 2,557 from RC1. It leaves 13,377 bytes under the limit. No balance, AI or simulation code changes. The 24-seed owner review found a river crossing in 0 of 24 single-gate worlds and 24 of 24 through-routes. Preserve the single-gate comparison for F05-D when evaluating exploration goals inside regions.
