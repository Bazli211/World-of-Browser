# Generated world persistence · F05-E

**Review candidate only.** Use Node 24 and run `npm run persistence:build` from the repository root. Open the resulting `WOB-F05-E-Harness.html` directly in a modern browser with Web Crypto. It contains all its code and data. Classic gameplay, authored imports, the Windows launcher and private hosting still use the previous formats. Generated multiplayer synchronization and a playable procedural map remain separate work.

## Saving during a handoff

Check **Last verified tick** against the live tick before closing. A verified save can report delayed cleanup if another tab takes control. After a real storage refusal, keep the tab open, export the live world and test the file in a fresh profile. A full profile can still open verified data in read-only mode when the database remains readable. The [recovery contract](checkpoints.md#a-verified-save-with-pending-cleanup) explains the one-retry limit and why a shared geography record needs an independent backup.

## Reproduce Arden's journey

1. Select **Load Arden demo** and check the preview before choosing **Open copy**. Inspect Arden in Ember Reach at tick 200. His final destination is Basin.
2. If IndexedDB is available, wait for the verified tick, close the browser and reopen the same file in the same profile. The latest valid copy opens paused. **Take control** acquires a new writer. Otherwise export before closing, reopen and import the JSON.
3. Step sixteen times. At 216 the traveller is in Basin. Inspect the terrain around him. **Export file** and reimport to obtain an independent local copy. A file and an HTTP origin need separate portable transfers.
4. Review the [recovery guide](checkpoints.md) before inspecting interrupted saves or transferring control between tabs.

A generated tick runs against a draft and publishes only after all actors, regions, combat and politics finish. The harness requests checkpoints after a completed tick on journey, level, death, kill, duel, crown or day changes, on pause and every 50 ticks. A save captures immutable strings synchronously before hashing. A slow completion acknowledges only its actual verified tick. Loading and viewing a checkpoint never advance the clock. Save proactively. Closing a tab does not guarantee that asynchronous work can finish.

## Wire contract

The [codec](../src/persistence/codec.ts) accepts its compact JSON output in UTF-8, with exact field spelling, ordered inventories and a strict versioned schema. Edited JSON with different whitespace, key order within generated descriptors, duplicate keys or unsupported schemas can be refused. Do not reformat a backup. The descriptor pins the reader contract. A pack cannot register runtime code or supply a URL in place of data.

| Object | Authoritative information |
| --- | --- |
| Manifest | Format `wob-generated-1`, version 1, portable world ID, committed tick, Classic rules, schema revisions, ordered files |
| Inventory entry | Stable ID, kind, revision, UTF-8 length, lowercase SHA-256 over the exact body string |
| Envelope | Manifest, SHA-256 over its exact compact JSON, array of body strings in inventory order |
| world | Complete mutable simulation, authored rows, region and hero order, embedded original pack definitions and revisions, clocks, RNG, actions, boss slots, history, skills and exploration |
| maps | One record per region in order. Authored ID or generator `wob.base:basin` v2, seed, pack and region identity, dimensions, revision, walk4 convention, fixed sites, habitats, entry, links, camps, optional test destination and change-body count |
| surface-N | Contiguous parts for each changed region, tied to its ID, seed and base revision. Ordered crossing names occur only in part zero. Chunks sort by row then column, cells by local offset. Each part holds up to 32 chunks. |
| Transient | No reader, navigation graph, paths, page buffers, camera, DOM, consumed input, network session, tab epoch, local UUID or storage serial enters the portable state. |

The original small pack layout validates its authored dependency chain. The generated region's terrain array is empty. All movement, placement and gate checks use the reconstructed reader. Only the closure IDs are authoritative for temporary closures. A traveller may separately retain its previously observed closure revision until its next scheduled action. A reversible test surface may switch grass and road. Surface edits cannot change the walkability of a single tile. No edge or connectivity label changes, so the indexed graph remains valid. Water, walls, pass and bridge cells, fixed sites, camps, gates and lairs are protected. There is no general terrain destruction policy.

The 32 × 32 page offset is `(y % 32) * 32 + x % 32`. For example, coordinate (999,999) is page (31,31), offset 231. It is a boundary wall. Off-map padding cannot be edited. Zero changes produce no change record. Reversing the last edit removes it. Equal portable bytes can reuse existing immutable bodies during storage.

## Validation and migration

Rebuild the original walking areas on detached, bounded maps. Honor the pinned generator revision and use two sliced passes per page. No population reroll occurs. Validate all static landings, lairs and action references, then apply sparse changes and temporary closures and check the saved intentions. A cut-off camp can remain a valid fixed recovery site. An outstanding projectile cannot pass through a newly closed crossing. A missing in-bounds read aborts the step. Cancellation and validation failures never return a partial world.

Map replacement and exact restoration have different semantics. Ordinary replacement invalidates cross-region plans. Exact restoration preserves the first gate, final region, independent local trip, outstanding review and retry clocks, pursuit and ordered discovery lists. It makes no choice for the hero. The separate `previewMapUpdate` API revalidates a detached copy. A stable update keeps intentions. An explicitly approved gate move changes only genuinely invalid first hops, reporting the reason once. Incompatible content requires the prior pack and export. Loading never upgrades a pack automatically.

| Input | Action |
| --- | --- |
| Authored v1, v2 or v3 | Use the unchanged Classic decoder and original slot recovery rules. |
| `wob-generated-synthetic-0` | Rehearsal fixture only. Check stable hero and gate references in `onward`, migrate to `journey`, run current checks and normalize to v1 on confirmed import. |
| `wob-generated-1` | Require simulation 3, geography 1, changes 1, politics 3, content 1 and the bundled skill revision. |
| Unsupported generated format, generator or schema | Stop and keep the original. No silent conversion or reset. |

The Classic storage source is protected by the RC2 regression. `node tools/persistence/invariants.mjs --write` extracts the common current-version domain checks into the offline module without including slot access or migration. A test checks that the extracted source is current. Review this extraction whenever the pinned Classic decoder changes. Simulation validators additionally check temporal bounds and ownership, but a checksum cannot prove who wrote a file or establish the provenance of a self-consistent history.

Classic retains its 512,000 JavaScript string-unit cap. Generated checkpoints allow up to 65 bodies, at most 512,000 UTF-16 code units each and 4,096,000 total UTF-8 body bytes. The file input checks 9,000,000 outer bytes before reading. This covers doubled JSON escaping and bounded metadata. A 65-entry inventory is an envelope limit. Valid records must also obey region and page limits. The boundary test uses 408,078 legal edits with bounded news to reach exactly the combined byte cap.

**Rollback.** Export generated copies first. Use the unmodified D.1 HTML in its original browser profile and location, retaining Classic slots, the political backup and room files. D.1 cannot reopen generated exports. Keep the matching review page to inspect them later. There is no automatic generated-to-Classic conversion.

## Verification

Run `npm run check`, `npm run persistence:browser` and the [existing regression commands](verification.md). For a clean D.1 worktree at a89bec7, use the following from the candidate.

```sh
git worktree add --detach ../d1 a89bec75f3cc6d05dde32d0b483e932026645792
node tools/persistence/baseline.mjs ../d1
npm run persistence
npm run persistence:profile -- ../d1 ../e-samples
npm run persistence:build -- ../WOB-F05-E-Harness.html
```

The baseline command checks the pinned tree before reproducing the delay. The adapter command in the persistence suite encodes and rebuilds rather than borrowing a reader. Chrome tests use disposable profiles and a separate browser process per restart. The optional profile records both wall and process CPU samples. Its repeated daily trials reuse the same three distinct boundaries. The storage profile counts logical UTF-8 keys and values. It cannot measure physical browser allocation.

The experimental harness has a separate size budget measurement. Its geography and persistence modules overlap some Classic responsibilities. Adding both wholesale to the current Classic bundle would exceed 200 KiB. F05-G needs a measured sharing or packaging decision before playable rollout.
