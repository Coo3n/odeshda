# Handoff: Supergeil fitting mirror (web app)

## Overview

Supergeil is a localhost virtual fitting mirror. The product is one screen: a full-length mirror showing the user's 3D avatar on a coloured studio paper, with their wardrobe in a dock. Clicking a garment puts it on the avatar. Around it sit a three-step first-run wizard (sign in, avatar photos, backdrop) and two small sheets (edit avatar, account).

The brand is a casual Berlin fashion tool: three interchangeable studio papers, fixed black furniture, one acid accent, heavy friendly type.

## About the design files

Everything in this project is a **design reference built in HTML**: a design system plus an interactive prototype. It shows the intended look and behaviour. It is not production code to ship.

The task is to **build the real web app** and recreate these designs in it. No codebase exists yet. The intended stack is:

- React + TypeScript + Vite
- Tailwind CSS (use `tailwind.preset.js`, which maps every token to a CSS custom property in `styles.css`)
- `lucide-react` for icons
- Three.js / React Three Fiber for the avatar viewer
- Auth0 for auth (Universal Login; sign-in and sign-up are one hosted flow)
- A localhost backend at `http://localhost:8000` with WebSockets for the garment queue and live pose

All paths below are relative to the project root (one level above this folder).

## Fidelity

**High fidelity.** Colours, type, spacing, radii, motion and copy are final. Recreate them exactly. Two things are placeholders, by agreement:

- **The avatar** is a clay mannequin drawn with three.js (`ui_kits/mirror/Mannequin.jsx`). Replace it with a `.glb` viewer.
- **Garment images** are hatched fabric-colour chips. Replace with real transparent cutouts via the `src` prop.

## How to run the prototype

Serve the project root with any static server and open:

- `ui_kits/mirror/index.html` — the mirror (demo studio)
- `ui_kits/mirror/onboarding.html` — the same app opened on the wizard

Component and foundation specimens: `components/*/*.card.html`, `guidelines/*.html`.

## Suggested build order

1. Vite + React + TS + Tailwind. Copy `styles.css`, `tokens/`, `assets/` in. Add `tailwind.preset.js`.
2. Port the components in `components/` to `.tsx`. Each has a `.d.ts` (the props contract), a `.prompt.md` (usage) and CSS in its group's `.css` file. Keep the `sg-` class names or translate to Tailwind; keep the values.
3. Build the mirror screen from `ui_kits/mirror/` (`App.jsx` is the composition and state).
4. Build `src/services/api.ts` from `ui_kits/mirror/api.js`. Keep the `USE_MOCK_API` switch.
5. Replace the mannequin with a GLB viewer behind `MirrorViewport`'s `renderAvatar`.
6. Wire Auth0, then the real endpoints and sockets.

---

## Screens

### 1. Mirror (the product)

**Purpose.** See yourself, try clothes on, change the backdrop.

**Layout.** The studio paper fills the viewport in every orientation. Three layouts, chosen from the stage size (`useKitLayout` in `App.jsx`):

| Layout | Condition | Dock | Notes |
|---|---|---|---|
| `portrait` | width / height < 0.8 | Spans the lower edge, 12px gutter | Tiles 64px |
| `landscape` | otherwise, height ≥ 560px | Centred on the lower edge, max-width 760px | Tiles 72px; top bar padding 24px 32px |
| `side` | otherwise, height < 560px | Narrow column on the right edge, 12px gutter, full height | Filters hidden; Live movement becomes an icon in the dock footer; Add clothes loses its label |

At least 80% of the screen stays clear paper and avatar.

**Layers, back to front** (`components/mirror/MirrorViewport.jsx` + `mirror.css`):

1. Paper: `background: var(--paper)`.
2. Spotlight: `--studio-spotlight`, a radial ellipse 72% × 54% at 50% 38% in the paper's light tone, fading out at 78%.
3. Avatar layer: receives `transform: translate(x, y) scale(zoom)`.
4. Fitting sheen (only while fitting).
5. Floor: `--studio-floor`, a vertical gradient from transparent at 56% to the paper's shade tone at 100%.
6. Gesture layer (captures drag, wheel, pinch).
7. Status captions, then children (top bar, dock, sheets), then the drop overlay.

