# AeroVista Frontier v2 — Product Blueprint & Documentation Pack

## 1. Product Overview

**AeroVista Frontier** is a private, tailnet-only push-to-talk communications platform for trusted AeroVista devices.

### Core Doctrine

* Tailnet required (Tailscale)
* No TURN / no STUN / no public relay
* No public guest access
* Direct peer audio only
* Push-to-talk first UX
* Mobile-first PWA
* Fast reconnect
* Clear operational states

### Product Positioning

**AeroVista Frontier**
*Private push-to-talk communications for trusted devices on the AeroVista tailnet.*

---

## 2. Product Pillars

### Privacy by Design

* Only devices already authenticated into the tailnet can connect.
* No internet fallback.
* No external relay services.

### Operational Simplicity

* One-tap join channel.
* Hold-to-talk / latch modes.
* Minimal setup.

### Field Reliability

* Wake lock support.
* Reconnect on drop.
* Clear signal states.

### AeroVista Design Language

* Dark tactical aesthetic.
* Neon accent highlights.
* Minimal clutter.
* Built for gloves / field use.

---

## 3. System Architecture

## Stack

### Frontend

* PWA (HTML / CSS / JS or Next.js)
* Tailwind UI system
* Service Worker for install + offline shell

### Backend

* NXCore hosted signaling server
* WebSocket signaling only
* Tailnet-only exposure

### Media

* WebRTC direct audio streams
* ICE host candidates only
* No relay fallback

### Network

* Tailscale tailnet
* MagicDNS support
* Device trust inherited from tailnet membership

---

## 4. Core User Flows

## Direct Call

1. Open Frontier
2. Device auto-registers
3. Select teammate
4. Connect
5. Hold to talk

## Channel Mode

1. Join Ops / Yard / Dispatch
2. Monitor audio
3. Press to transmit

## Reconnect

* Auto detect disconnect
* Attempt tailnet peer re-establish
* Notify user if unavailable

---

## 5. UX States

## Home / Ready

* Tailnet connected
* Channel shown
* Presence shown

## Pairing / Connecting

* Discovering peer
* Negotiating secure link

## Live

* Connected
* Mic armed
* Transmitting / receiving

## Failure

* Tailnet unavailable
* Peer offline
* Direct route failed

---

## 6. UI / Style Guide

## Visual Identity

* Matte black / midnight graphite base
* AeroVista teal glow accent
* Electric blue secondary accent
* Rounded tactical cards
* Subtle glass / panel depth

## Typography

* Headings: Inter / SF Pro bold
* Body: clean sans
* Status labels: uppercase microcopy

## Motion

* Soft pulse on TX
* Ripple halo when transmitting
* Minimal transitions (<200ms)

## UX Principles

* Large tap targets
* Minimal text
* high contrast
* one-thumb operation

---

## 7. UI Components

### Hero Header

* AeroVista mark
* device / channel identity
* connection health

### PTT Core

* large circular transmit button
* hold / toggle mode
* TX visual feedback

### Presence Rail

* online teammates
* status dots

### Channel Selector

* active rooms
* priority channels

### Diagnostics Drawer

* Tailnet state
* signal state
* peer latency
* packet loss (future)

---

## 8. File / Repo Structure

```text
frontier/
 ├─ app/
 │   ├─ page.tsx
 │   ├─ layout.tsx
 │   ├─ settings/
 │   └─ channel/
 ├─ components/
 │   ├─ PTTButton.tsx
 │   ├─ StatusBar.tsx
 │   ├─ ChannelList.tsx
 │   └─ PresenceCard.tsx
 ├─ lib/
 │   ├─ signaling.ts
 │   ├─ webrtc.ts
 │   ├─ tailscale.ts
 │   └─ audio.ts
 ├─ public/
 │   ├─ icons/
 │   ├─ manifest.webmanifest
 │   └─ sw.js
 ├─ docs/
 │   ├─ README.md
 │   ├─ DEPLOYMENT.md
 │   ├─ SIGNALING_SPEC.md
 │   └─ STYLE_GUIDE.md
```

---

## 9. README Template

# AeroVista Frontier

Private push-to-talk communications for trusted AeroVista devices.

## Features

* Tailnet-only secure voice
* Direct WebRTC audio
* No TURN / STUN
* PWA installable
* Channel support
* Presence

## Requirements

* Tailscale installed
* Tailnet access
* Modern browser

## Run

```bash
npm install
npm run dev
```

## Deploy

* Host frontend on NXCore or static host
* Host signaling on NXCore private network

---

## 10. Build Roadmap

## Phase 1

* polish current MVP
* remove manual pairing copy
* add signaling server

## Phase 2

* presence
* channels
* reconnect

## Phase 3

* dispatch features
* call logs
* secure voice notes

---

## 11. Final Look & Feel

Frontier should feel like:

* premium field radio
* tactical but refined
* calm / trustworthy
* purpose-built

Avoid:

* generic chat app visuals
* playful consumer UI
* clutter
* noisy gradients

Design inspiration:

* aviation cockpit discipline
* Poweramp polish
* Garmin tactical UI
* high-end comm gear

---

## Implementation status (2026-04-14)

Shipped in this workspace:

* **Next.js App Router** — `app/layout.tsx` (Inter via `next/font`), `app/page.tsx`, `app/globals.css` with Tailwind layers, `:root` CSS variables from `call.html`, body gradients, `.ptt-talking` halo helper.
* **Client UI** — `components/FrontierApp.tsx` (signaling-first WebRTC, optional manual SDP when `NEXT_PUBLIC_FEATURE_MANUAL_PAIRING=true`), `PTTButton`, `StatusBar`, `ChannelList`, `PresenceCard`, `DiagnosticsDrawer`.
* **Libraries** — `lib/types.ts`, `lib/audio.ts`, `lib/webrtc.ts` (host-only ICE, PTT track enable), `lib/signaling.ts` (WebSocket client, backoff reconnect, message parse helpers), `lib/tailscale.ts` (signaling `/health` probe), `lib/reconnect.ts`.
* **Signaling server** — `server/signaling.ts`: HTTP `GET /health`, WebSocket rooms by channel id, presence via `room-state`, 1:1 `pair-ready` + SDP/ICE relay; `PORT` from env (default **8787**); third peer gets `room_full`.
* **PWA** — `public/manifest.webmanifest`, `public/sw.js`, `public/icons/icon-192.svg`, `public/icons/icon-512.svg`.
* **Tests** — `vitest.config.ts`, `lib/__tests__/signaling.test.ts` (parse/serialize helpers).
* **Docs** — `docs/README.md`, `docs/DEPLOYMENT.md`, `docs/SIGNALING_SPEC.md`, `docs/STYLE_GUIDE.md`; root `README.md` with `dev`, `dev:signaling`, `dev:all`, `build`, `test` scripts.
* **Environment** — `NEXT_PUBLIC_SIGNALING_URL` (default `ws://localhost:8787`), optional `NEXT_PUBLIC_FEATURE_MANUAL_PAIRING` for legacy paste panel.
* **Docker** — `docker-compose.yml` (`WEB_PORT` default **3010** so host **:3000** can stay another Frontier HTML site); `docker-compose.signaling.yml` for signaling-only. Tailnet: `docs/nxcore-tailnet.md`, `.env.nxcore.example`, `scripts/nxcore-up.sh`. SMB `\\100.115.9.61\acos\Apps\aerocaller\wt` ↔ `/srv/ACOS/Apps/aerocaller/wt`.
