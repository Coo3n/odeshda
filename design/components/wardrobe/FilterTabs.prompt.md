Very quiet row of text filters tucked above the garment rail; show it only when the wardrobe holds more than one item.

~~~jsx
<FilterTabs options={['All', 'Tops', 'Outerwear', 'Bottoms']} value={filter} onChange={setFilter} />
~~~

- 12px semibold in secondary ink; the active item turns primary with a 2px acid underline. No pills, no counts.
