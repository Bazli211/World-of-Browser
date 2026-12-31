# World of Browser · Private rooms

## Playing together

Ask the person running your group's site for its HTTPS address. Only the player hosting the world needs the private host pass. Use a trusted site on a network where private games are permitted. Both players need an active tab with a working WebSocket connection. This mode works independently of the downloadable file's browser test.

1. Rowan opens the site, chooses **Host a world** or **Continue a world**, and enters the host pass. **Create private link** opens one guest seat.
2. Send the complete link privately to Mira. Treat it like a key. Anyone with it could take her seat. Keep the game tab visible.
3. Mira opens the link and presses **Join as Mira** within five minutes. If a messenger strips part of the link, use **Join a friend** on the same site and paste the original link. There is no reply code.
4. Check for a map and increasing ticks. Click to move or use WASD. If one person leaves, the host can choose **New invite**. Old links cannot reconnect.
5. Rowan chooses **Export backup** and **Save & close**. Shared saves live in the host's browser profile for that address. To move from the downloadable launcher or another browser, export the two-player backup there, then choose **Continue a world** and import a copy on the new site. Keep the original until you verify the copy.

If the site or room is unavailable, ask the operator to check the service. Check network permission with the network owner. An expired or already used link needs a fresh invitation. For offline play keep the standalone file.

## Operator setup

This optional adapter has no preconfigured public endpoint. The browser runs the world. A Cloudflare Worker serves the page and a Durable Object forwards game packets. Deployment requires a provider account and may incur charges. Check [usage and pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) and set account alerts before publishing. Use a dedicated origin for a small trusted group. Plan for a publicly reachable page and endpoint even though hosting requires the pass. Apply provider-side rate limits to connection attempts, monitor usage and disable the service when finished.

From a source checkout with Node 24, run `node launcher/build.mjs` to generate `rooms/game.txt` and then enter the `rooms` directory. The operator ZIP already includes the generated page beside `wrangler.jsonc`. Use that directory directly. Only the operator needs tooling.

For a local preview, create a temporary `.dev.vars` file containing `ROOM_PASS=` followed by a fresh random 32-character value. Keep this file private. Run `npx wrangler@4 dev --local --ip 127.0.0.1 --port 8787`, open http://127.0.0.1:8787 in two separate browser profiles on that computer and follow the steps above. Remove the temporary file afterwards.

Only after the owner approves publishing, choose a unique Worker name in `wrangler.jsonc`, check the account and target, then run `npx wrangler@4 deploy` and `npx wrangler@4 secret put ROOM_PASS`. Enter a new random private host pass of 24–128 characters interactively. Never use an account password or API key. The service refuses to serve the game until configured. Verify two browsers on the resulting HTTPS address before inviting others. Rotate the pass with the same secret command if disclosed. Do not distribute the operator files with any secrets. No player needs a command line or account.

## Boundaries and rollback

- One deployment allows eight hosting sockets and 24 simultaneous sockets including handshakes. The service checks origin, build and ticket. A connection has ten seconds to introduce itself. Inactive seats expire. A long background suspension can end a session.
- The URL fragment carries a random ticket and encryption key. The page clears the fragment on arrival. The key stays in the browsers in normal use. The service verifies the pass and handles the ticket. In play, ordered messages use Web Crypto AES-GCM with direction, build, ticket and sequence bound to each packet. The operator serves the code and must be trusted. Browser history, clipboard and chat services can expose links. The provider can observe network metadata, timing and sizes. Do not log or share private links or pass values.
- No persistent game database or player analytics. Temporary connection metadata is attached to sockets. An alarm schedules cleanup. The service has no world backup. Changes to the site address can make old browser storage unavailable.
- To roll back, export and close first, then retire the endpoint or restore the previous approved deployment. Reopen a copy in the direct launcher and create fresh codes. No save migration is required.
- To repeat browser CI from the source root on Linux, install the test-only Playwright and Wrangler versions from the private-rooms workflow, install the browser engines, and run `GUEST=webkit bash tests/friends/run-rooms.sh`. Repeat with firefox and chromium. This only uses local workerd. WebKit coverage does not establish Mac Safari compatibility.
