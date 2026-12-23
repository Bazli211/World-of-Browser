# Candidate milestones

Each change has an independent branch run. Keep main at [0.5.1](https://github.com/Bazli211/World-of-Browser/commit/b77bdacbe057774e45246cea8ce9d38b62bcc998) pending owner approval. Use Node 24, the three pinned trees and the [verification commands](verification.md). Run the offline game from index.html. Export before changing builds. Stop hosted rooms and copy their files too. Roll back with the prior HTML, matching host and untouched export. Envelope v3 rooms do not get automatic pre-v3 backups.

## F04.2 · Personal title bids and gate transitions

The old fallback used a ruler's recent duel when a decorated recruit had never fought for the new faction. A rival could repeatedly erase accumulated waiting. Political section 3 stores the current membership start, latest relevant personal bout and whether the first bid was spent, including a vacancy. Rejoining resets the dates but keeps the spent flag. The recruitment throttle is separate. Migrate older sections once using available evidence and the import tick for unknown membership. Truncated records cannot establish exact missing dates. Older readers reject the new section. Combat values and politics thresholds are unchanged.

On a simultaneous gate and arena step the destination must be prepared before the arena return path. Clear old selection. To play, load Ember Reach, take its gate, challenge a reigning ruler and return. For exact timing run the seed 42 gate tests at clocks 300 and 301, including hosted snapshots, reload and both render modes. The [pinned comparison](../tests/pinned.mjs) first recovers skipped bids in Vale seeds 3, 7, 20 and 22 at ticks 13,952, 48,003, 13,803 and 17,002. It also imports forge levels 0–3, pack builds, dormant and active heroes and ongoing battles. See [measurements and chronicle](civilizations.md).

HTML 187,139 bytes, up 1,054 from 186,085. The 204,800-byte ceiling leaves 17,661, including a 4,096-byte camera allocation.