**Top bar** (`TopBar.jsx`). Transparent, absolutely positioned. Padding 20px 20px 0 (24px 32px 0 in landscape).
- Left: wordmark `studio.` — 24px / 800, letter-spacing -0.045em.
- Right, 16px gap: text button `Edit avatar` (14px / 700, 1.5px underline) and either
  - demo: `Sign in` — solid pill, 34px tall, 12px / 600, or
  - signed in: account icon button — 34px solid disc, `user-round`.

**Dock** (`WardrobeDock.jsx`, `components/wardrobe/`).
- Surface: `#0E0E11`, 1px border `rgba(255,255,255,.10)`, radius 28px, padding 14px, shadow `0 20px 44px -16px rgba(0,0,0,.5)`.
- Header row (only when the wardrobe has more than one item): filters `All`, `Tops`, `Outerwear`, `Bottoms` — 12px / 600, 16px gap, grey `#A6A6B0`; active is white with a 2px acid underline.
- Main row, 12px gap: Add clothes anchor, 1px divider, garment rail.
  - Add clothes: 40px acid disc (`#D2F94A`) with a black 18px `plus`, label `Add clothes` 12px / 600 white beneath, 6px gap. Hover: disc scales 1.06 with `--ease-pop`.
  - Rail: horizontal scroll, 8px gap, no scrollbar, right edge fades out over 28px, vertical wheel scrolls sideways.
- Beneath the dock, centred, 8px gap: quiet pill `Live movement` with a `video` icon (34px tall, 12px / 600).

**Garment tile** (`GarmentTile.jsx`). 64px square (72px in landscape), radius 14px, background `#D8D9E2`.
- Ready: cutout `object-fit: contain` with 6px padding and a `0 5px 6px rgba(12,12,14,.22)` drop shadow. Hover: background `#E7E8EF`, cutout scales 1.06, a remove `x` (18px disc) appears top-left and turns red `#FF4B3A` on hover. Press: tile scales 0.96.
- Equipped: 2.5px acid ring, plus an 18px acid check badge top-right that pops in (240ms, `--ease-pop`).
- Processing: image at 35% opacity, greyscale, 1px blur; white shimmer sweep (1800ms) with a breathing opacity (2400ms); 10px spinner bottom-right. Not clickable.
- No text on tiles. The name is the tooltip and accessible name.

**Floaters**, in a row 12px above the dock (bottom-left to bottom-right; in `side` layout along the bottom edge, left of the dock):
- Left: PiP webcam preview while Live movement is on — 96px wide, 3:4, radius 14px, 2px `#0E0E11` border, mirrored video, `Live` label with a breathing acid dot, `x` to stop.
- Right, 8px gap: backdrop capsule and Clear outfit.
  - Backdrop capsule (`BackdropPicker size="xs"`): 34px black pill, three 16px dots (violet, black, bone), 10px gap. Selected dot: 2px black gap then 2px acid ring. Hover: dot scales 1.15.
  - Clear outfit: 34px black disc, `eraser` icon. Shown only while something is worn.

**Feedback on the glass.**
- Fitting: a white sheen sweeps across (105°, peak 20% white, 1800ms loop) and the caption `Fitting…` (13px / 600, shimmer text) sits centred 10px above the dock.
- Building an avatar: the avatar fades out, the spotlight pulses (3.2s), and centred at 42% height: `Reconstructing face`, `Calibrating body`, then `<60s` in 12px / 700. The line in progress shimmers.
- Drop: dragging image files over the mirror shows a 2px dashed frame inset 12px, radius 28px, paper-tinted blur, label `Drop it here` (18px / 600).

### 2. Edit avatar sheet

**Purpose.** Replace face and/or body captures. `EditAvatarSheet.jsx` + `AvatarCapture.jsx`.

**Layout.** Centred sheet over the mirror. Scrim `rgba(6,6,8,.5)` + 10px backdrop blur. Sheet: max-width 380px, `#0E0E11`, radius 28px, padding 24px, 24px gap, shadow `0 34px 90px -24px rgba(0,0,0,.6)`. Enters with fade + 16px rise + scale from 0.97 over 480ms.

