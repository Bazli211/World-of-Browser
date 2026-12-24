# World of Browser · private co-op protocol 3

This is the experimental Frontier protocol. Classic v1 and v2 continue to use their original host. The [complete illustrated exchange](coop-3.json) is a JSON array with fictional room, epoch and controller values. Its keyframe contains every allowed field. Run `node --test tests/large/transcript.test.mjs` to reproduce it from the host and apply its frames through the browser decoder.

## Join and poll

Open the host entry at the origin printed by the operator. The random invitation starts in the fragment. The page removes it before contacting the room. A same-tab reload can resume using session storage. Every exchange uses same-origin `POST /sync`, `Content-Type: application/json`, an exact content length of 1 to 1,024 UTF-8 bytes and a bearer invitation. The transcript deliberately omits headers. Request compression and chunked bodies are refused. Response bodies use identity or gzip level 1. The browser runs a single poll at a time, waits 95 ms after completion, times out at 3 seconds and waits 1 second before reconnecting.

The first request includes `protocol`, `manifest` and `join`. Send an empty join string on first use, the current controller for a reconnect or the conflict offer after explicit takeover. The host chooses the actor from the invitation. There is one live controller per seat. The join response returns the seat, an opaque controller, processed sequence, pending flag, committed and durable ticks, and a binding. The binding combines the protocol, manifest digest, random room ID, fresh host epoch, hero ID and controller generation. Room IDs are independent of geography. The manifest covers Classic rules revision 1, the E.2 portable codec, Basin generator 2, wire revision 1, base definitions, skills, Ember, Moonrise and Wayfarer. Update both ends together.

Send those two version fields and the following poll fields on every subsequent exchange.

| Field | Meaning |
| --- | --- |
| `binding`, `control` | Exact session values. A takeover or restart fences old polls. |
| `rev`, `cursor` | Last fully applied view and last consumed visual event. Use zero for initial synchronization. Request a keyframe with revision zero while retaining the event cursor. |
| `part`, `index` | Empty string and zero, or the current transfer identifier and next part number. |
| `input` | Null or a replaceable sample with increasing `n`, context `ctx` and action `a`. |
| `order` | Null or an immutable numbered head with `seq`, observed `rev`, `ctx` and `cmd`. The first sequence is 1. |

An action is one of four shapes. Supply unit cardinal or neutral `dx,dy` with boolean `attack`, a `goal` point, a visible `travel` gate ID, or a visible creature slot `prey` with its `life` number. The epoch, context generation, area, slot and incarnation together identify a target. Each respawn changes the incarnation. Movement expires after 600 ms. Context changes clear motion and targeting. Coordinates are integer tiles within the actual region or 15 × 9 ring. A distant click never loads an extra page.

Numbered commands include `burst`, `trial`, `guard`, `power`, `ward`, `fury`, `contract`, `abandon`, `pact`, `drink`, `forge`, `sell`, `buy`, `learn:<node>`, `slot:<slot>:<node>` and `cast:<slot>:<node>`. For example, `cast:0:wob.base:lance` must match the observed and current equipped skill. The server evaluates the ordinary rules. The browser exposes a subset for the playtest. Public clients never submit stats, world state, elapsed time, rewards or expansion code.

## Response and recovery

| Field | Meaning |
| --- | --- |
| `b`, `r`, `base` | Binding, new revision and prerequisite revision. A null base replaces the entire view. A delta must be the immediate successor of the applied revision. |
| `t`, `d` | Committed simulation tick and last verified disk tick. The latter can lag. |
| `a`, `o` | Last processed sequence and recorded outcome. A terminal rejection advances the sequence. A retry can retrieve the earlier outcome. |
| `n`, `f` | Recovery notice and up to 64 local visual events, identified by controller binding and increasing `i`. Old effects expire after 15 ticks. |
| `v`, `h` | Full view or edits and a deterministic consistency check over the reconstructed view. This check detects cache damage. Transport protection comes from the private network policy and optional TLS. |

A full view contains `ctx`, `area`, `entities`, `pages`, `self`, `crowns` and `shots`. The overworld adds `gates` and `fields`. An arena has no map pages and includes `age`, `pulse` and `cast`. A shot includes just its leading tile. The browser never receives a complete shot path or attacker metadata from an excluded area. A removed creature is simply absent. The host supplies all reward changes through private self state.

Within a delta an absent field stays unchanged. Present scalar values, objects and lists replace the previous value, including empty lists. Page and entity dictionaries use triples of key, prior marker and replacement. For pages the marker is a prior version or null for an addition. For entities it is a presence boolean. Null replacement removes a key. Page keys are `cx,cy`. Cell strings contain up to 32 rows, padded on the right with spaces. A row always has stride 32. In a 1,000-square Basin the last valid cell is offset 231 of page `31,31`. Padding is outside the world.

The server retains one acknowledged and one pending view per seat. Repeating a request can resend the same revision or produce a newer keyframe. Ignore duplicates. Check context, monotonic tick, page membership, prior versions, object coordinates and reconstructed checksum on temporary state before publication. A newer revision at the same tick is valid. An invalid delta requests a fresh keyframe. An arena transition, fall, crossing or new controller replaces the previous context.

Each response is limited to 65,536 bytes on the wire and 262,144 decoded bytes. A larger keyframe travels in up to six base64 parts of at most 60,000 characters, with one assembly per seat and a five-second lifetime. Validate the combined length, identifier and full view before replacement. Expired assemblies restart. Ordinary play usually needs one part.

The browser queues at most 32 actions including its numbered head. The server holds one unresolved command and 32 results. A changed payload with an old sequence or a future gap gets HTTP 409. A duplicate outside the retained window returns `resync`. A stale controller or invitation gets 403. Malformed input gets 400. A transient terrain abort consumes no sequence. The example shows a lost Burst outcome, a duplicate with the same outcome, a new cast rejected during cooldown, and a restart from the earlier verified tick. A restarted room requires a new link and new sequence space.
