# Optional two-player hosting

The standalone HTML stays offline. To try the prototype on a single computer, use Node.js 24 and run the following from the repository root.

```sh
npm run host
```

The console prints private links for Rowan and Mira. Open them in separate tabs. Each link controls one seat. Keep them private. The host binds to 127.0.0.1 on port 8787 by default. The invitation is removed from the address bar after joining. Reloading the same tab reuses the session. Reopen the original link to reconnect from another tab. Stop with Ctrl+C. Restarting generates new links.

The server keeps a separate `hosted.wob.json` and saves every five simulated seconds and at graceful shutdown. Set WOB_SAVE to a dedicated filename to use another room. Back it up while stopped. The first version hosts two fixed heroes with the bundled maps. It has no client-side world import, pack changes, roster changes or character transfer. Closing a menu never pauses the other player. The server stops progressing after both seats disconnect for 2.5 seconds. A connected idle character can still be attacked.

The client submits actions by HTTP POST, then receives a complete snapshot about ten times per second on a low-latency connection. Movement uses the latest input. The browser holds up to 32 discrete commands per seat, assigns a sequence number to the first, and retries until the host acknowledges processing it. An acknowledgement means the command was evaluated under the current game rules. A cooldown or insufficient resources can still prevent its effect. Reloading the same tab uses session storage to resume an outstanding command when available. Run one tab per seat. Restarting the host ends both sessions. Legacy clients get a queue without retry deduplication. The host checks the invitation, origin, protocol, content version and allowed actions. It uses the same game simulation as local play. It accepts no client-supplied world or rewards.

## Trusted LAN testing

To run on another interface, set WOB_HOST to the host's reachable address, WOB_PORT if needed, and WOB_CERT and WOB_KEY to paths for a TLS certificate and matching private key. Use a certificate trusted by both browsers for the address in the invitation. Keep keys and shared saves outside the repository. The server refuses plain HTTP beyond loopback. Only share the friend link with your intended second player.

This is an experimental private room. It has no public lobby, account recovery, moderation, advanced traffic controls or internet deployment setup. Tests exercise loopback. Certificate setup, wireless latency, real device handoff and operation on a public network have not been verified.

## Switching browsers

Close the previous tab before opening its private invitation on another device. The new client reads the host's last processed sequence before issuing its first command. The host keeps the hero, position, region and progress. Commands still queued only in the old tab and cosmetic preferences do not transfer. Avoid two active tabs for one seat. Invitations expire when the server stops.

The hosted browser test starts two separate Chrome profiles and then reconnects the guest with an empty, phone-sized profile after travelling. It checks the resumed region and the next numbered command. CI runs these loopback tests on Linux and Windows. For a physical handoff, repeat with two devices on a trusted LAN and a trusted TLS certificate, and verify that a hunt accepted after reconnect is visible to the host.
