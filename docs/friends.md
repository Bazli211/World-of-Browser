# World of Browser · Friends

Two people can play a Runescript world from one small HTML file. Send your friend a copy. Each of you opens it in a recent desktop Chrome or Edge browser. Save the file first and double-click it. Chat attachment previews won't run the game. Neither player needs Node, a terminal, an account or a game server. The optional unsigned Windows launcher opens the same page.

## First trip together

1. Decide who will keep the world. The host chooses **Host a world** and picks a Soul Rune for each hero. Try the suggested starting seed and map size. The host plays Rowan. The guest plays Mira.
2. Pick the same connection option on both computers. The host chooses **Make invite**, then **Copy invite**, and sends the whole code privately.
3. The guest chooses **Join a friend**, pastes the invite, selects **Make reply**, copies the reply and sends it back.
4. The host pastes that reply and chooses **Connect**. Keep both tabs open. Codes are one-time pairing messages. If one expires after five minutes, start a new connection.
5. Click the map or use WASD to walk. Tap a creature or hold Space to fight. Try B for your signature and K for your Rune tree. Look for Ash Camp together.

## Choosing a route

- **Same Wi-Fi** works on a local network that lets the two devices communicate. No outside server is configured. Copy the codes through a trusted channel. Guest networks may isolate devices.
- **Different Wi-Fi** tries a direct internet connection. Both players opt in to Cloudflare's public STUN endpoint. It sees your public address. Some mobile, corporate and home networks block direct connections.
- **Private TURN relay** is optional. Both players need a compatible relay address with a port, username and temporary credential from a provider they trust. Use only short-lived access, never a provider account password or an API key. The relay carries game traffic and might charge for service. No relay subscription or credentials are bundled. No router changes are needed. If neither direct play nor a relay works, try a shared network.

Use private messages with someone you trust. Codes contain network and pairing information. Never publish them. The game uses a WebRTC data channel. It does not ask for a microphone or camera, upload your save to a matchmaking service, or collect analytics. Keep the host tab active. Background tabs and sleeping devices can interrupt play.

## Save and return

The host's browser saves every 50 simulation ticks. The world can keep running if the guest leaves. The host can choose **New invite** to reconnect, or **Save & close** to finish. Use **Export backup** before closing, especially before moving the file, clearing data or changing browsers. Check that the download completed. Private browsing can discard stored worlds.

Next time, the host chooses **Continue a world** and the latest saved copy, then makes a fresh invite. A two-player Runescript export can also be imported here as an independent copy. Keep one agreed host and backup to avoid diverging copies. This browser stores shared worlds separately from solo. **Play solo offline** opens the Standard game in the same tab. Reload the launcher to return.

## Review and modification

Use the same build on both computers. The guest gets the ordinary second-seat game view. Treat a modded host like any other private game run by a friend. Source is MIT licensed. Keep the license with copies. For developers, Node 24 can regenerate Friends.html with `node launcher/build.mjs`. Run `node --test tests/friends/launcher.test.mjs` and, on a desktop with Chrome installed, `node tests/friends/browser.mjs`. The separate CI relay fixture is for testing only.

Network references include [Cloudflare STUN and TURN](https://developers.cloudflare.com/realtime/turn/) and [WebRTC TURN](https://webrtc.org/getting-started/turn-server).

## If a direct connection fails

**Test this browser** tries two peers on one device. A pass cannot test a second device's network. A local timeout does not prevent trying a [private room link](rooms.md) on a configured site. That edition exchanges encrypted messages through a WebSocket and needs no WebRTC, invite reply or game installation. The two editions use different invitations.

A connection report separates time since code creation from time since the host accepted the reply. The three counts describe local, public and relay candidates. A zero in the last position means no relay candidate was available. The report cannot identify a firewall rule or prove a tab switch caused failure. Share only the report, never your invitation or a relay credential.
