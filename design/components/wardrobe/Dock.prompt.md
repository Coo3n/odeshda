Floating black dock anchored along the lower edge of the mirror; holds the Add clothes anchor and the garment rail.

~~~jsx
<Dock header={<FilterTabs options={['All', 'Tops', 'Outerwear', 'Bottoms']} value={filter} onChange={setFilter} />}>
  <IconButton icon="plus" label="Add clothes" variant="accent" />
  <span className="sg-dock__divider" />
  <GarmentRail>{tiles}</GarmentRail>
</Dock>
~~~

- Opaque chrome black, 28px radius, the same on every paper. Never taller than about a fifth of the mirror.
- orientation: horizontal (default, lower edge) or vertical (side edge, for landscape screens under about 560px tall). Match it on GarmentRail.
- header appears only when the wardrobe holds more than one garment.
