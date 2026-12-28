# Classic save recovery · F05.1.2

## Protecting a journey

On the title screen check the hero, world number, day, reinforcement and ore. If another window changed the save, Classic shows the new selection and waits for another decision. A low rank is valid. If the two slots disagree at the same revision, export both files. A repeated or unsupported version keeps local saving disabled.

If a read failed, a newer copy might still exist. **Check again** repeats the inspection. **Play without saving** keeps the readable copy in memory, even when the browser later restores storage. Use **Export world** to take a file with you.

If a running journey loses the right to save, use **Export this journey** before leaving. **Review saved world** lets you export the local copy too. To keep the local journey, leave the session and check the title. To restore an exported journey, close other writers, select **Import save** and check the identities of both worlds before replacing anything. Keep distinct filenames. A replacement does not merge purchases or restore individual items. On an unconfirmed save, review the save and check again or export. Do not rely on closing the browser to finish an asynchronous request.

Use the same browser profile and HTML path to resume. Different file URLs and browser profiles can have separate storage. For a damaged pair with no readable source, keep the originals and use a portable backup or explicitly start a new world. Keep a copy elsewhere before clearing any browser data.

## What the writer checks

A title inspection reads both members of each applicable family in order. It distinguishes a missing entry, an invalid packet, an unreadable store and an unsupported version. A valid legacy source and its first rollback export keep their exact pre-migration text. A title, file preview or recovery inspection cannot rotate a checkpoint.

The first write checks the reviewed destination, including an empty creator. Subsequent writes require the exact verified head, including its key, revision and payload. A newer selection, a changed world at equal revision, an ambiguous pair or a missing parent stops a stale session. No gameplay object can reacquire authority by changing characters, installing a pack or entering a new region.

Every cooperating Classic page uses the same exclusive Web Lock, `wob.classic`, around inspection, validation, publication and readback. Requests coalesce for the current session. A busy or rejected request leaves the session unsaved. An unavailable Web Locks API permits synchronous rechecks only. Concurrent writes without locks, other versions, different storage partitions, external modifications, storage eviction and power loss are outside this guarantee. Keep one active writer and export regularly.

Before touching the destination the writer records a single intended packet. A later inspection can acknowledge the exact selected packet, retry a failed target under the same parent, or stop for a different winner. An acknowledgment alone never rotates again. A dirty journey may require another write. The current slot stays intact during first repair. No additional database, persistent writer key, network dependency, schema bump or lock timeout is needed.

## Rollback and verification

Stop all writers and export each live journey. Preserve both v4 slots, older pairs and the pre-upgrade export in a separate copy of the profile. Use a compatible schema-4 reader on copies for diagnosis. The earlier pre-reinforcement build needs an original pre-upgrade export. A code rollback cannot restore overwritten data.

Run Node 24 from the repository root. Use a separate checkout of `fb8dbabcd04ccf51e4a90c43abc9e77c12662222` in `.f0511` for the baseline. Build both checkouts with `node build.mjs` and `node tools/standard.mjs`. Compare Standard bytes. Run `node tests/freshness/matrix.mjs --control`, then repeat without the flag. The control must reproduce 8/20 and 4/32. The candidate must pass 20/20 and 32/32. Run `node --test tests/freshness/*.test.mjs` and `node --expose-gc tests/freshness/profile.mjs`.

With Chrome available, `node tests/freshness/browser.mjs` uses disposable profiles on the offline file and loopback origins. Each case checks a shared marker, exercises the UI, shuts down the browser and compares the reopened slots before continuing. The clock advances only in a visible document. The browser test captures portable bytes before download. The separate integrity suite verifies the actual downloaded files. The Classic host and Standard use independent save systems.
