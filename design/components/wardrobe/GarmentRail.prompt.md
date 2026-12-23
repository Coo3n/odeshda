Horizontally scrolling row of garment tiles inside the Dock; the right edge fades to hint at more.

~~~jsx
<GarmentRail>
  {garments.map(g => <GarmentTile key={g.id} name={g.name} src={g.src} equipped={g.on} onToggle={() => toggle(g)} />)}
</GarmentRail>
~~~

- No scrollbar; mouse wheel scrolls sideways. Shows emptyLabel when it has no children.
