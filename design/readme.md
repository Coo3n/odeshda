# Supergeil Design System

Supergeil is a localhost virtual fitting mirror out of Berlin. The product is a single screen: a vertical, full-length mirror showing your full-body 3D avatar, with your wardrobe lined up along the bottom edge. Click a garment and the avatar is wearing it. The avatar is always the hero; every control is quiet or lives in a lightweight overlay.

The brand is a casual Berlin fashion tool, not an atelier. It has to feel at home in the queue at Berghain, at a gala and at a street cypher. It does that with three interchangeable studio papers ("sets") under one fixed kit of black furniture and a single acid accent.

Inside the product the top-left wordmark reads `studio.`. The company and logo are Supergeil.

## Sources

- A written product brief supplied in chat (no codebase, Figma file or existing brand assets). It set the screen anatomy, the copy and the integration contract (`MirrorViewport` props, `src/services/api.ts`). Its original look (dark luxury atelier, warm ivory) was replaced on request.
- A follow-up direction in chat: "a Berlin fashion tool… more casual… could work for Berghain but also for a Gala or street hip hop", with one reference screenshot (`uploads/pasted-1796472801830-0.png`) showing a flat violet studio, a black dock and an acid-lime accent. The mood was taken from it; its stepper and Original / Dressed toggle were not, because the brief rules them out.
- A third direction in chat: it must look great on portrait and landscape devices; users choose their backdrop at registration and can change it afterwards; registration and the setup wizard are neutral, in logo colours. This overrides the brief's "no wizard" rule for first-run setup only.
- Auth is Auth0, one hosted flow for sign-in and sign-up, so the product has a `Sign in` button and no credentials form.
- The logo was designed in this project. The chosen direction is "Reflection" (option 1c in `Logo Explorations.html`).
- Intended production stack per the brief: React, TypeScript, Tailwind CSS, Lucide icons, a localhost backend at `http://localhost:8000` with a WebSocket garment queue.

## Products

One product, one surface: the fitting mirror (`ui_kits/mirror/`), plus its first-run registration wizard (`ui_kits/mirror/onboarding.html`).

---

## Content fundamentals

Casual, direct, a bit dry. It talks like the friend who works the floor of a good shop, not like a concierge.

- **Sentence case everywhere.** `Sign in`, `Edit avatar`, `Add clothes`, `Clear outfit`, `Live movement`, `Build avatar`, `Enter demo studio`.
- **Nothing is set in capitals** except the logo. Section labels are small and bold: `Face`, `Body`.
- **Wordmarks are lowercase with a full stop:** `studio.`
- **Buttons are verb + noun**, two or three words. Sign-in and sign-up are one Auth0 flow behind a single `Sign in` button.
- **Second person, informal.** "your wardrobe", "your avatar". Contractions are fine. The product never says "I" or "we".
- **Short sentences, plain words.** "Face and body are separate. Update either." "So your avatar and wardrobe stick around."
- **Status is a present participle or a bare fact.** `Fitting…`, `Reconstructing face`, `Calibrating body`, `<60s`. Use the real ellipsis character.
- **Empty states can be dry, never cute.** "Nothing here yet. Add some clothes." "Drop it here".
- **Errors state the fact**, no apology, no joke: "No camera found", "Enter your email".
- **Slot labels name the thing:** `Front`, `Left 3/4`, `Right 3/4`, `Full-body photo`. Hints are one instruction: "Standing, arms relaxed".
- **Wizard titles are short statements with a full stop:** `Get in.`, `Build your avatar.`, `Pick your backdrop.` Progress is a plain `2 / 3`, never a progress bar.
- **Never:** exclamation marks, emoji, "please", "oops", prices or product metadata on garments, marketing adjectives.
- **Language.** The name is German slang; the interface is English. Do not sprinkle German words through the copy.
- **Numbers** are digits with compact units: `<60s`, `~4s`, `20`.

## Visual foundations

**Idea.** A photo studio with seamless paper rolls. The paper changes; the furniture does not.

**Sets.** Three papers, switched with `data-mood` on the mirror. The user picks one during registration and can change it any time from a small three-dot capsule on the mirror (`BackdropPicker`):
- `street` — violet `#8A8CF5`, black ink. The default.
- `club` — black concrete `#0B0B0C` with a grey spotlight, white ink.
- `gala` — bone `#E9E3D8`, black ink.
Each set defines a base, a lighter spotlight tone and a darker floor tone, plus the ink, lines and tints that sit on it.

