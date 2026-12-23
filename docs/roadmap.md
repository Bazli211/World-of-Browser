# Candidate milestones

Each change has an independent branch run. Keep main at [0.5.1](https://github.com/Bazli211/World-of-Browser/commit/b77bdacbe057774e45246cea8ce9d38b62bcc998) pending owner approval. Use Node 24, the three pinned trees and the [verification commands](verification.md). Run the offline game from index.html. Export before changing builds. Stop hosted rooms and copy their files too. Roll back with the prior HTML, matching host and untouched export. Envelope v3 rooms do not get automatic pre-v3 backups.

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
