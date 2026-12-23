// Garment labels: asks an OpenAI model to look at one clothing photo and to put it into words.
//
// The labels of a garment are its name, a short description, its category and its tags.
// - The name is shown under the garment's tile, for example "OpenAI DevDay blue hoodie".
// - Voice control finds the garment a user asks for by the name, the description and the tags.
// - The wardrobe filter uses the tags.
// The model can pick the category and the tags only from the fixed lists in shared/garmentVocabulary.ts.
//
// Cost: every photo is one call to OpenAI, less than 0.05 cents with the model below (prices of December 2026).
// Only signed-in users can start one: the route in app.ts goes through forSignedInUser.
//
// The website's side is in web/src/services/garmentLabels.ts.
// The website also describes this step to the audience, in the explainer bubbles "clothesBuildingAndNaming" and
// "clothesBuildingOnly" (web/src/explainer/explainerBubbles.ts). Their texts say that an OpenAI model names and
// tags the garment, and that this needs a sign-in. When one of these changes here, change the texts in the same
// commit.
// Reference: https://developers.openai.com/api/docs/guides/images-vision
//            https://developers.openai.com/api/docs/guides/structured-outputs

import { CATEGORIES, TAG_GROUPS, type Category, type GarmentTag, type TagGroupKey } from '../../shared/garmentVocabulary.ts';
import { readOpenAiKey } from './config.ts';

const RESPONSES_URL = 'https://api.openai.com/v1/responses';

/** OpenAI's smallest model that reads images. In our test it named a photo as well as the larger gpt-6.1-terra, at a tenth of the price. */
const MODEL = 'gpt-6-luna';
/** "high" lets the model see the photo in full size. With "low" it misread small printed text: it read the year 2026 as 2023. */
const IMAGE_DETAIL = 'high';
/** How long OpenAI may take. A normal answer needs about 4 seconds. */
const TIMEOUT_MS = 30_000;

/** The photo formats the route accepts. OpenAI reads all three. */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/** The largest photo the route accepts. The website shrinks every photo to far less before it sends it. */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

// The model normally keeps to the lengths that the instructions ask for. These limits only stop a broken answer.
const MAX_NAME_LENGTH = 60;
const MAX_DESCRIPTION_LENGTH = 120;

// What the model is asked to do. This wording was tested with a real photo of a blue hoodie with the small print
// "OpenAI DevDay [2026]": 7 of 7 answers had the name "OpenAI DevDay blue hoodie".
// After you change the wording, the model or the image detail, test again: "npm run label-photo -- <photo>" in server/.
const INSTRUCTIONS = `The photo shows one piece of clothing. Name it for its owner's wardrobe list.
First find what is special about this garment, so the owner can tell it apart from similar ones: printed or stitched words, a logo or brand, a picture, a pattern, or an unusual detail. Look closely at small text and copy it exactly.
Then write the name: the special thing first, then the main colour and the type of garment. When nothing is special, use the colour, the material or the cut, and the type.
Hoodies, sweaters, shirts and T-shirts are tops. Coats, jackets and blazers are outerwear. Trousers, jeans, shorts and skirts are bottoms.
Last, choose the tags that fit the garment.`;

/** What the model is told about each group of tags. TypeScript reports a group in shared/garmentVocabulary.ts that has no entry here. */
const TAG_INSTRUCTIONS: Record<TagGroupKey, string> = {
  colour: 'The main colours of the fabric: one, or two when the garment clearly has two. Leave out the colour of small details such as cords, buttons or a logo.',
  type: 'The one word that says what the garment is. An empty list when no word fits.',
  pattern: 'Never an empty list. "logo": the garment has any words or a brand logo on it, also small ones. "print": it has a picture on it. "striped", "checked" and "floral": the pattern of the fabric. "plain": none of these.',
  material: 'Only a material that the photo clearly shows. An empty list in every other case.',
  style: 'The one style that fits best.',
};

/**
 * The name of one tag group's list in the model's answer, for example "pattern_tags".
 * Do not shorten it to the group's key. "pattern" and "type" are also words of the JSON schema language, and OpenAI
 * left a list that was named just "pattern" empty in every answer.
 */
const tagListName = (groupKey: TagGroupKey) => `${groupKey}_tags`;

/**
 * The form of the model's answer, as a JSON schema. OpenAI makes sure that the answer follows it ("strict").
 * The model fills in the fields in this order, so "special" comes first: the name is built from it.
 * OpenAI's rules for a strict schema: every field is listed in "required", and every object has additionalProperties false.
 */
const ANSWER_SCHEMA = {
  type: 'object',
  properties: {
    special: {
      type: 'string',
      description: 'What makes this garment special: words or a logo on it (copied exactly), a picture, a pattern or an unusual detail. Empty text when nothing is special.',
    },
    name: {
      type: 'string',
      description: 'Short name that is easy to say aloud, at most 6 words. First the special thing: for words on the garment, keep the brand or event name complete and leave out years, numbers, brackets and symbols. Then colour and type in lower case. Example: "City Marathon red T-shirt". Without a special thing: "Black zip hoodie".',
    },
    description: {
      type: 'string',
      description: 'The garment in plain spoken words: main colour and type, at most 8 words, lower case. Example: "black hoodie with a zip".',
    },
    category: { type: 'string', enum: CATEGORIES },
    // One list per tag group, for example colour_tags: ["blue"].
    ...Object.fromEntries(
      TAG_GROUPS.map(group => [tagListName(group.key), { type: 'array', description: TAG_INSTRUCTIONS[group.key], items: { type: 'string', enum: group.tags } }]),
    ),
  },
  required: ['special', 'name', 'description', 'category', ...TAG_GROUPS.map(group => tagListName(group.key))],
  additionalProperties: false,
};