- Title `Edit avatar` 24px / 700, tracking -0.025em. Description `Face and body are separate. Update either.` 13px / 500 grey. Close `x` top-right.
- Section `Face` (12px / 700 label) with quiet text button `Use webcam` on the right. Three upload slots in a 3-column grid, 8px gap: `Front`, `Left 3/4`, `Right 3/4`. Each is 3:4, radius 14px, 1.5px dashed border `rgba(255,255,255,.22)`, fill `rgba(255,255,255,.05)`, `scan-face` icon and label. Click or drop to fill; filled slots show the photo, a label chip bottom-left and a clear `x` top-right.
- `Use webcam` reveals a 66px preview and an outline button `Capture front` / `Capture left 3/4` / `Capture right 3/4` that fills the next empty slot. No camera: `No camera found` and `Upload photos instead`.
- Section `Body`: one wide slot, min-height 112px, `person-standing` icon, label `Full-body photo`, hint `Standing, arms relaxed`.
- Footer: primary button `Build avatar` — acid, 52px tall, full width, 16px / 700.

Submitting closes the sheet immediately and starts the building feedback on the mirror.

### 3. Account sheet

Signed-in users only. Title `Account`, description `Signed in as <email>`, footer outline button `Sign out` (returns to the demo studio). `AccountSheet.jsx`.

### 4. Registration wizard

**Purpose.** First-run setup. Started by `Sign in` in the top bar. `Onboarding.jsx`, styles in `kit.css` (`.kit-onb*`).

**Neutral scope.** Full-screen takeover in logo colours only: background `#0E0E11`, white ink, white logo, and the primary button is **white** with black ink (the `.sg-neutral` class re-points the accent tokens). Colour appears only on the backdrop step.

**Layout.**
- Bar: logo (34px tall) left; right `Back` (from step 2) and `1 / 3` in 12px / 600 grey.
- Portrait: one column, max-width 440px, padding 32px 20px 24px. Title 36px / 800, description 15px / 500 grey, step content, actions pinned to the bottom.
- Landscape (≥ 760px wide): two columns, max-width 1080px, 64px gap. Left: title bottom-aligned at `clamp(36px, 9vh, 64px)` / 800 with an 18px description. Right: 400px column, vertically centred, step content then actions.

**Steps.**

| # | Title | Description | Content | Actions |
|---|---|---|---|---|
| 1 | `Get in.` | `Sign in or sign up. It is the same flow.` | none | `Sign in` (primary, hands off to Auth0), `Enter demo studio` (quiet text) |
| 2 | `Build your avatar.` | `Three shots of your face, one of your body. You can redo it later.` | Face and Body capture (same as the sheet) | `Continue` (disabled until a photo exists), `Skip for now` |
| 3 | `Pick your backdrop.` | `Change it any time, right on the mirror.` | `BackdropPicker size="lg"`: three 3:4 paper cards, radius 20px, names `Street`, `Club`, `Gala` | `Open studio` |

Finishing sets the session and backdrop, returns to the mirror and, if photos were given, runs the build.

---

## Interactions and behaviour

**Mirror gestures** (`MirrorViewport.jsx`).
- Horizontal drag rotates the avatar: 0.45° per pixel, unbounded.
- Wheel or pinch zooms 1× to 3× about the pointer (`factor = exp(-deltaY × 0.0015)`, ×0.01 with ctrl for trackpad pinch). Vertical drag pans while zoomed. Pan is clamped so the layer always covers the stage.
- Double-click resets zoom and pan.
- Gestures bind to the glass only; dock, bar and sheets are unaffected.

**Try-on.** Clicking a tile equips it at once (optimistic) and calls `equipGarment`; the fitting feedback shows until it resolves (~850ms mocked). Clicking again removes it. One garment per category (`tops`, `outerwear`, `bottoms`); outerwear layers over tops.

**Upload.** `Add clothes` opens a multi-file picker; dropping images on the mirror does the same. Max 20 per batch, images only. Each file becomes a processing tile at the start of the rail immediately. Tiles turn ready one by one as the queue reports them (mock: 4s for the first, then every 1.1s). Nothing blocks.

**Filters.** Shown only with more than one garment. Filter by category; uploading resets to `All`.

**Backdrop.** Sets `data-mood` on the mirror: `street`, `club`, `gala`. Paper colour transitions over 480ms. All ink on the glass switches with it automatically (see Context tokens).

**Live movement.** Toggles webcam tracking. On: request the camera, show the PiP, subscribe to pose frames and pass them to the avatar as `livePose`. Off: stop tracks and unsubscribe. Camera refused: PiP shows `No camera found`.

**Sheets.** Close on `x`, scrim click and Escape. The mirror stays visible, dimmed and blurred.

