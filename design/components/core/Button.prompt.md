Pill button for actions; use exactly one primary (acid) per view and keep everything else solid, outline or quiet.

~~~jsx
<Button size="lg" block>Build avatar</Button>
<Button variant="outline" icon="plus">Add clothes</Button>
<Button variant="quiet" size="sm" icon="video" aria-pressed={live}>Live movement</Button>
~~~

- variant: primary (acid fill, black ink), solid (black on paper, white on chrome), outline, quiet (no chrome until hover).
- size: sm 34px, md 44px, lg 52px. block stretches to the container.
- loading swaps the icon for a spinner. Quiet buttons take aria-pressed for toggles.
- Labels are bold, sentence case, two or three words. Ink adapts to the surface automatically.
