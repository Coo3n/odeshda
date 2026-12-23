# Fitting mirror backdrop check

The signed-out demo wore the charcoal merino crew and ecru wide trousers for all three captures. The desktop comparison pairs each approved 1672 × 941 mockup on the left with its browser screenshot on the right. Each pair is scaled to the same 1280 × 720 frame. The browser captured one image pixel per CSS pixel. [Approved mockups](design/mockups/backdrops/README.md) · [Desktop comparison](design/mockups/backdrops/verification/desktop.webp)

## Desktop

- Street keeps the diagonal railing shadow on the left. Club’s beam comes from the upper right and now lands under the avatar’s feet, following the lighting adjustment requested after the mockup. Gala keeps the satin folds at the right edge.
- The logo, avatar, wardrobe and theme controls line up with the mockups. A full-size check of the 760 × 208 region around the wardrobe confirms the tab labels, garment names, Plus Jakarta Sans type and selected rings stay legible. The current app also shows the outfit feedback button added after the mockups.
- The live renderer draws the mannequin and its contact shadow over the photographs. The three WebP images total 88,424 bytes.

## Phone and short screens

At 390 × 844, the Club crop shows the upper-right beam and centers its pool under the feet. At 844 × 390 the pool follows the avatar to the left of the side wardrobe. Zooming in on the shoes also keeps them in the light. Street uses a 12% horizontal focus to retain the railing and Gala uses 79% to keep the drape at the right. [Phone comparison](design/mockups/backdrops/verification/phone.webp)

## Interaction checks

- Switched among all three styles, selected Gala with the keyboard and verified the demo restored Gala after a reload.
- Checked the actual setup component with a local test profile. Its cards displayed all three photographs and selecting Gala returned the `gala` choice.
- The final browser check reported no console errors. The production web build bundled all three images.

final result: passed
