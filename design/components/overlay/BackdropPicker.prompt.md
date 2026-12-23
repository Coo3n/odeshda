Three paper swatches for choosing the backdrop behind the avatar; large in the registration wizard, a small capsule on the mirror afterwards.

~~~jsx
<BackdropPicker size="xs" value={mood} onChange={setMood} />
<BackdropPicker size="lg" value={mood} onChange={setMood} />
~~~

- size: xs (black capsule of three 16px dots, floats on the mirror beside Clear outfit), sm (56px swatches with names, for sheets), lg (3:4 paper cards, for the registration step).
- The selected swatch gets the selection ring: acid in the product, white inside a .sg-neutral scope. sm and lg also show a check badge.
- Pass the picked value to MirrorViewport's mood prop.
