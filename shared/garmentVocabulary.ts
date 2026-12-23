// The fixed words that describe a garment: its category and its tags.
//
// The server and the website both import this file, so every list exists only once.
// - The server lets the OpenAI model choose only from these words when it names an uploaded photo
//   (server/src/garmentLabels.ts).
// - The website filters the wardrobe by the tags (web/src/studio/wardrobeFilter.ts), and voice control reads them to find
//   the garment a user asks for (web/src/voice/outfitQuestions.ts).
//
// To add a tag: add the word to one group below. Nothing else is needed. New uploads can get the tag at once.
// To add a group: add it below, then say what it means in TAG_INSTRUCTIONS in server/src/garmentLabels.ts.
// TypeScript reports the missing entry.
//
// Rules for tags, checked by server/test/garmentLabels.test.ts:
// - A tag is written in lower case, the way a person would say it.
// - A tag is in one group only, because a garment keeps its tags in one flat list.
//
// Keep this file plain data without imports. Node (the server) and the browser (the website) both load it.

/** The avatar wears at most one garment per category. Outerwear goes over tops. */
export const CATEGORIES = ['tops', 'outerwear', 'bottoms'] as const;

export type Category = (typeof CATEGORIES)[number];

/**
 * The tags, in groups. `label` is the heading of the group in the wardrobe filter.
 * The order here is the order on screen.
 */
export const TAG_GROUPS = [
  {
    key: 'colour',
    label: 'Colour',
    tags: ['black', 'white', 'grey', 'beige', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'],
  },
  {
    key: 'type',
    label: 'Type',
    tags: [
      't-shirt', 'shirt', 'polo shirt', 'blouse', 'tank top', 'sweater', 'hoodie', 'sweatshirt',
      'jacket', 'coat', 'blazer', 'vest', 'cardigan',
      'jeans', 'trousers', 'joggers', 'shorts', 'skirt', 'leggings',
    ],
  },
  {
    key: 'pattern',
    label: 'Pattern',
    tags: ['plain', 'striped', 'checked', 'floral', 'print', 'logo'],
  },
  {
    key: 'material',
    label: 'Material',
    tags: ['denim', 'knit', 'leather'],
  },
  {
    key: 'style',
    label: 'Style',
    tags: ['casual', 'sporty', 'formal'],
  },
] as const;

export type TagGroup = (typeof TAG_GROUPS)[number];

export type TagGroupKey = TagGroup['key'];

/** Any tag of any group. */
export type GarmentTag = TagGroup['tags'][number];
