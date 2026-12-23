One garment in the wardrobe rail: a clean cutout on a light tile that toggles on and off the avatar.

~~~jsx
<GarmentTile name="Camel wool coat" src="/garments/coat.png" equipped onToggle={toggle} onRemove={remove} />
<GarmentTile name="New upload" src={previewUrl} state="processing" />
<GarmentTile name="Ecru trouser" swatch="#D9CFBD" />
~~~

- States: processing (dimmed, shimmer, corner spinner), ready (cutout scales up 6% on hover, x appears top-left), equipped (2.5px acid ring, acid check badge pops in top-right).
- No text, price or card chrome on the tile. Without src it shows a hatched fabric chip in swatch as a placeholder.
