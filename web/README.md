# Supergeil mirror

Start from [Run the demo](../README.md#run-the-demo). To run the website alone after installation, use `npm run dev --prefix web` in the repository root. Vite sends requests under `/api` to the [local API](../server/README.md) on port 8787.

## Auth0 settings

The website works without sign-in when the root `.env` file is absent or either Auth0 setting is empty. Private routes stay closed. To enable accounts, set both public Auth0 values in [the settings file](../.env.example) and restart the API and Vite.

Use an Auth0 Single Page Application. Set **Allowed Callback URLs**, **Allowed Logout URLs** and **Allowed Web Origins** to the exact page origin, normally `http://localhost:5173`. The app uses Auth0’s hosted login. API keys belong only on the server.

The mirror checks the ID token before sending account requests. If the token expires within a minute, the app asks Auth0 to renew it once. If the session has ended, the mirror opens the demo. Sign in again to restore the saved wardrobe.

If you open a development preview at a different local address, **Sign in** first checks that the registered site serves the Supergeil web manifest. Sign-in starts and finishes on that site. If another project owns the port, the preview keeps the demo open and explains the conflict.

To develop on a different port, register the new address in all three Auth0 settings, set `AUTH0_LOCAL_ORIGIN` to that address in the root `.env` and start Vite on that port. For example, use `http://localhost:5180` with `npm run dev --prefix web -- --port 5180`. Run the API separately with `npm start --prefix server`. Hosted sites and production builds continue using the page’s own address.

## Mirror controls

- Turn by dragging, or focus the mirror and use the arrow keys. Use the curved arrow for a rear view and the face icon to return to the front. Scroll or pinch to zoom.
- On a wide screen the wardrobe sits beside the mirror. Switch between **Full look** and **Close-up** below the model. Smaller screens use the magnifier on the mirror toolbar. Outfit reviews still capture the full figure.
- The Street scene uses a [daylight studio](../docs/demo-packshots.md#daylight-studio). Both body models wear the same cream sneakers. The shoes follow each foot during live movement.
- Select a piece to wear it. Select it again to take it off. A second piece in the same category replaces it. The filters use the [shared garment vocabulary](../shared/garmentVocabulary.ts).
- **Compare looks** alternates between the previous and current outfit. Use **Before** and **Now** to choose one. Closing comparison returns to the current look. Undo exchanges the two. Removing an uploaded garment also removes it from history.
- **Hide wardrobe** leaves the mirror controls visible. Escape exits comparison or restores the wardrobe. Live movement gives the avatar the full screen after six seconds without interaction.
- **Edit avatar** builds a face with [FLAME + FLUX](../head_worker/README.md#flame--flux) from three portraits. Add a front view and two opposite turns, or use the guided webcam. A body photo works independently. Use **Open .glb** to preview a saved head locally. In the demo, expand **Body details** to switch mannequins or change height and weight. Signed-in users can edit these in **Account**. The [worker guide](../head_worker/README.md) explains the fit and its limits.

## Live movement and privacy

Camera access needs localhost or a secure connection. Pose tracking usually runs in a separate browser worker. It falls back to the main page when needed. The tracker estimates joint directions, blinks and smiles. FLAME + FLUX heads turn with the body and keep a fixed expression. Some saved heads support eye and mouth movement. Replay becomes available after half a second of tracked movement and keeps up to three seconds of poses. Stopping the camera clears the buffer.

Body calibration runs in this browser. Signed-in accounts store the estimated proportions. Face and clothing uploads go to the server running this mirror. Keep guest uploads on a trusted local machine. The wardrobe presents each garment when the 3D file is ready. Optional naming runs separately. A failed 3D build shows an approximate shape with a warning.

## Stylists and voice

**Ask stylists** offers six opinions and changes based on available wardrobe pieces. The demo uses local rules and browser speech. Turn on music to hear the scene soundtrack and a short phrase when picking a stylist. Signed-in image reviews, clothing labels, voice control and optional speech synthesis use the [configured services](../server/README.md). Local suggestions stay available when an image review fails.

The microphone is opt-in. Try “Put on the blue hoodie and jeans”, “Turn around”, “What do the stylists think?”, “Try that”, “Compare both looks”, “Undo” or “Show the wardrobe”. Voice, touch and stylist changes use the same outfit history.

## Implementation

- [Studio](src/studio/Studio.tsx) connects the wardrobe, comparison, camera and account. [MirrorViewport](src/components/mirror/MirrorViewport.tsx) handles interaction.
- [Renderer](src/avatar/studioRenderer.ts) chooses the graphics backend. [Mannequin rig](src/avatar/mannequinRig.ts) binds the head and clothing to each body and keeps the previous fit for each slot. [Fabric motion](src/avatar/fabricMotion.ts) drives the loose panels.
- [Pose worker](src/pose/pose.worker.ts), [body calibration](src/bodyCapture/measureBodyPhoto.ts) and [motion history](src/pose/poseReplay.ts) run in the browser.
- [Stylist choices](src/critics/critics.ts) and [voice actions](src/voice/studioCommands.ts) refer to available wardrobe items. [Design files](../design/readme.md) hold the original visual system.

Use `npm test --prefix web` for offline tests and `npm run build --prefix web` for the type check and production build. Check both graphics paths in a browser after shader changes.
