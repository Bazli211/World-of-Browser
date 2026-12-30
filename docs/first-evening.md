# First evening in the Vale

## A practice copy

Run `node tools/standard.mjs` and `node tests/counter/starts.mjs` with Node 24 in the project root to recreate both starts. Open Standard.html, choose **Runescript → Import copy** and select either file in practice/. Each is a separate level-five world starting inside a crown trial. Your hero has pledged to the other faction. Origin and Soul Rune stay with you.

The clock waits for **Ready**. Arrow keys or a tap move you. Hold Space or tap Attack to fire. Q opens your signature aim. Choose a direction and Cast. The fight can end before the 24-second limit. Import the original file again to repeat or switch sides. Saved worlds can also reopen a paused fight with **Resume fight**.

For an ordinary adventure, start a fresh Runescript world instead. Each local copy is independent. Always export a backup before moving the HTML file.

## Meet at Ash Camp

Open Standard.html offline. Choose Runescript and try seed 21, Basin size 256. A Human starts with Breathcaller and a Demon starts with Emberheart. Your Rune stays with you even after pledging to another faction. Equipment only changes appearance.

1. Tap a visible creature or move with the arrows and hold Space. When you level up, check your points in Skills or the hosted Rune tree (K).
2. Try Focus or Brand. Choose Learn, then Equip in empty slot. Tap the technique, aim down an open lane and Cast. Give it two ticks before moving. Try a different direction if the lane is blocked.
3. Use Travel (M) to reach Basin, then Travel again to walk to Ash Camp. In a room choose To basin and Walk to Ash Camp. A check marks your own visit. You can get there first. A creature can block a path, so try backing up or another route.
4. Return home to spend three of your own ore per reinforcement at the workshop. Or keep exploring. Offline, Legacy lets you leave a hero roaming and read their history while playing a successor. Time passes only while the world runs.

## Two friends, one file

Open [Friends](friends.md) for a two-player adventure. The host sends an invite and the guest sends back a reply. The host keeps the world. Neither player needs a terminal.

## Optional dedicated private room

The host needs a project copy and Node 24. Run the following from the project root in a private terminal. No installation of packages is needed. The guest only needs a browser.

```sh
node tools/friends.mjs
```

This starts a separate Runescript room in .wob-runes. By default Rowan is the host, Mira the guest. Pick the seat printed by the terminal. Only share the Friend link with your guest. 127.0.0.1 works on one computer. Try separate browser profiles there first.

For a second device on an authorized trusted private network only, run `node tools/friends.mjs --lan-test YOUR_PRIVATE_IPV4` with the host adapter’s actual address. Plain HTTP exposes invitations and gameplay on that network. Never forward ports or disable network protections. Keep links, tokens, room folders and personal saves out of reports.

Time continues during menus. To reconnect, return to your own tab or reopen your link. Take control replaces that seat’s old controller. If the host stops, wait for a new private link. Only the host saves the room. Type `save` and wait for the confirmed tick, `export` for an independent copy or `stop` to save and close. On a failure, use `retry` or export before leaving. Restart with the same command in the same folder. Keep backups outside the project. See [hosting](hosting.md) for other options.

## Voluntary play

Try 10–15 minutes before reading combat analysis. Find one another, try a new technique, disconnect once and return. If playing alone, save, reopen and check your visit. No tracking or automatic upload. Keep your own notes and only share what you choose.

- Where did you first get stuck or need help?
- What trick did you discover that you would show a friend?
- If you played again tomorrow, what would you want to do next?