**Chrome.** The dock, sheets, PiP and floating discs are opaque near-black `#0E0E11` with white ink, in every set. No translucency, no gradients.

**Accent.** One: acid `#D2F94A` with black ink. It marks the primary action and whatever is on (equipped ring, check badge, active filter, live dot). It is only ever a fill on chrome or a filled shape with black ink; never acid text on paper.

**Context tokens.** `--text-primary`, `--text-secondary`, `--line`, `--tint-2`, `--solid` and friends resolve to the right value for the surface they are on (a paper, or chrome). Components use only these, so the same `Button` is black on violet and white inside the dock.

**Type.** Plus Jakarta Sans, one family, set heavy: 800 display and wordmarks, 700 titles and button labels, 600 small labels, 500 body. Tight tracking (-0.025em) on anything large. No uppercase, no letterspaced eyebrows, no light weights.

**Layout.** The paper fills the screen in every orientation; the avatar stands in the middle and only the dock moves.
- Portrait (narrower than 4:5): the dock spans the lower edge with a 12px gutter.
- Landscape: the dock is centred on the lower edge, 760px at most, with 72px tiles; the top bar sits in the screen corners.
- Short landscape (under 560px tall): the dock becomes a narrow column on the right edge so the avatar keeps the full height.

At least 80% of the mirror is clear paper and avatar. Persistent chrome is the dock plus a transparent top bar, nothing else. No sidebars of controls and no split screens in the product.

**Neutral scope.** Registration and first-run setup are a full-screen takeover in logo colours only: chrome black, white ink, white logo, white primary button (`.sg-neutral` turns the accent white). Stacked in portrait; in landscape a large statement sits bottom-left and the form sits right. Colour first appears on the last step, where the backdrop is chosen.

**Backgrounds.** Flat colour. The paper carries a soft elliptical spotlight above centre (`--studio-spotlight`), a floor that darkens toward the bottom edge (`--studio-floor`) and a blurred contact shadow under the feet. No photography, textures, patterns or multi-hue gradients.

**Tiles.** Garments sit on light cool-grey tiles `#D8D9E2` (14px radius) so cutouts read the same on every set. No text, no price, no card chrome.

**Borders and rings.** 1.5px lines in the surface's ink at 10 to 30% for outlines and dashed slots. A 2.5px acid ring means on. Inputs are a single underline.

**Radii.** Generous: 14px tiles and slots, 28px dock, sheets and mirror frame, full pill for every button, circles for icon buttons.

**Shadows.** Soft and long with negative spread, only under black furniture (`--shadow-pip`, `--shadow-dock`, `--shadow-sheet`) and a small drop under cutouts. No coloured glows, no inner shadows.

**Transparency and blur.** Only the scrim: when a sheet opens, the mirror stays visible under a 50% black wash with a 10px blur. Nothing else is translucent.

**Motion.** Quick and confident. `--ease-out` for everything; 140ms hovers, 240ms state changes, 480ms sheets and paper changes, 900ms avatar reveal. One playful note: `--ease-pop`, a small overshoot when the check badge lands or the add button is hovered. Ambient loops are shimmer (work in progress), breathe (processing, live) and a small spinner. No parallax, no long springs. Reduced motion is respected globally.

**Hover.** Fills gain a tint of the surface's ink (`--tint-2`), outlines go to full ink, secondary text goes primary. Acid darkens to `--acid-500`. Garment cutouts scale up 6%.

**Press.** A shrink: 0.97 on buttons, 0.96 on tiles, 0.92 on icon buttons.

**Focus.** A 2px outline in the surface's primary ink, offset 3px.

**Feedback.** Never a modal or a blocking loader. Fitting is a sheen across the glass plus the caption `Fitting…`. Uploads show per-tile shimmer and a corner spinner while everything else stays live. Building an avatar pulses the studio light with two status lines.

**Imagery.** Garments are clean isolated cutouts. The avatar is photoreal. None are bundled yet; see Caveats.

## Iconography

