# Style guide

Frontier follows the tactical dark UI from `call.html`, implemented with Tailwind and CSS variables on `:root`.

## Color tokens (CSS variables)

| Token | Role |
|-------|------|
| `--bg` / `--bg-2` | Page gradient base |
| `--panel` / `--panel-2` | Elevated cards |
| `--line` | Hairline borders |
| `--text` / `--muted` | Primary and secondary copy |
| `--accent` / `--accent-2` | Teal → blue gradient CTAs |
| `--danger` / `--warn` / `--ok` | Status semantics |

## Typography

- UI font: **Inter** (loaded in `app/layout.tsx`).
- Labels: uppercase microcopy, wide tracking, muted color.
- PTT primary label: heavy weight, short words (`READY`, `TRANSMITTING`).

## Motion

- PTT halo: opacity and scale under 200ms when transmitting (see `.ptt-talking` in `globals.css`).
- Prefer opacity and transform over layout-affecting animation.

## Touch

- Large circular PTT target (`min(68vw, 310px)`).
- `touch-manipulation` on PTT control.
- Safe areas: `env(safe-area-inset-*)` on outer shell padding.

## Components

- **Hero**: brand mark, title, pill badges, secondary actions (install, wake lock, diagnostics).
- **Status grid**: three cells (Link / Mic / Transmit) with semantic dots.
- **Presence**: list peers from latest `room-state`.
- **Diagnostics**: bottom drawer; include signaling URL, socket state, and optional `/health` probe.
