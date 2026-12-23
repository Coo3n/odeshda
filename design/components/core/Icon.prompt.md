Lucide glyph at a 2px stroke in currentColor; use it for every icon so weight stays consistent.

~~~jsx
<Icon name="plus" />
<Icon name="video" size={14} />
~~~

- 22 bundled glyphs (see IconName). To add one, copy the Lucide SVG into assets/icons/ and add its body to Icon.jsx.
- Sizes in use: 12, 14, 16, 20. Never filled. Colour is the ink of whatever it sits on.
