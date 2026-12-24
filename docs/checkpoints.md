# Generated checkpoint recovery

This experimental archive uses its own IndexedDB database, `wob-generated`, schema 1. It never opens Classic slots, upgrade backups or host rooms. Use **Export** to keep a portable JSON backup before changing browser, profile, file location or build. Browser storage can be unavailable, evicted or manually cleared. A local file and an HTTP page may have different storage. A successful write, read and deletion of a disposable probe determines whether this session offers IndexedDB.

## Recovery guide

- **Latest verified** means a complete checkpoint reconstructed successfully. The last verified tick can lag behind the live world while a save is pending. Pause and wait for verification before closing. No background clock runs during an absence.
- **Recovered previous copy** means the newest copy was incomplete, damaged or failed validation. Export the recovered copy and inspect its tick before continuing. Taking ownership and saving can replace the damaged generation. Fork the recovered copy to preserve the old instance untouched.
- **Read only** lets a second tab inspect or fork a copy. Explicit takeover changes the writer epoch. An older tab can still export its own state, but cannot publish stale progress. Two confirmed imports of the same portable file receive different local IDs.
- **Unsaved** or **Save failed** warrants an immediate export. If a write failed because of quota, keep the tab open or verify a portable backup before freeing space. After a transient error, reopen the stored copy to determine which tick committed. No new save replaces a world automatically when both roots fail.
- When neither copy loads, preserve the profile, try another available instance or import a known-good backup. Keep future-version files intact for a compatible reader. Unknown versions and failed database reads halt recovery. Storage checksums detect damaged bytes. They cannot establish authorship.

## Publication contract

The `records` store contains a small catalogue under `@`. Every instance owns a random UUID prefix. The catalogue tracks the most recent selection request separately from the actual selected ID. Confirmation validates and reconstructs immutable preview bytes, commits a new instance, and only then registers and selects it. An older concurrent confirmation can register its own valid copy without displacing the newer selection. Cancelled previews never select a new instance.

Each root binds its instance, slot, increasing serial, schema, ordered physical body references and portable manifest to a checksum. The head records an epoch, serial and root hash. Publication alternates between two slots. A new checkpoint can advance the serial at the same simulation tick. A higher serial wins even if the two ticks match. Epochs, slots, serials and physical keys are absent from portable exports.

### What survives an interruption

The two generations share byte-identical bodies. Loss of one shared geography or terrain record can invalidate **both**. Keep a portable JSON export outside the browser profile. If neither slot loads, preserve the damaged instance and import the backup as a new local copy. Confirm its tick and export it again before changing devices.

An interrupted save may leave one pending stage. The staged header includes the indices of allocations exclusive to this attempt and a digest of both exact root headers, including missing or truncated headers. The stage checksum covers both fields. A retry may inherit these allocations, even after a takeover. A committed reference in either readable header takes precedence. The stage and its proof disappear atomically at publication. The stored roots and exported format are unchanged.

A legacy or damaged stage, a changed pair of headers, or an invalid allocation claim cannot authorize early deletion. Keep uncertain bodies until a replacement has been verified. Older abandoned bodies may already consume the remaining quota. Export unsaved progress first, free space outside this instance, reopen the last verified copy and retry or import the export into a fresh profile. Avoid clearing browser storage until an independent copy has been tested. Checksums detect accidental corruption and provide no protection from a malicious local writer.

### A verified save with pending cleanup

**Saved. Storage cleanup will retry.** means the new tick passed verification. The last step that removes obsolete records could not finish. A transfer to a second tab can cause this message even when both stored generations are healthy. The next save checks for those records before allocating space. There is no background task or expiry timer.

An interrupted publication and an interrupted cleanup leave different evidence. With a stage present, only the E.1 allocation claim described above applies. Without a stage, the writer can reclaim a displaced record only when all of the following hold.

* The selected writer still owns the exact head and active generation. Both slot headers are recognized and belong to this instance and world, with an older serial in the other slot. Equal ticks are allowed.
* The instance contains only the expected header, head and UUID body keys. Both complete worlds pass physical checks and detached reconstruction. An ordinary save with no surplus skips both extra reconstructions.
* Neither root nor the pending save needs the body. Reuse of surplus bytes instead carries their exclusive allocation claim into staging. A committed reference always takes priority.

Recheck the complete snapshot inside each write transaction. A failure rolls the transaction back. IndexedDB can reserve additional space for a combined removal and insertion. For displaced records the browser therefore rechecks the pair and commits proven deletions separately before its first stage. The logical adapter normally removes and inserts atomically. It may use the separate path after a confirmed quota abort. Both paths compare the full instance again, repeat physical checks on both roots and rely on semantic validation only for identical bytes. Compare the committed remainder and writer again before staging the original captured packet. A crash between these operations leaves both committed roots. Imports, changes of ownership, pending stages and ambiguous completions cannot trigger this retry.

Older readers understand the same published roots, shared terrain and portable files. An E.1 **writer** can still accumulate displaced bodies during repeated transfers. Finish a save with the newer harness before returning to the old one, and keep a tested independent export. A damaged root, a missing shared body or an unrecognized stage can prevent early cleanup.

### Transaction order

1. Snapshot before yielding. A pending write can be replaced by a newer snapshot. Its callers receive the exact verified tick that reached storage. Byte-identical bodies reuse their immutable keys. Every changed body receives a new key.
2. Compare the complete snapshot and atomically replace staging, remove proven superseded allocations and write changed bodies in one short transaction. After completion, reread the staged bytes, check every digest and reconstruct a detached world. Hashing and terrain work occur outside IndexedDB transactions.
3. Compare the staged snapshot, roots and head, including the writer epoch and serial, inside a single write transaction. Publish the alternate root, replace the head and delete the staging pointer atomically. Never advance on individual request success.
4. Reopen and inspect both slots before acknowledging the save. If a completion signal is lost, accept only the exact intended root. Interrupted readback leaves the previous verified tick on screen until the instance is reopened.
5. After verification, compact only if the instance remains unchanged and no new stage exists. Both roots retain every shared body. The next successful publication retries delayed cleanup. A stopped writer can leave staging bytes until then. A failed import attempts to remove its unlisted namespace after verifying its identity. Abrupt process termination before cleanup can still leave unlisted data. If a startup write probe reports insufficient quota, the page opens readable copies for export without acquiring a writer. No automatic expiry deletes a suspended writer's work.

Every phase uses a fresh database connection. The adapter reads the chosen instance together inside one transaction, compares the expected records synchronously and writes only differences. This favors straightforward failure recovery for bounded portable records. It still reads unchanged data. Catalogue operations never scan other instances' bodies.

## Reproduction

Run `node --test tests/persistence/vault.test.mjs` for the fault matrix and competing-writer checks. Run `node tests/persistence/storage-profile.mjs` to generate machine-readable per-save samples and every injected fault outcome. The 100 rotations use 65 changed terrain chunks. Ten saves repeat the previous tick. Each rotation checks both exact reconstructed bytes and the first resumed step against continued play whenever that step is subsequently taken.

The memory adapter counts UTF-8 keys and values including catalogue, both roots, staging and unused bodies awaiting cleanup. Quota tests compare the required peak with one byte less. This is a reproducible logical size estimate. Browser disk allocation, journaling and origin-specific quota are outside that measurement. Timings include instrumentation. Run `npm run persistence:browser` for the real IndexedDB checks.
