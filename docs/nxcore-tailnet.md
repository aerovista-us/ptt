# Frontier on nxcore (tailnet `100.115.9.61`)

This document is for **AeroVista Frontier PTT** — the Next.js + WebSocket app in **this** repository.

All clients run **in the browser on tailnet devices**. They must open WebSockets to a **tailnet-reachable address** (Tailscale IP or MagicDNS), not `ws://signaling:8787`.

## Two different “Frontier” things on nxcore

| Host port | What it is |
|-----------|------------|
| **`:3000`** | Another **HTML / marketing** site also called Frontier — **not** this repo. Leave it alone. |
| **`:3010`** (default) | **This** PTT app (Next.js UI). Compose sets **`PORT=${WEB_PORT}`** in the container so startup logs show **Network: …:3010**, not :3000. Set `WEB_PORT` in `.env` if `3010` is taken. |
| **`:8787`** (default) | Signaling WebSocket + `GET /health` for **this** app. |

Open the PTT UI at **`http://100.115.9.61:3010/`** (or your `WEB_PORT`). Signaling stays at **`ws://100.115.9.61:8787`** unless you change `SIGNALING_PORT` and rebuild the web image with a matching `NEXT_PUBLIC_SIGNALING_URL`.

## Paths (SMB share vs nxcore disk)

| Context | Path |
|---------|------|
| Windows SMB | `\\100.115.9.61\acos\Apps\aerocaller\wt` |
| nxcore (Linux) | `/srv/ACOS/Apps/aerocaller/wt` |

Edits over SMB land on nxcore under `/srv/...`. Run **Docker** on nxcore (or SSH there first).

## On nxcore — bring up for test

**Recommended: full stack** (signaling + Next.js PTT on host **3010**):

```bash
cd /srv/ACOS/Apps/aerocaller/wt
cp -n .env.nxcore.example .env   # skip if .env already exists
bash scripts/nxcore-up.sh
```

**One-shot over SSH** from your workstation:

```bash
ssh glyph@100.115.9.61 'bash /srv/ACOS/Apps/aerocaller/wt/scripts/nxcore-up.sh'
```

**Signaling only** (if you manage the Next container yourself):

```bash
bash scripts/nxcore-up.sh signaling
```

### Manual compose (same as the script)

```bash
cd /srv/ACOS/Apps/aerocaller/wt
docker compose --project-name aerovista-frontier-ptt -f docker-compose.yml --env-file .env up -d --build
curl -sS http://127.0.0.1:8787/health   # expect: ok
```

### If you changed `NEXT_PUBLIC_SIGNALING_URL` or signaling port

Rebuild the **web** service so the client bundle matches:

```bash
docker compose --project-name aerovista-frontier-ptt -f docker-compose.yml --env-file .env up -d --build --force-recreate web
```

### Smoke test

1. Open **`http://100.115.9.61:3010/`** (not `:3000`).
2. DevTools → Network → WS → expect **`ws://100.115.9.61:8787`** (adjust if you changed ports in `.env`).

## Port placement (reference)

Host **3000** is treated as **reserved for the other Frontier site**. This stack defaults to **3010** + **8787**.

If **3010** or **8787** is already in use on nxcore, set `WEB_PORT` / `SIGNALING_PORT` in `.env` and set `NEXT_PUBLIC_SIGNALING_URL` to the same tailnet host with the **signaling** port, then rebuild **web**.

## Optional: MagicDNS

`NEXT_PUBLIC_SIGNALING_URL=ws://nxcore.your-tailnet.ts.net:8787` — rebuild **web** after changes.

## TLS

If the PTT UI is served over **HTTPS**, use **`wss://`** for signaling (often via Traefik in front of nxcore). Plain **`ws://`** is fine with **`http://…:3010`**.

Over plain **`http://` to a tailnet IP** (not `localhost`), browsers use a **non-secure context**: `crypto.randomUUID`, `getUserMedia` (mic), wake lock, service worker, install prompt, and `navigator.clipboard` are missing or blocked. The app uses **fallbacks** where possible (peer id, copy-to-clipboard) and **skips** SW / install listeners when unsupported; **mic still requires HTTPS** on Chromium. Prefer **HTTPS** behind Traefik (or similar) for full PTT.

## SSH (optional)

`ssh glyph@100.115.9.61` then `cd /srv/ACOS/Apps/aerocaller/wt` and run `bash scripts/nxcore-up.sh`.