**Motion tokens.** `--ease-out: cubic-bezier(.22,.8,.26,1)` for everything; `--ease-pop: cubic-bezier(.34,1.56,.64,1)` for the check badge and add button. Durations: 140ms hover/press, 240ms state, 480ms sheets and paper, 900ms avatar reveal. Press scales: buttons 0.97, tiles 0.96, icon buttons 0.92. `prefers-reduced-motion` disables animation.

**Focus.** 2px outline in the surface's primary ink, 3px offset.

## State

From `ui_kits/mirror/App.jsx`:

| State | Type | Notes |
|---|---|---|
| `view` | `'mirror' \| 'wizard'` | App opens on `mirror` in a demo session |
| `session` | `{ demo: true } \| { email }` | Demo by default; set by Auth0 |
| `mood` | `'street' \| 'club' \| 'gala'` | Default `street`. **Persist per user** (prototype keeps it in memory) |
| `garments` | `Garment[]` | `{ id, name, category, src?, color?, status: 'ready' \| 'processing', meshUrl? }` |
| `equipped` | `{ tops, outerwear, bottoms }` | Garment id or null per slot |
| `filter` | `'all' \| category` | |
| `fitting` | number | Count of in-flight equips; `isFitting = fitting > 0` |
| `building` | number | -1 idle, else index of the status line in progress |
| `sheet` | `null \| 'avatar' \| 'account'` | |
| `live`, `pose` | stream state, pose frame | |
| `layout` | `'portrait' \| 'landscape' \| 'side'` | From a ResizeObserver on the stage |
| `inset` | `{ bottom, right }` px | Measured dock size + 24px; passed as `--mirror-inset-bottom` / `--mirror-inset-right` and to the avatar camera |

## Backend contract

`ui_kits/mirror/api.js` is the reference for `src/services/api.ts`. One module, one `USE_MOCK_API` flag (ship it `true`), base `http://localhost:8000`.

| Function | Mock | Real (paths are assumptions; confirm with the backend) |
|---|---|---|
| `auth()` | resolves a demo user after 900ms | Auth0 `loginWithRedirect()`, then the session |
| `uploadFaceAngles({ front, left, right })` | 2.6s | `POST /avatar/face`, multipart |
| `uploadBodyPhoto(file)` | 2.4s, returns `{ avatarUrl }` | `POST /avatar/body`, multipart |
| `batchUploadClothes(items, onReady)` | per-item timers | `POST /garments/batch` + `ws://localhost:8000/ws/garments`, message `{ type: 'garment_ready', clientId, cutoutUrl, meshUrl, category, color }` |
| `equipGarment(garmentId, on)` | 850ms | `POST /avatar/equip` |
| `subscribeLivePose(onPose)` | idle sway at 15fps | `ws://localhost:8000/ws/pose` |

**`MirrorViewport` props** (full contract in `components/mirror/MirrorViewport.d.ts`): `baseAvatarUrl`, `equippedGarments[]`, `isFitting`, `livePose`, `mood`, `isBuilding`, `buildStep`, `onDropFiles`, and `renderAvatar(ctx)`. `ctx` carries those four data props plus `rotation` (degrees) and `zoom`. Mount the GLB viewer there. The stage already applies zoom as a CSS transform; use `zoom` only to raise render resolution.

## Design tokens

Source of truth: `tokens/*.css`. Summary:

**Chrome (constant).** `--chrome #0E0E11`, `--chrome-raised #1A1A1F`, hover `#26262C`, ink `#FFFFFF`, ink-2 `#A6A6B0`, ink-3 `#70707A`, line `rgba(255,255,255,.10)`, line-strong `rgba(255,255,255,.22)`, void `#060607`, scrim `rgba(6,6,8,.5)`.

**Accent.** `--accent #D2F94A`, hover `#BFEA2F`, ink on accent `#0C0C0E`. Error `#FF4B3A`. Tile `#D8D9E2`, tile hover `#E7E8EF`.

**Sets** (`data-mood`):

| Set | Paper | Light | Shade | Ink | Secondary ink |
|---|---|---|---|---|---|
| `street` | `#8A8CF5` | `#A6A8FB` | `#7376E6` | `#0C0C0E` | `rgba(12,12,14,.78)` |
| `club` | `#0B0B0C` | `#2C2D31` | `#050506` | `#FFFFFF` | `rgba(255,255,255,.68)` |
| `gala` | `#E9E3D8` | `#F6F2EA` | `#D6CEBF` | `#0C0C0E` | `rgba(12,12,14,.66)` |

