# F05.1 · Camp workshop

Open **J → Camp workshop** within one tile of your home camp in the current region. Check the hero, current rank, next bonuses and ore remaining. Confirm once for one permanent rank. A rejected purchase spends nothing. You can preview the workshop elsewhere. A duel must end before you can buy.

| Rank | Ore invested | Field bonus | Arena bonus |
| --- | ---: | ---: | ---: |
| 0 | 0 | 0 | 0 |
| 1 | 3 | +2 | +1 |
| 2 | 6 | +4 | +2 |
| 3 | 9 | +6 | +3 |

The hero keeps each rank through retirement, dormancy, changes of allegiance and reclamation. Showing or hiding the blade is a local appearance preference. Every second kill still yields ore. Boss ore is counted separately. An autonomous character needs both a visit to camp and an eligible turn. A large ore balance does not by itself trigger a purchase or a trip home.

## Save transfer and rollback

For unreadable slots, duplicate fields or interrupted recovery, follow the [Classic recovery guide](save-integrity.md).

1. Stop all writers. Keep the old game, a portable export, and a separate copy of any room file or directory. Use the same edition. Keep your backup outside browser storage.
2. Open the old world with the new edition. World schema 4 carries the previous paid rank on each hero. For example, a rank-one blade with five ore becomes reinforcement 1/3 with five ore. Buying the second rank leaves two ore. No purchase runs during conversion. Nothing assigns a Soul Rune.
3. Classic writes new slots. Standard opens a new world copy on upgrade. The original remains in Saved worlds, marked **Pre-upgrade original** by the new build. Track the short copy ID shown there, since names and ticks can match. Save and reopen the new copy before continuing. Export again if browser space runs low.
4. Classic hosts keep the original file with a migration suffix such as `.pre-v4`. Standard hosts preserve the original generations under `before-v4`. Keep this archive separate from the running server. Verify the restored tick and both heroes before inviting a guest.
5. To go back, export new progress separately and stop the host. Run the earlier game with the **original** export or a fresh copy of the old room. With the earlier Standard browser, select the original ID. Later purchases and play cannot load in the old version. Never replace the original backup with a converted copy.

## Shared rules and networking

`src/reinforcement.ts` checks the live hero, rank, existing duel, home camp and funding before a single debit. The combat functions consume only this one rank. Older saves follow their normal upgrades before the schema 3 to 4 conversion. The loader validates all ranks and rejects mixed fields, missing values and unsupported versions. Generated checkpoints retain the existing geography format and portable checksums.

Use clients from the running host. Classic keeps numbered commands on `wob-coop-2` with content ending in `world@4`. Legacy unnumbered controls cannot buy reinforcement. Standard uses `wob-coop-6`. A quote binds the expected rank to the player. The server checks it again when executing. Refresh stale clients and check the current balance after a reconnect. A room that loses power may resume at its previous verified checkpoint.

## Reproduce the comparison

Use Node 24 and separate clean checkouts of accepted main at `2d6e144` in `.accepted` and RC1 at `c6db13c` in `.rc1`. The Game tests workflow pins the full commits. Build both editions with `node build.mjs` and `node tools/standard.mjs`. Run `node --test tests/forge/*.test.mjs` and `node tests/forge/performance.mjs`. Run each panel of `bash tests/forge/economy.sh 0` through panel 11 in its own clean workspace. The panel compares the complete accepted and candidate rows before reporting RC1 separately. Treat the region-wide hunter as a stress test. It knows positions outside normal vision.

The G.2 cap described the earlier distribution experiment. Its accepted build stays pinned. Current hard limits are 200 KiB Classic and 500 KiB Standard. Review growth above 4 KiB and 8 KiB respectively for this change. No network access is needed to play solo.
