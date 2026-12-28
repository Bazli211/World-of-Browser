# F05.1.1 · Recovering Classic saves

A Classic checkpoint has two layers. A revision identifies a slot, and a string inside that slot holds the world. Earlier readers could discard the first occurrence of a repeated field during JSON parsing. Even an intact backup could then be rotated out. The reproduction uses deliberately damaged local data. The ordinary game writer produces unique names.

## If a warning appears

1. Keep both browser slots, your portable files and any room directory. Stop other writers. In Classic, check the character, day and progress offered on the title screen before you continue.
2. A damaged slot is skipped. Continuing from the valid copy writes into the damaged slot first. Recovery can reuse its revision. A valid zero investment is legitimate. The game never guesses an earlier rank from your level or ore.
3. If saving fails, export the open world before closing. Resolve the storage issue and retry. If neither copy is valid, use an independent backup. Starting over is an explicit choice and can replace an existing slot.
4. Keep any newer-version world for its matching reader. A Classic room with ambiguous data must be restored from a verified copy before starting the host. Preserve its original and any temporary and pre-upgrade files.

## Reading and writing

The shared Classic reader parses each original string before migration or revision selection. An exact JSON round trip proves the normal compact writer lost no fields. Otherwise the reader walks the original JSON tokens, comparing decoded case-sensitive names within each object. Equal repeats are also ambiguous. Names inside text and names in distinct objects are independent. Repeated top-level world versions and detected future worlds block rotation, including a future world hidden by a repeated wrapper field. Semantic validation still runs on unique input.

Classic accepts at most 512,000 UTF-16 units of decoded world text. A selected file is limited to 512,000 bytes. The wrapper allows six units per escaped world unit and 64 for metadata. Noncanonical scans bound the stack at 128 containers. A native serialization depth error is rejected. Genuine historical saves remain well inside these structural bounds. Standard keeps its own canonical envelope and checksum rules.

Title previews do not write. A new file selection, cancellation or starting another world invalidates an outstanding preview. An unavailable slot blocks live writes. The existing independent pre-upgrade export can still be made. The writer verifies the next revision is safe and reads back the actual bytes. A failed write never authorizes replacement of the only verified source.

## Reproduction

With Node 24, put clean checkouts of F05.1 (`a7d73bd`) and the old schema-3 writer (`2d6e144`) in `.f051` and `.accepted`, or set `WOB_F051` and `WOB_ACCEPTED` to absolute directories. Build both editions in each checkout used by a browser harness. The browser check needs Chrome.

```sh
node build.mjs && node tools/standard.mjs
node tests/integrity/matrix.mjs --control
node tests/integrity/matrix.mjs
node --test tests/integrity/*.test.mjs tests/forge/*.test.mjs
node tests/integrity/browser.mjs
node --expose-gc tests/integrity/profile.mjs
```

The frozen matrix must reproduce 16/48, including both zero-rank copies after the first bad rotation. The candidate must pass 48/48. The performance comparison alternates readers on identical inputs, reports cold operations separately and compares both HTTP seats with the same seat on the previous engine. The late duplicate is expected to produce a different result. Browser blur timing includes actual local storage. The profile measures explicit save costs separately from simulation deadlines.

Classic is 196,735 bytes and Standard is 298,800. The repair adds 1,641 and 1,174 bytes respectively over F05.1. Classic is 1,217 bytes above the cumulative 4 KiB review point from the accepted main build. The extra code covers both layers, future-version protection, write failures and import feedback. Both hard limits remain unchanged at 200 and 500 KiB.

## Rollback and integration

Stop writers and duplicate the entire save or room directory before switching readers. Keep schema 4 with a verified compatible reader and work only on copies. The previous main build can resume a preserved pre-upgrade export with its matching schema. It cannot replay later schema-4 progress. A reader known to accept duplicate names is unsuitable for recovery.

Independent acceptance and owner approval are still required. Recheck ancestry, the candidate tree and CI before a fast-forward. Preserve branch names and version metadata.
