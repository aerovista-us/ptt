# AeroVista Frontier

Private push-to-talk for trusted devices on your Tailscale tailnet. Next.js App Router UI, host-only WebRTC audio, and a small `ws` signaling server for in-room SDP/ICE relay.

On **nxcore**, this repo is often edited via SMB as `\\100.115.9.61\acos\Apps\aerocaller\wt`, which is the same tree as **`/srv/ACOS/Apps/aerocaller/wt`** on the server ([details](docs/nxcore-tailnet.md#paths-smb-share-vs-nxcore-disk)).

## Requirements

- Node.js 20+
- Two browsers/devices on the same tailnet or LAN (no TURN/STUN)

## Environment

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_SIGNALING_URL` | WebSocket URL for the client (default `ws://localhost:8787`) |
| `NEXT_PUBLIC_FEATURE_MANUAL_PAIRING` | Set to `true` to show the legacy paste-SDP pairing panel |
| `PORT` | Signaling HTTP+WS listen port (default `8787`) |

## Scripts

```bash
npm install
npm run dev              # Next.js dev server
npm run dev:signaling    # WebSocket signaling + GET /health
npm run dev:all          # Signaling + Next (concurrently)
npm run build            # Production build
npm run test             # Vitest unit tests
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [docs/SIGNALING_SPEC.md](docs/SIGNALING_SPEC.md) for tailnet deployment notes.

## Docker Compose

```bash
cp .env.docker.example .env
# Edit NEXT_PUBLIC_SIGNALING_URL if clients are not on the same machine as localhost
docker compose build
docker compose up
```

- **Web (PTT UI)**: `http://localhost:3010` by default (`WEB_PORT`; compose sets `PORT` inside the container to match, so logs show **:3010**, not :3000)
- **Signaling**: WebSocket + `GET /health` on port `8787` (override with `SIGNALING_PORT`)

`NEXT_PUBLIC_SIGNALING_URL` is baked in at **image build time**; it must be a URL browsers can open (not `ws://signaling:8787` unless you terminate TLS/ws on a public hostname that maps there). Rebuild `web` after changing it.

**Tailnet hub (e.g. nxcore `100.115.9.61`):** PTT UI **`http://100.115.9.61:3010/`**, signaling **`ws://100.115.9.61:8787`** (see [.env.nxcore.example](.env.nxcore.example)). Host **`:3000`** is treated as a different Frontier HTML site — this stack defaults **`WEB_PORT=3010`**. Bring-up: [docs/nxcore-tailnet.md](docs/nxcore-tailnet.md). SSH: `ssh glyph@100.115.9.61 'bash /srv/ACOS/Apps/aerocaller/wt/scripts/nxcore-up.sh'` (full stack) or append `signaling` for signaling-only.

## License

Private / AeroVista internal use unless otherwise stated.