**Context tokens.** `--text-primary/secondary/tertiary`, `--line`, `--line-strong`, `--line-focus`, `--tint-1/2/3`, `--solid`, `--solid-hover`, `--solid-ink` resolve per surface: each `data-mood` scope sets them for its paper, and black surfaces (`.sg-chrome`, dock, sheet, PiP) reset them to white ink. Components use only these, so one `Button` is black on violet and white in the dock. Preserve this mechanism.

**Type.** Plus Jakarta Sans (variable, 200–800, shipped in `assets/fonts/`). Display 64/1 800; headline 36/1.1 800; title 24/1.15 700; subtitle 18/1.3 600; body 15/1.5 500; label 14/1.2 700; caption 13/1.4 500; micro 12/1.2 600; wordmark 24 800 at -0.045em. Tight tracking -0.025em on large sizes. Sentence case everywhere; no capitals except the logo.

**Spacing.** 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.

**Radii.** 4, 8, 14 (tiles, slots), 28 (dock, sheets), 40, pill (all buttons).

**Controls.** Heights 24, 34, 44, 52. Lines 1.5px. Selection ring 2.5px.

**Shadows.** PiP `0 12px 28px -10px rgba(0,0,0,.5)`; dock `0 20px 44px -16px rgba(0,0,0,.5)`; sheet `0 34px 90px -24px rgba(0,0,0,.6)`; cutout `0 5px 6px rgba(12,12,14,.22)`.

## Copy

Use these strings exactly: `studio.`, `Sign in`, `Edit avatar`, `Add clothes`, `Clear outfit`, `Live movement`, `Build avatar`, `Enter demo studio`, `Continue`, `Skip for now`, `Open studio`, `Sign out`, `Use webcam`, `Stop webcam`, `Fitting…`, `Reconstructing face`, `Calibrating body`, `<60s`, `Drop it here`, `No camera found`, `Nothing here yet. Add some clothes.`, `Nothing in this one yet`, `All`, `Tops`, `Outerwear`, `Bottoms`, `Street`, `Club`, `Gala`, `Front`, `Left 3/4`, `Right 3/4`, `Full-body photo`, `Standing, arms relaxed`.

Voice rules are in the root `readme.md` under Content fundamentals.

## Assets

- **Logo:** `assets/logo-black.svg` (on violet and bone), `assets/logo.svg` (white, on black), `assets/icon.svg` and `assets/icon-acid.svg` (app icon, favicon). Outlined paths, no font needed. React version: `components/core/Logo.jsx`. Designed in this project.
- **Icons:** Lucide 0.460.0, 2px stroke. 22 glyphs in `assets/icons/`; in production use `lucide-react` with the same names.
- **Font:** `assets/fonts/PlusJakartaSans-Variable-latin.woff2` and `-latin-ext.woff2` (SIL OFL). `@font-face` rules in `tokens/fonts.css`.
- **No photography, avatar or garment imagery is included.**

## Files

- `readme.md` — the design system guide: voice, visual foundations, iconography, component index. Read this first.
- `styles.css`, `tokens/` — all tokens, fonts, base rules and keyframes.
- `components/core|overlay|wardrobe|mirror/` — 19 components: `.jsx` (reference implementation), `.d.ts` (props), `.prompt.md` (usage), group `.css`, `*.card.html` (specimen).
- `ui_kits/mirror/` — the prototype: `index.html`, `onboarding.html`, `App.jsx`, `TopBar.jsx`, `WardrobeDock.jsx`, `AvatarCapture.jsx`, `EditAvatarSheet.jsx`, `AccountSheet.jsx`, `Onboarding.jsx`, `Mannequin.jsx`, `api.js`, `data.js`, `kit.css`, `README.md`.
- `guidelines/` — foundation specimen cards.
- `tailwind.preset.js` — Tailwind theme mapped to the tokens.
- `_ds_bundle.js` — compiled component bundle the prototype pages load. Generated; do not edit or port.
- `ui_kits/mirror/tweaks-panel.jsx` and the `Start screen` tweak — design-time tooling. Do not port.

## Open items

- Endpoint paths and socket message shapes are assumptions.
- Backdrop choice and session need persistence.
- The avatar viewer, real garment cutouts and pose tracking are not designed beyond their props.
- In the `side` layout the category filters are hidden; decide whether that is acceptable for production.
