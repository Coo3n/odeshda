# Mirror UI kit

The whole Supergeil product is one screen: a full-length fitting mirror. `index.html` is an interactive recreation built from the design-system components. `onboarding.html` opens the same app on the first-visit registration wizard.

## Layouts

The paper fills the screen in every orientation. Only the dock moves.

- **Portrait** (narrower than 4:5): dock spans the lower edge.
- **Landscape**: dock centred on the lower edge, 760px at most, 72px tiles.
- **Short landscape** (under 560px tall): dock becomes a narrow column on the right; filters hide and Live movement becomes an icon in the dock footer.

## What works

- Drag the glass to rotate the avatar, scroll or pinch to zoom, double-click to reset.
- Click a garment to put it on, click again to take it off. One garment per category; outerwear layers over tops.
- `Add clothes` or drop images anywhere on the mirror (up to 20). Tiles appear at once in a processing state and become ready one by one after about 4s.
- Filters appear above the rail when the wardrobe holds more than one item.
- `Clear outfit` appears above the dock while anything is worn.
- `Live movement` opens a PiP webcam preview bottom-left and the avatar follows a pose stream.
- `Edit avatar` opens the Face and Body sheet. `Build avatar` closes it and shows the studio-light pulse with status lines on the mirror.
- The three-dot capsule above the dock switches the backdrop (Street, Club, Gala) at any time.
- The product opens in a demo studio with a virtual character. `Sign in` in the top bar starts the wizard. Once signed in, it becomes the account icon (who is signed in, sign out).
- Registration wizard (neutral, logo colours only): sign in, avatar, backdrop. Sign-in is a single button that hands off to Auth0 (sign-in and sign-up are one hosted flow; mocked here). `Enter demo studio` skips it. Signing out returns to the demo studio.
- Tweaks: `Start screen` opens the prototype on the mirror or on the wizard.

## Files

- `App.jsx` — state, layout detection and composition. Everything renders inside `MirrorViewport`.
- `TopBar.jsx`, `WardrobeDock.jsx`, `AccountSheet.jsx`, `EditAvatarSheet.jsx` — the product surfaces.
- `Onboarding.jsx` — the three-step registration and setup wizard.
- `AvatarCapture.jsx` — Face and Body capture, shared by the wizard and the Edit avatar sheet.
- `Mannequin.jsx` — placeholder avatar (three.js). Passed to `MirrorViewport` through `renderAvatar`; swap it for a `.glb` viewer.
- `api.js` — service layer, the browser twin of `src/services/api.ts`. `USE_MOCK_API = true`; set it to `false` to call `http://localhost:8000` and the garment and pose WebSockets. Endpoints: `auth` (Auth0 hand-off), `uploadFaceAngles`, `uploadBodyPhoto`, `batchUploadClothes`, `equipGarment`, plus `subscribeLivePose`.
- `data.js` — demo wardrobe.
- `kit.css` — layout for the three orientations and the wizard.
- `tweaks-panel.jsx` — the tweak panel shell (design-time only).

## Placeholders

- The avatar is a clay mannequin turned from lathe profiles, not a photoreal face on a calibrated body.
- Garments have no packshots. Each carries a fabric colour, shown as a hatched chip in the rail and as a coloured shell on the mannequin. Uploaded photos show in the rail as-is, and their average colour dresses the mannequin.
- The mock pose stream is a slow idle sway, not tracking.
- Session and backdrop choice are kept in memory only.
