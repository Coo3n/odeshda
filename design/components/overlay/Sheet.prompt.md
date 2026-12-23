Black sheet that opens over the dimmed, blurred mirror for secondary flows (account, edit avatar).

~~~jsx
<Sheet title="Edit avatar" description="Face and body are separate. Update either." onClose={close}
  footer={<Button size="lg" block>Build avatar</Button>}>
  <UploadSlot label="Front" icon="scan-face" />
</Sheet>
~~~

- Renders absolutely inside its nearest positioned ancestor, so place it inside MirrorViewport; pass fixed to cover the window.
- variant: center (default) or drawer (slides in from the right).
- Opaque chrome black with a 28px radius; everything inside gets white ink automatically.
- One primary Button in the footer, at most one quiet action under it.