/** One clothing photo, as the browser sent it. */
export interface GarmentPhoto {
  bytes: Buffer;
  /** One of PHOTO_TYPES. */
  mimeType: string;
}

export interface GarmentLabels {
  /** Shown under the garment's tile, for example "OpenAI DevDay blue hoodie". */
  name: string;
  /** The garment in plain spoken words, for example "blue hoodie with green drawstrings". Can be empty. */
  description: string;
  category: Category;
  /** Tags from shared/garmentVocabulary.ts, in the order of that file. Can be empty. */
  tags: GarmentTag[];
}

/** The labels, or why there are none (with the HTTP status for our own answer). */
export type GarmentLabelsResult = { labels: GarmentLabels } | { error: string; status: number };

/** Names one photo. The real one is labelGarmentAtOpenAi below; the tests pass a fake. */
export type LabelGarment = (photo: GarmentPhoto) => Promise<GarmentLabelsResult>;

/**
 * The text of the model's answer in a reply of OpenAI's Responses API, or null when the reply has none.
 * The reply holds a list of output items. The answer is the "output_text" part of a "message" item.
 * A refusal has a "refusal" part in its place, so it gives null here.
 */
function answerTextIn(reply: unknown): string | null {
  const output = typeof reply === 'object' && reply !== null && 'output' in reply ? reply.output : null;
  if (!Array.isArray(output)) return null;
  for (const item of output) {
    if (item?.type !== 'message' || !Array.isArray(item.content)) continue;
    for (const part of item.content) {
      if (part?.type === 'output_text' && typeof part.text === 'string') return part.text;
    }
  }
  return null;
}

/**
 * Reads the labels from a reply of OpenAI's Responses API. Null when the reply holds no usable answer.
 * The data comes from the network, so every field is checked. Words that are not in the vocabulary are dropped.
 */
export function readLabelsFromReply(reply: unknown): GarmentLabels | null {
  const text = answerTextIn(reply);
  if (text === null) return null;

  let answer: unknown;
  try {
    answer = JSON.parse(text);
  } catch {
    // The model stopped in the middle of its answer.
    return null;
  }
  if (typeof answer !== 'object' || answer === null) return null;
  const fields = answer as Record<string, unknown>;
  const { name, description, category } = fields;

  if (typeof name !== 'string' || !name.trim()) return null;
  const knownCategory = CATEGORIES.find(known => known === category);
  if (!knownCategory) return null;

  const knownTags: GarmentTag[] = [];
  for (const group of TAG_GROUPS) {
    const chosen = fields[tagListName(group.key)];
    if (!Array.isArray(chosen)) continue;
    // Going through the vocabulary, and not through the answer, keeps a fixed order and drops unknown and repeated words.
    for (const tag of group.tags) {
      if (chosen.includes(tag)) knownTags.push(tag);
    }
  }

  return {
    name: name.trim().slice(0, MAX_NAME_LENGTH),
    description: typeof description === 'string' ? description.trim().slice(0, MAX_DESCRIPTION_LENGTH) : '',
    category: knownCategory,
    tags: knownTags,
  };
}

/**
 * Asks OpenAI for the labels of one photo.
 *
 * SECRET: the OpenAI key is used only for this one call. Never put it in an answer to the browser or in a log line.
 */
export const labelGarmentAtOpenAi: LabelGarment = async photo => {
  const openAiKey = readOpenAiKey();
  if (!openAiKey) return { status: 503, error: 'Naming clothes is not set up. Add OPENAI_KEY to the .env file in the repo root.' };

  const body = {
    model: MODEL,
    input: [{
      role: 'user',
      content: [
        { type: 'input_text', text: INSTRUCTIONS },
        // The photo travels inside the request, as a "data URL".
        { type: 'input_image', image_url: `data:${photo.mimeType};base64,${photo.bytes.toString('base64')}`, detail: IMAGE_DETAIL },
      ],
    }],
    text: { format: { type: 'json_schema', name: 'garment_labels', strict: true, schema: ANSWER_SCHEMA } },
  };

  let response: Awaited<ReturnType<typeof fetch>>;
  try {
    response = await fetch(RESPONSES_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${openAiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { status: 502, error: 'OpenAI could not be reached, or took too long.' };
  }

  const reply: unknown = await response.json().catch(() => null);
  const labels = response.ok ? readLabelsFromReply(reply) : null;
  if (!labels) {
    // OpenAI's reply says what was wrong, for example a setting it does not accept. It contains neither the key nor the photo.
    console.error(`OpenAI did not name the garment (status ${response.status}).`, reply);
    return { status: 502, error: 'OpenAI did not name the garment.' };
  }
  return { labels };
};
