# Design — THALES

The locked design system for this site. Read it before changing any page.
Extend this file when the system needs to grow; don't override it per page.

## Genre
Atmospheric, Terminal theme: a dark phosphor-green terminal, single mono body.

## Macrostructure
**Map / Diagram.** The 3D topology is the page's primary image.
- `/` opens on the scene as the hero, with the title and stats as HUD over it and the prose below.
- `/topology` is the scene at full viewport height, and every control is a HUD over the canvas.
- Content pages (`infrastructure`, `kubernetes`, `guestbook`) use a centred header and stacked opaque sections. Names that exist in the scene link to `/topology#node=<id>`, and layers link to `/topology#layer=<name>`.

## Locked — do not change without asking Jason
- **Digital rain stays.** It's the signature element. A design-audit verdict never licenses removing it.
- **Titles stay centred** (`.header`, `.section-title`, the HUD titles). A left-aligned pass was tried and reverted (PR #38 → #39).
- **Panels stay opaque over the rain** (`--bg-card`, `--panel-50`, `--panel-90`). Flattened, see-through cards were tried and reverted.
- No italics in headings.

## Theme
Tokens live in `src/styles/dashboard.css :root`. Use them by name, never raw literals.
- Paper `--bg-black` oklch(12% 0.015 150). Panels `--bg-card`, `--panel-50`, `--panel-90`.
- Ink `--primary-green` #00ff41, secondary `--text-secondary` #66ff66, and one accent `--neon-cyan` #00ffff.
- Lessons and warnings use `--warning-orange`.
- The scene has its own palette, one colour per layer:
  - `--scene-physical` amber
  - `--scene-proxmox` orange
  - `--scene-kubernetes` green
  - `--scene-services` cyan
  - `--scene-external` pale phosphor

  Links use `--scene-link`, and the page and the scene read the same tokens.

## Typography
- Display: Orbitron, `var(--font-display)`, for the wordmark, page titles and section titles only.
- Body and UI: JetBrains Mono, `var(--font-mono)`, for everything else.

## Motion
- `--ease-out` only. Animate `transform`/`opacity`.
- The scene auto-rotates and runs traffic particles, and both start off under `prefers-reduced-motion`.
- Under reduced motion the rain draws one static frame and CSS animation collapses.
- The one blinking cursor lives in the nav prompt.

## Interaction
- `:focus-visible` is a 2px `--neon-cyan` outline, never animated.
- The scene node drawer closes on Esc and on its close button.
- The hero scene never hijacks page scroll (no wheel zoom, no touch drag). The explorer scene does.

## Chrome
- Nav: N8 terminal prompt (`thales@anaximander:~$ cd …`) with the active page in inverse video, plus the DB status pill.
- Footer: a single inline line.
