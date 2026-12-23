# Optional two-player hosting

The standalone HTML stays offline. To try the prototype on a single computer, use Node.js 24 and run the following from the repository root.

```sh
npm run host
```

The console prints private links for Rowan and Mira. Open them in separate tabs. Each link controls one seat. Keep them private. The host binds to 127.0.0.1 on port 8787 by default. The invitation is removed from the address bar after joining. Reloading the same tab reuses the session. Reopen the original link to reconnect from another tab. Stop with Ctrl+C. Restarting generates new links.

The server keeps a separate `hosted.wob.json` and saves every five simulated seconds and at graceful shutdown. Set WOB_SAVE to a dedicated filename to use another room. Back it up while stopped. The first version hosts two fixed heroes with the bundled maps. It has no client-side world import, pack changes, roster changes or character transfer. Closing a menu never pauses the other player. The server stops progressing after both seats disconnect for 2.5 seconds. A connected idle character can still be attacked.

The client submits actions by HTTP POST, then receives a complete snapshot about ten times per second on a low-latency connection. Movement uses the latest input. The browser holds up to 32 discrete commands per seat, assigns a sequence number to the first, and retries until the host acknowledges processing it. An acknowledgement means the command was evaluated under the current game rules. A cooldown or insufficient resources can still prevent its effect. Reloading the same tab uses session storage to resume an outstanding command when available. Run one tab per seat. Restarting the host ends both sessions. Legacy clients get a queue without retry deduplication. The host checks the invitation, origin, protocol, content version and allowed actions. It uses the same game simulation as local play. It accepts no client-supplied world or rewards.

## Quick LAN test (no certificate setup)

Use this optional mode only on a trusted private network where you are authorized to host. HTTP is **unencrypted**: anyone able to observe or modify the traffic can steal an invitation or interfere with the game. Do not use it on public or unapproved networks, expose the port to the internet, or use it for sensitive information. No firewall or network policy is changed by the game.

From the repository root on the host computer, run:

```sh
npm run host -- --lan-test
```

On Node 22.13.1, this experimental command may also work (Node 24 remains the supported version):

```sh
node --experimental-strip-types host/server.mjs --lan-test
```

If several private IPv4 interfaces are available, choose your Wi-Fi or Ethernet address from the displayed list, for example:

```sh
node --experimental-strip-types host/server.mjs --lan-test 192.168.1.50
```

Keep the server running. Open the Host link on your own computer and send the Friend link to exactly one friend on the same authorized LAN. They need only their browser, not Node, the repository, a certificate or an account. The server binds only to the selected assigned private IPv4 address, checks the actual connecting device's subnet and HTTP Host, and still checks the private invitation and same-origin commands. Do not bind to a public address or forward the port. If the browser or network blocks the connection, consult the network administrator rather than weakening those controls. Press Ctrl+C to stop and revoke the invitations; regular localhost hosting and HTTPS hosting are unchanged.

## HTTPS LAN hosting (recommended outside brief testing)

To run on another interface with encrypted transport, set WOB_HOST to the host's reachable address, WOB_PORT if needed, and WOB_CERT and WOB_KEY to paths for a TLS certificate and matching private key. Use a certificate trusted by both browsers for the address in the invitation. Keep keys and shared saves outside the repository. The server refuses plain HTTP beyond loopback unless explicitly started with the restricted LAN test option above. Only share the friend link with your intended second player.

This is an experimental private room. It has no public lobby, account recovery, moderation, advanced traffic controls or internet deployment setup. Tests exercise loopback, validate LAN interface/subnet restrictions and attempt a private-interface HTTP test when the runner exposes one. Certificate setup, wireless latency, real device handoff and operation on a public network have not been verified.

## Switching browsers

Close the previous tab before opening its private invitation on another device. The new client reads the host's last processed sequence before issuing its first command. The host keeps the hero, position, region and progress. Commands still queued only in the old tab and cosmetic preferences do not transfer. Avoid two active tabs for one seat. Invitations expire when the server stops.

The hosted browser test starts two separate Chrome profiles and then reconnects the guest with an empty, phone-sized profile after travelling. It checks the resumed region and the next numbered command. CI runs these loopback tests on Linux and Windows. For a physical handoff, repeat with two devices on a trusted LAN and a trusted TLS certificate, and verify that a hunt accepted after reconnect is visible to the host.

## Crown protection in 0.4.1