- **Set:** Lucide (0.460.0, ISC licence), the set named in the brief. 22 glyphs are copied into `assets/icons/` and bundled in the `Icon` component.
- **Weight:** Lucide's native 2px stroke on the 24px grid, round caps and joins, to match the heavy type. Never filled.
- **Sizes:** 12, 14, 16 and 20px. 16 is the default.
- **Colour:** `currentColor`, the ink of whatever surface it sits on; black on acid.
- **Usage:** icons stand alone only inside circular `IconButton`s, which always carry a label for the tooltip and screen readers. Elsewhere they sit before a text label.
- **Emoji:** never. **Unicode as icons:** no; the only typographic symbols in copy are `…`, `·`, `/` and `<`.
- **Logo:** `assets/logo-black.svg` (for violet and bone paper), `assets/logo.svg` (white, for chrome and the club set), `assets/icon.svg` (black tile) and `assets/icon-acid.svg` (acid tile) for app icon and favicon. Outlined from Plus Jakarta Sans ExtraBold so they need no font. In React use the `Logo` component.
- To add an icon, copy the Lucide SVG into `assets/icons/` and add its body to `components/core/Icon.jsx`.

---

## Index

- `styles.css` — the one stylesheet consumers link. Imports everything below.
- `tokens/` — `colors.css` (palette, chrome, context tokens, the three sets), `typography.css`, `spacing.css`, `effects.css`, `motion.css`, `fonts.css`, `base.css` (element defaults, `.sg-chrome`, `.sg-paper` and `.sg-neutral` surfaces, keyframes).
- `assets/` — `logo*.svg`, `icon*.svg`, `fonts/` (Plus Jakarta Sans variable, latin and latin-ext, OFL), `icons/` (Lucide).
- `components/` — React primitives with `.d.ts`, `.prompt.md`, a CSS file and a card per group.
- `guidelines/` — foundation specimen cards (Colors, Type, Spacing, Effects, Brand).
- `ui_kits/mirror/` — the interactive product screen. See its `README.md`.
- `tailwind.preset.js` — maps the tokens onto a Tailwind theme for the production stack.
- `thumbnail.html` — project tile.
- `Logo Explorations.html` — the two rounds of logo options (drawn before the rebrand).
- `SKILL.md` — agent skill entry point.

## Components

Core (`components/core/`)
- `Button` — pill button: primary (acid), solid, outline, quiet; sm, md, lg; icon, loading, block.
- `TextButton` — underlined text action.
- `IconButton` — circular icon-only button: outline, chrome, ghost, solid, accent; xs to lg.
- `Icon` — Lucide glyph at 2px stroke.
- `Input` — underlined field with label, hint and error.
- `Spinner` — small spinner.
- `Eyebrow` — small bold section label.
- `Wordmark` — lowercase product wordmark with a full stop (`studio.`).
- `Logo` — the Supergeil logo: full, mark, icon (black, white or acid tile).

Overlay (`components/overlay/`)
- `Sheet` — black sheet over the dimmed mirror: center or drawer.
- `UploadSlot` — dashed photo slot: portrait or wide.
- `BackdropPicker` — three paper swatches for choosing the set: xs (capsule on the mirror), sm, lg.

Wardrobe (`components/wardrobe/`)
- `Dock` — floating black dock: horizontal (lower edge) or vertical (side edge).
- `GarmentRail` — horizontally scrolling tile row.
- `GarmentTile` — garment cutout tile: processing, ready, equipped.
- `FilterTabs` — quiet text filters.

Mirror (`components/mirror/`)
- `MirrorViewport` — the stage. Props `baseAvatarUrl`, `equippedGarments[]`, `isFitting`, `livePose`, `mood`, plus `renderAvatar` for a Three.js / R3F `.glb` viewer.
- `PipPreview` — picture-in-picture webcam preview.
- `StatusCaption` — calm inline status line.

### Intentional additions

No source defined a component inventory, so the set is sized to what the brief describes. Beyond the pieces it names:
- `Icon` — wrapper so every glyph shares one stroke weight.
- `Eyebrow`, `Spinner`, `StatusCaption` — small parts the brief describes in prose (section labels, corner spinner, `Fitting…` caption).
- `Logo` — the mark designed in this project.

Deliberately absent: Select, Checkbox, Radio, Switch, Tabs, Toast, Tooltip, Card, Badge. The product has no use for them and the brief rules out dashboard patterns.

## Caveats

- **No avatar asset.** The UI kit uses a placeholder three.js mannequin, not a photoreal face on a calibrated body.
- **No garment packshots.** Tiles show a hatched fabric chip until `src` cutouts are supplied.
- **Mock backend.** `ui_kits/mirror/api.js` runs with `USE_MOCK_API = true`. Endpoint paths and message shapes for the localhost server are assumptions.
- **Nothing persists.** The UI kit keeps the session and the chosen backdrop in memory only.
- **Stack.** Components are plain React + CSS custom properties (what the design-system compiler bundles). TypeScript contracts are in the `.d.ts` files and `tailwind.preset.js` bridges to Tailwind.
