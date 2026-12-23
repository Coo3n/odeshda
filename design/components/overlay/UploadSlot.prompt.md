Dashed photo slot for avatar capture: click or drop a file, then it shows the photo with its label as a chip.

~~~jsx
<UploadSlot label="Front" icon="scan-face" value={front} onChange={(file, url) => setFront(url)} />
<UploadSlot label="Full-body photo" hint="Standing, arms relaxed" icon="person-standing" shape="wide" />
~~~

- shape: portrait (3:4, for the three face angles) or wide (for the single body photo).
- onChange(file, previewUrl); clearing calls onChange(null, null).
