# World of Browser

![A fire knight at sunset above the Vale](docs/vale.png)

A small, offline sandbox RPG. Start a second hero in the same world and your first can keep fighting, gain levels and become the ruler you have to beat.

## Play

1. Download [index.html](https://github.com/Bazli211/World-of-Browser/raw/refs/heads/main/index.html) and open the saved file in a modern browser. All code, artwork and sounds are included. If GitHub shows the source, select **Download raw file**.
2. Pick a name, Human or Demon, and one of four elements. Tap a monster to follow and attack it. Recover beside your faction's campfire.
3. At level 3, open **Crowns** to claim a vacant title or challenge the ruler. The simulation continues after you win.
4. Open **Legacy** and choose **Roam freely** or **Go dormant** before switching characters. Roaming heroes spend skill points and can gain or lose titles. Dormant heroes relinquish office and stop acting. You can reclaim either kind.

| Action | Controls |
| --- | --- |
| Move or chase a foe | WASD, arrow keys, or tap a destination or creature |
| Attack a nearby target | Hold Space or tap Attack |
| Burst around the hero | Q |
| Invest a skill point | K |
| Crowns and chronicle | C |
| Switch or reclaim a hero | L |
| Pause, help, sound, ASCII view, save export and import | Esc or Menu |

The prototype keeps one local world with up to eight playable heroes and two independent rivals. Time stops while the page is hidden, closed or in a menu. **Export world** saves a portable JSON file. Browser storage can be unavailable or tied to the file's path. Export before moving the game, replacing a world or clearing browser data. Use one tab per world.

## Develop

Use Node.js 24. No package installation is needed for the build or simulation tests. Edit the TypeScript in [src](src) and the [base content](content/base.json), then regenerate the standalone file.

```sh
npm run build
npm run check
npm run matchups
npm run soak
```

The build removes erasable TypeScript syntax. It does not run a static type checker. The optional `npm run browser` smoke test needs Chrome on the path as `google-chrome`, or the full executable path in `CHROME_BIN`. It uses a disposable profile.

Read [the prototype architecture](docs/architecture.md) for the simulation rules, limits and roadmap. See [verification](docs/verification.md) for reproducible checks. The game is an early single-player prototype. Multiplayer, external content packs, desktop packaging and pets remain future work.

[MIT license](LICENSE)
