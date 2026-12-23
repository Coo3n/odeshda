The vertical fitting-mirror stage: a coloured studio paper, spotlight, the avatar, drag-to-rotate, scroll or pinch to zoom, and calm fitting and building feedback.

~~~jsx
<MirrorViewport
  mood="street" baseAvatarUrl="/avatars/me.glb" equippedGarments={worn} isFitting={fitting} livePose={pose}
  renderAvatar={ctx => <GlbViewer {...ctx} />} onDropFiles={addClothes}
  style={{ height: '100%', aspectRatio: '9 / 16', '--mirror-inset-bottom': '190px' }}>
  <TopBar /><WardrobeDock />
</MirrorViewport>
~~~

- mood picks the set: street (violet paper), club (black concrete), gala (bone). It also flips the ink of everything placed directly on the glass.
- renderAvatar(ctx) is where a Three.js or React Three Fiber .glb viewer mounts; ctx adds rotation (degrees) and zoom to the four data props. Without it, an image baseAvatarUrl is shown, otherwise a placeholder.
- Gestures live on the glass only: horizontal drag rotates, wheel or pinch zooms about the pointer, vertical drag pans while zoomed, double-click resets.
- isFitting shows a sheen and the Fitting… caption; isBuilding hides the avatar and pulses the light with buildStatus lines.
- Fill the whole screen in both orientations. Tell the stage what covers it with --mirror-inset-bottom (bottom dock) or --mirror-inset-right (side dock) so captions and the spotlight stay centred on the avatar.
- Keep at least 80% of the mirror clear. Children are overlays and must be absolutely positioned; a Sheet placed here dims and blurs the mirror behind it.
