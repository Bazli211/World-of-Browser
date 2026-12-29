# Candidate milestones

## F06.1 · Autonomous survival and workshop visits

[Runescript field decisions](autonomous-survival.md) follow the accepted regional clock repair. The candidate retains existing combat and service rules. Review reinforcement pace and crown participation separately before integration.

## F05.1.1 · Save integrity review

[Classic recovery](save-integrity.md) protects both checkpoint layers and the only good copy during rotation. F05.1 and this repair remain gated together.

## F05.1 · Candidate for independent review

[Reinforcement and forge migration](reinforcement.md) moves the existing investment to the hero. G.2 through G.2.5.1 are integrated at `2d6e144`. A genuinely occupied destination can stop peaceful travel. Keep the encounter density observation and hunting review separate from migration. F06 will address Rune identity.

## Historical milestones

## v0.6.0-rc.1 · Release review

The F05 foundation passed independent review through [G.1](https://github.com/Bazli211/World-of-Browser/commit/c9b6c743a141d23d8993fa4908b58e261f19c551). The candidate packages the accepted Classic and Standard games, their Windows launchers and optional private hosting. [Release notes](../RELEASE-NOTES.md) cover which edition to open and how to protect older saves. Owner approval is still required for publication.

**G.1 closed WOB-F05-G-REV-01.** A guest taking over a traveller now ends that expedition on the hosted copy before the first checkpoint. Verified rooms from G are repaired once on startup. The review covered 24 abrupt process terminations, 72 reconnections and 12 guest identity and protocol cases. See [room recovery](standard.md#taking-over-a-traveller).

**G.2 at the time of first review.** [Basin encounter trials](encounters.md) retain the sixteen ordinary slots. Only newly created 256 worlds require a range-aware reader. Automatic walking on seed 118 and repeated hunting gains require follow-up before acceptance. F05.1 will address Soul Rune reinforcement and forge migration. Keep these gameplay changes separate from release verification.

The entries below describe earlier milestones at the time they were tested.

## Earlier baseline

[F05-E.2](checkpoints.md#a-verified-save-with-pending-cleanup) was reviewed on [ci/wob-f05-e2-checkpoint-cleanup](https://github.com/Bazli211/World-of-Browser/tree/ci/wob-f05-e2-checkpoint-cleanup). It starts from [E.1](https://github.com/Bazli211/World-of-Browser/commit/e9d3d4fc27504ec897e8e5620ad99cd70acb6524). Keep main at [0.5.2 RC2](https://github.com/Bazli211/World-of-Browser/commit/f77cda2762687042c23c62124e7ca920f21c0cce) until the owner approves promotion. Use Node 24, the four pinned trees and the [verification commands](verification.md). Run the offline game from index.html. Export before changing builds. Stop hosted rooms and copy their files too. Roll back with the prior HTML, matching host and untouched export. F05-A.1 adds automatic backups for political changes within envelope v3.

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

### After terrain access

F05-C generation and edge contracts → D distant autonomy and routing → E sparse persistence and discovery → F hosted large worlds → G playable geography release. Keep rune forging, techniques, teaching, wardrobe and optional story content separate. No changes to blade values, pack APIs, combat balance or production transport in this camera slice.

## F05-A.1 · Automatic rollback protection (0.5.2 RC2)

RC1 could rotate away both readable 0.5.1 snapshots after Continue and one more save. A hosted room with a changed political schema kept its envelope version and bypassed the backup. RC2 separates browser write locations and compares both versions for hosted migrations. See [browser recovery](../README.md#returning-to-an-earlier-version), [room recovery](hosting.md#civilizations-and-upgrades) and [failure tests](verification.md#upgrade-and-rollback).

The offline build measures 191,423 bytes, up 2,557 from RC1. It leaves 13,377 bytes under the limit. No balance, AI or simulation code changes. The 24-seed owner review found a river crossing in 0 of 24 single-gate worlds and 24 of 24 through-routes. Preserve the single-gate comparison for F05-D when evaluating exploration goals inside regions.

## F05-B · Bounded terrain access

The approved reference is RC2. [Architecture decisions](architecture.md#f05-b--bounded-terrain-access) and [reproduction steps](verification.md#f05-b-terrain-comparison) describe the query contract. Review each stage independently.

| Stage | Change and acceptance evidence |
| --- | --- |
| B0 | Compare RC2 state and ordered effects at each scripted tick. Verify mismatch diagnostics, two 305-tick returns and eight projectile reloads. |
| B1 | Guard points and keys before reads. Separate walking and sight. An intermediate run measured 38.9% overhead against the matched roster even though the absolute timing checks passed. |
| B2 | Reuse validated coordinates inside paths and avoid computing both keys for every movement collision. All 352 directed crossings, gate checks, spawn order and retry clocks matched. The next branch run measured 18.8% overhead. |
| B3 | Share live position and prey queries across actors and click selection. Preserve turn ownership, target ties, dormancy and reclamation. |
| B4 | Check projectile interception, caster departure, cooldowns, pushes and local fields. Keep the pinned combat definitions and field rules. |
| B5 | Exercise four page access patterns, cross-read candidate saves in RC2, and enforce the relative timing and build targets in CI. |

The original B5 file was 192,499 bytes, up 1,076 from RC2. That left 12,301 bytes below 200 KiB. The test adapter stores six authored pages for Reedwater. Across all access patterns the complete flood found 3,318 reachable cells in 3,938 reads with a peak queue of 52. With a single resident page, the same pass needed 1,449 loads and 1,448 evictions. This deliberately expensive case tests correctness. Do not use whole-region floods on generated terrain.

Local Node 24.24.0 sample, five warmed runs. Times are milliseconds per tick. Each batch averages 100 ticks. Runner variation matters, so use the final candidate run for the release decision.

| Engine | Batch median | Batch p95 | Batch p99 | Ordinary p95 | Day p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| v0.4.1 matched roster | 0.00984 | 0.01639 | 0.02565 | 0.02535 | 0.02797 |
| v0.5.1 | 0.01071 | 0.01875 | 0.02757 | 0.02832 | 0.17980 |
| RC2 | 0.01065 | 0.02116 | 0.02709 | 0.02850 | 0.16410 |
| F05-B | 0.01001 | 0.01899 | 0.02634 | 0.02649 | 0.15209 |

The 24-seed comparison reproduced the previous result on both engines. Every retired hero hunted in Reedwater. Single-gate travellers reached x 10 and never crossed. All through-route travellers crossed and reached x 76–78. Revisit this control in F05-D. Generation, persistent large areas and scoped networking remain outside this candidate. To roll back, stop the host and use matching RC2 files and a backed-up world. Keep exports before switching builds.

## F05-B.1 · Interrupted combat (F05-B-REV-01)

The [B5 review target](https://github.com/Bazli211/World-of-Browser/commit/5f8b5694840554515a8cd1dbdda3a39bfa82d09f) could commit cooldowns, mastery and field marks before an Air push reached an unavailable page. An interrupted bolt could leave an empty path rejected by save validation. This was reproduced with the optional reader. Existing authored worlds use validated rows.

The [tick boundary](architecture.md#f05-b1--retry-a-failed-terrain-read-at-the-tick-boundary) now protects the entire step when a reader is attached. [Recovery checks](verification.md#f05-b1--interrupted-combat) exercise both immediate and save-based retries. The standalone HTML measures 193,385 bytes, up 886 from B5 and 1,962 from RC2. This leaves 86 bytes of the F05-B allocation and 11,415 bytes below 200 KiB. F05-C and release approval remain separate decisions.

## F05-C1.1 · Reachability candidate

This branch starts at [B.1](https://github.com/Bazli211/World-of-Browser/commit/978458e9ffc7e635607a3f2ee196062155b1a15e). It carries the frozen experiment, incremental walking index, landing checks, autonomous controls and recovery gates. It leaves procedural population out of the playable build. Keep B.1's full transaction until a separate staging study shows a consistent improvement.

The eastern objective is a test option for a single excursion. F05-D still owns long journeys, goal selection and long-term exploration. F05-E owns generated saves and terrain deltas. F05-F owns scoped hosting. Keep the 80 × 48 legacy flood bound and the current pack validator. See [architecture](architecture.md#f05-c11--walking-areas) and [reproduction](verification.md#f05-c11--reachability).

## F05-C1.1 · Lair occupancy follow-up

The [boss preservation repair](https://github.com/Bazli211/World-of-Browser/commit/d9fef69268c3ec4b43bc54adc786a5e48846b5a0) passed independent review. The separate [lair checks](verification.md#f05-c11--occupied-lair-checks) cover installation, respawn and collision handling before experimental geography becomes playable. The standalone candidate measures 191,069 bytes, leaving 13,731 bytes under 200 KiB. Keep the current transaction model. Generated saves and independent destination discovery remain separate milestones.

## F05-C2 · Seeded basin candidate

The [reviewed lair candidate](https://github.com/Bazli211/World-of-Browser/commit/fd9563c26a35f31e60e7dac8ffa4e3e90141ba18) already contains C1.1-A through E, expansion boss preservation and occupied lair recovery. Keep the synthetic v1 benchmark and its original failures reproducible.

[Generator v2](../src/landscape.ts) adds a regional plan, seam crossings, stable feature ownership and habitat records. The separate [Frontier Atlas](verification.md#f05-c2--basin-and-atlas) lets reviewers inspect the actual seeded terrain. Existing packs, combat, host, save formats and the shipped game remain unchanged. The candidate still needs release approval.

F05-D uses the crossing pairs to connect local walking groups and tests autonomous site selection, movement, rerouting and encounter ownership. A connected site alone does not prove that a traveller can find a long route. Keep generated saves, hosted large regions and general play gated on E, F and G respectively. Habitat pressure, recovery and migration become simulation rules in F09.

## F05-C2.1 and D · Experimental expeditions

Start from [C2](https://github.com/Bazli211/World-of-Browser/commit/415de4a1eb774f4f102538ec520dac3bde93656c). C2.1 makes the closest marker win within seven tiles in the separate atlas. Ties keep declaration order.

| Stage | Evidence for review |
|---|---|
| D0 | Frozen C2 river and review-deadline controls, alongside the Reedwater controls |
| D1 | Retired heroes complete the detour and the return with only an endpoint in 26 worlds |
| D2 | Independent trip intent survives routine reviews, including the deadline at tick 704 |
| D3 | Travellers react to closed and reopened crossings, occupancy and failed reads |
| D4 | First trips of all three personas in 24 idle-player worlds, including a retreat |
| D5 | Off-screen pursuit, competing attacks, one reward, shared arrivals and crown duels |
| D6 | News and memories reconstruct an actual discovery and return after cache eviction |
| D7 | Test snapshot recovery, four page modes, roster limits and C2 replay comparisons |

The [walking rules](architecture.md#f05-d--experimental-expeditions) apply to the experimental v2 loader. The D7 authored game measured 191,266 bytes. That left 13,534 bytes within 200 KiB. It excludes the experimental modules and separate atlas. The [checks](verification.md#f05-d--expedition-checks) distinguish assigned routes from spontaneous discovery. F05-E must define save validation and migration for plan identity, changes, trips and observations. F05-F must validate scoped hosting. F05-G still owns playable rollout and its build budget.

## F05-D.1 · Expedition integrity

The [D7 review target](https://github.com/Bazli211/World-of-Browser/commit/ab885a537ab92449cc580e77bc6bc08e7386bfad) could stop time when an isolated lair or camp became due. First contact with a bridge also inflated the Warden crossing count. Keep release and F05-E gated on review of this repair.

| Stage | Scope |
|---|---|
| A | Check original walking connectivity and current tile validity for fixed recovery sites |
| B | Preserve isolated boss timers, lair separation and kill credit |
| C | Recover a fallen hero at the registered camp exactly once |
| D | Measure bridge contact, passage to the opposite bank and discoveries beyond it separately |
| E | Gate progress and exact recovery on 48 independent scenarios with both restoration paths |
| F | Interrupt reads, replay ongoing trips and restore the return journey after closing a bridge |

The authored build measures 191,422 bytes, 156 bytes above D7 and 13,378 below 200 KiB. No combat values or NPC preferences changed. The corrected 40-world Warden result is six bridge visits and zero crossings. The extended 52-world checks record nine visits and zero crossings. Hunter destination variety remains a future gameplay task. Repeat the [isolation checks](verification.md#f05-d1--expedition-integrity) with real generated saves in F05-E.

## F05-E · Generated world persistence

The [offline review harness](persistence.md) exercises E0 through E6 against D.1-F. The production game remains Classic. E0 pins the eight control journeys. E1 and E2 rebuild geography from versioned descriptors and sparse edits. E3 and E4 restore intentions, discoveries and every completed simulation step. E5 adds [IndexedDB recovery and portable copies](checkpoints.md). E6 covers compatibility, scale and audit evidence.

Do not advance main until owner approval. F05-F still owns scoped hosted synchronization and F05-G owns integration into playable worlds under the size limit. Physical-device LAN remains deferred.

## F05-E.1 · Persistence recovery hardening

The [recovery tests](verification.md#f05-e1--interrupted-checkpoint-recovery) combine damaged checkpoints, interrupted publication, writer changes and limited quota. Only the staging header changes. Published checkpoints, Classic saves and portable files retain their formats. The [recovery guide](checkpoints.md) covers pre-repair leftovers and loss of shared records. The soak shortcut now uses the full release duration. Independent review precedes F05-F. Main stays gated.

## F05-E.2 · Checkpoint cleanup recovery

A freezes the 48 blocked saves. B reclaims records after a verified publication missed cleanup. C bounds storage across repeated writer changes. D limits recovery to one retry after a confirmed quota abort. E compares real IndexedDB sessions across tabs and restarts. F checks older writers, save costs and the unchanged simulation. See the [reproduction commands](verification.md#f05-e2--checkpoint-cleanup-recovery). Independent acceptance and owner approval remain pending. F05-F has not started.

## F05-F · Large-region multiplayer candidate

E.2 was accepted for continued development with the Chrome quota limitation. F0 froze the E.2 controls. F1 bound the two permanent seats. F2 scoped map and arena views. F3 added atomic client updates. F4 committed inputs and effects with each tick. F5 added disk generations. F6 supplied the browser demonstration. F7 exercised faults, performance and paired replays. F8 documents the [operator flow](hosting.md#frontier--f05-f), [protocol](coop-3.md) and [verification](verification.md#f05-f--frontier).

This branch is for independent review. Keep main, tags, Classic and desktop packaging unchanged. Physical-device LAN and manual Windows gameplay remain separate checks. F05-G, public matchmaking, extra players, equipment conversion and Runescript are outside this candidate.

## F05-F.1 · Multiplayer input integrity

The follow-up candidate addresses trial movement from distant world pages and shortcuts for unavailable active slots. [Input verification](verification.md#f05-f1--multiplayer-input-integrity) covers both findings, historical replays and browser controls. The [rollback procedure](hosting.md#reverting-the-frontier-input-candidate) retains the original room. Independent acceptance is pending. Release approval remains a separate decision. F05-G stays deferred.

## F05-G · Playable procedural geography

F.1 is the accepted baseline at [6ba5abf](https://github.com/Bazli211/World-of-Browser/commit/6ba5abf75f0050e90e9d87812e5bd2ff000fb20e). [Standard](standard.md) is a separate browser build on the candidate branch. Keep main and F.1 available unchanged.

| Stage | Review surface |
| --- | --- |
| G0 | Reproduce the prototype, freeze Classic bytes and run both suites |
| G1 | Reject malformed edition switches and dependency cycles |
| G2 | Create fresh level-one worlds with a roaming, reclaimable second character |
| G3 | Render only the camera window and check pointer bounds |
| G4 | Track personal visits, crossings and stalls separately |
| G5 | Restore the correct copy, with verified saves and independent exports |
| G6 | Add local signs and training to the shared room, preserve Frontier |
| G7 | Check both Windows launchers and measure roster, traffic and memory costs |
| G8 | Repeat historical controls and submit evidence for independent acceptance |

The 256-square default is provisional. Playtest encounter spacing and reasons to explore before changing density. Classic keeps its 200 KiB limit. Standard targets 500 KiB. Expanded remains a 1–2 MiB proposal. Pack installation for generated worlds, forge migration, rune reinforcement and Runescript remain future work. No release or promotion is implied.

## F05-G.2.2 · Navigation consistency

The independent G.2.1 review added mixed attack schedules to the earlier fixed-input journeys. The [candidate checks](stabilization.md#navigation-consistency) cover the original reversals, live blockers, peaceful walks, portable copies, room controls and a real Chrome walk. Keep 256 as the default. Keep active hunting progression open for F05.1. Require independent acceptance before promoting a release.

## F05-G.2.3 · Terrain boundary navigation

The [boundary checks](stabilization.md#terrain-boundary-navigation) cover the second peaceful Sun Spire expedition, temporary blockages and crossing selection on both axes. Preserve the independent seed 809 saves, seed 311 mixed return and seed 318 retry case. Keep promotion on hold for independent review and owner approval.

## F05-G.2.4 · Small-world navigation

The independent G.2.3 review closed the seed 809 boundary failure and exposed two historical interruptions on 128-square returns. [Reproduction and recovery](stabilization.md#small-world-navigation-and-warning-accounting) cover seeds 1006 and 1007, both portable states, Chrome and two-seat travel. Stop the survey at the first warning on both policies. Keep 256 as the default, retain progression pacing for F05.1 review and reserve 1101–1124 for independent testing. Candidate only, pending acceptance.
