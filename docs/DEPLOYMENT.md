# Deployment

## Docker Compose

Two services: **`web`** (Next.js standalone) and **`signaling`** (`server/signaling.ts`).

```bash
cp .env.docker.example .env
docker compose build
docker compose up
```

| Variable | Purpose |
|----------|---------|
| `WEB_PORT` | Published host port for the Next.js PTT UI (default **`3010`**; avoids `:3000` when another site uses it) |
| `SIGNALING_PORT` | Published port for WebSocket + `/health` (default `8787`) |
| `NEXT_PUBLIC_SIGNALING_URL` | **Build-time** WebSocket URL embedded in the client. Must be reachable from each user’s browser (e.g. `ws://localhost:8787` on the same PC, or `ws://your-tailnet-host.ts.net:8787` for other devices). |

After changing `NEXT_PUBLIC_SIGNALING_URL`, rebuild the web image: `docker compose build web`.

Images:

- [`Dockerfile`](../Dockerfile) — multi-stage Next production build (`output: "standalone"`).
- [`Dockerfile.signaling`](../Dockerfile.signaling) — production dependencies + `tsx` runner for the signaling server.

Health: Compose waits until signaling’s container healthcheck (`GET /health`) succeeds before starting `web`.

### Tailnet central server (example: nxcore `100.115.9.61`)

When every device is on Tailscale and the **browser** should talk to signaling on that host:

- Set `NEXT_PUBLIC_SIGNALING_URL` to `ws://100.115.9.61:8787` (or your host’s MagicDNS name + port), then **`docker compose build web`** (or `docker build --build-arg …`).
- Publish signaling on that host port (`8787` is a good default; avoid ports already bound on the server).
- Default **`WEB_PORT=3010`** maps the PTT app off **`:3000`** when that port is used by another Frontier HTML site. Override in `.env` if `3010` is taken.
- **Signaling only** (no `web` service): `docker compose -f docker-compose.signaling.yml --env-file .env up -d --build`

Full walkthrough for nxcore: [nxcore-tailnet.md](./nxcore-tailnet.md) (includes SMB `\\100.115.9.61\acos\Apps\aerocaller\wt` ↔ `/srv/ACOS/Apps/aerocaller/wt`).

## Frontend (Next.js)

Build a production bundle with `npm run build`, then run `npm run start` behind any HTTPS reverse proxy your tailnet can reach. Set `NEXT_PUBLIC_SIGNALING_URL` to the WebSocket endpoint clients should use (for example `wss://signaling.your-tailnet.ts.net`).

Ensure the host serves:

- `/manifest.webmanifest` and `/sw.js` (from `public/`)
- Same-origin or CORS-safe static icons

## Signaling server

The Node process in `server/signaling.ts` exposes:

- `GET /health` — plaintext `ok` for connectivity probes
- WebSocket — room protocol per [SIGNALING_SPEC.md](./SIGNALING_SPEC.md)

Run with `PORT=8787 node --import tsx server/signaling.ts` or `npm run dev:signaling`. Bind only to tailnet interfaces in production (for example the Tailscale IP or loopback behind a tailnet-aware reverse proxy).

## Pairing model

Rooms are keyed by opaque channel id (string). Exactly two peers per channel negotiate WebRTC; a third join receives `room_full`. No STUN/TURN is configured—paths must be directly reachable (tailnet or LAN).
