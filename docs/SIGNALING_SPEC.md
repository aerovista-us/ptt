# Signaling protocol

Transport: WebSocket text frames containing a single JSON object per message.

## Client → server

### `join`

```json
{
  "type": "join",
  "channelId": "Frontier Main",
  "peerId": "uuid-stable-per-tab",
  "displayName": "Ranger"
}
```

- `channelId` max 64 chars, `peerId` max 128, `displayName` max 40.
- If the room already has two distinct peers and this `peerId` is new, server responds with `{ "type": "error", "message": "room_full" }` and does not add the peer.
- Re-`join` on the same socket replaces membership (useful after a logical `leave`).

### `leave`

Removes the peer from its current room without closing the WebSocket. The client should send `join` again to re-enter.

### `sdp-offer` / `sdp-answer`

```json
{ "type": "sdp-offer", "sdp": "<string from RTCSessionDescriptionInit.sdp>" }
```

Relayed only to the other peer in the same `channelId` when exactly two peers are present.

### `ice-candidate`

```json
{ "type": "ice-candidate", "candidate": { ... } | null }
```

Trickle ICE relay. `null` candidate indicates end-of-candidates (optional).

## Server → client

| `type` | Purpose |
|--------|---------|
| `welcome` | Echoes assigned `peerId`. |
| `room-state` | `{ channelId, peers: [{ peerId, displayName }] }` broadcast on membership changes. |
| `pair-ready` | `{ isOfferer, remote }` when two peers are in the room; offerer is lexicographically smaller `peerId`. |
| `pair-blocked` | `{ reason: "waiting" \| "room_full" \| "left" }` when negotiation cannot proceed. |
| `sdp-offer` / `sdp-answer` | `{ from, sdp }` relayed from peer. |
| `ice-candidate` | `{ from, candidate }` relayed from peer. |
| `error` | `{ message }` for protocol or capacity errors. |

## 1:1 rule

Negotiation is defined for exactly two peers. With fewer than two, clients should idle; with more than two, the server rejects additional distinct `peerId` values.