Winning or defending a contested crown grants the host and guest 900 ticks (90 simulated seconds) before NPCs can automatically challenge them. The host identifies human-controlled seats from the authoritative controls for the tick. Neither an idle guest nor a reconnect changes the seat's status. NPC winners, defeated challengers and vacant title claims keep 300 ticks. The timer is saved and survives restart. Previously recorded deadlines keep their original values.

## Skill commands in 0.4

Use the server and page from the same checkout. Rooms still pin the base and Ember Reach. API 2 and 3 imports remain local. The built-in skill tree is available to both seats. The server evaluates numbered `wob-coop-2` commands in order for the authenticated seat. The client submits an intent and renders the next host snapshot. The command acknowledgement also advances when a legal request fails its in-game requirements.

| Command | Server checks |
| --- | --- |
| `learn:wob.base:block` | Level, path, prerequisite ranks, spending and eligibility outside a duel |
| `slot:0:wob.base:block` or `slot:0:` | Ownership and slot type. Active indices are 0–2, passive is 3. Empty ID removes equipment. |
| `cast:0` | Equipped active, cooldown and target on the current grid. The host determines all damage, timers and effects. |

Protocol 1 retains its old input subset. A sequence retry cannot buy a second rank or recast. Never share a room save as a client action. Back up older hosted saves before upgrading.

## Civilizations and upgrades

Use matching clients and host. Stop the old host before changing builds. On the first save that upgrades the room, the host creates an exclusive sibling file and checks it against the original. It verifies the staged room before replacing the live file. A current room needs no new copy.

| Prior format | Automatic copy beside hosted.wob.json |
| --- | --- |
| Envelope 1 or 2 | `hosted.wob.json.pre-v3` |
| Envelope 3 with political section 1 or 2 (0.5.0 or 0.5.1) | `hosted.wob.json.pre-civ3` |

An interrupted migration can reuse an identical backup. A different backup or changed source stops the upgrade. Preserve both files and restart with a separate room filename using `WOB_SAVE` if needed. Keep personal backups outside the host directory. A sibling copy cannot recover a lost disk or an upgrade already completed by RC1.

To roll back, stop the host. Keep the newer room and backup intact. Copy the backup to a **new** room filename, set `WOB_SAVE` to the copy and start the corresponding old host with its own matching clients. Keep the backup itself out of use as a live save. Invite both seats again.

The host controls one political clock. Seats 1 and 4 stay reserved, including while idle. New captains have no invitation. A guest sees their own character as active, while the host stores the guest in the original roster position. The council uses public stores for a human ruler and cannot change that player's allegiance. The Journal, Atlas, Crowns and biography views are read-only for political inspection. Refresh a panel to see newer decisions. Shared sessions still disable local handoff and content installation.

Both seats still receive complete snapshots. The server uses level-one gzip when negotiated and supports uncompressed responses. Clients that accept neither receive HTTP 406 before an action is queued. The browser decodes the response before normal save validation. The polling delay remains 95 ms after a reply. Larger worlds produce larger snapshots. See [traffic measurements](civilizations.md). Private IPv4 regression checks use two browser profiles on one machine. Real cross-device connectivity is a separate owner playtest.

### F04.3 protocol decision

The live host still serves complete snapshots and built-in maps via wob-coop-2. Its input parser uses a coarse 0–79 limit on both axes. Actual movement uses the active grid. Do not raise this bound to enable large maps. The [view prototype](roadmap.md) is separate. It needs capability negotiation, per-seat discovery, validated static definitions and a full resync path before adoption. Older hosts and clients should stay paired.

The F05-A camera follows each seat locally. Zoom, bars and arena layout are presentation state. A tap sends the existing world-space goal, gate destination or prey identity. Reedwater is an offline fixture. No extra map, seat or view protocol is accepted by the live host.

### F05-B · Shared terrain rules

Both seats still submit commands to the host. The server checks the envelope and the simulation resolves movement, prey, range, sight and impacts against the actor's current region. The host continues to send whole snapshots. There is no new coordinate format, transport negotiation, pack installation flow or room schema. Browser zoom and camera offsets never enter a world command.

The [two-seat checks](../tests/terrain/actors.test.mjs) exercise split views, simultaneous gate swaps and resume. The [paged replay](../tests/terrain/pages.test.mjs) covers guest travel during a crown battle. These are engine command streams. Run the separate HTTP, reconnect, LAN-interface and Chrome checks in the [verification guide](verification.md). Physical-device LAN play remains a separate manual check.
