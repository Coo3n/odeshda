// Turns the wardrobe into questions for OpenAI's Decisions API, and turns its answers into outfit changes.
//
// How the mirror understands "I want to wear the blue hoodie and the jeans":
// The Decisions API does not write text. It answers fixed questions by picking one of the choices we give it.
// We ask one question per clothing category (top, outer layer, bottom), and the choices are the garments of that
// category. So the answer can only be a garment that is really in the wardrobe.
//
// This file has no network code. liveSession.ts carries the questions and answers.
// The wording below was tested against the real API with about 20 sentences. Test again after you change it.
//
// Reference: https://developers.openai.com/api/docs/guides/decisions

import type { Category, Garment, Outfit } from '../types';

const CATEGORIES: Category[] = ['tops', 'outerwear', 'bottoms'];

/** How each category is called in the questions and in the reports. `one` is the name with "a" or "an" before it. */
const CATEGORY_WORDS: Record<Category, { name: string; one: string; examples: string }> = {
  tops: { name: 'top', one: 'a top', examples: 'a shirt, T-shirt, sweater, hoodie or tank top' },
  outerwear: { name: 'outer layer', one: 'an outer layer', examples: 'a coat, jacket or blazer' },
  bottoms: { name: 'bottom', one: 'a bottom', examples: 'trousers, jeans, shorts or a skirt' },
};

// The three choices that are not a garment. Every other choice is a garment id.
const KEEP = 'keep';
const TAKE_OFF = 'take_off';
const NOT_FOUND = 'not_found';

// "Put on the jeans" with two pairs of jeans gives two garments a similar probability.
// When the second garment reaches this share of the first one, the mirror asks which one is meant.
const UNCLEAR_SHARE = 0.5;

/** One "pick one" question, in the format of the Decisions API. */
export interface ChoiceQuestion {
  type: 'choice';
  /** The answer comes back under the same name. */
  name: Category | 'studio';
  instructions: string;
  choices: Array<{ value: string; description: string }>;
}

/** What the user asked for, worked out from the answers. */
export interface OutfitDecision {
  /** One entry per category that changes: the id of the garment to put on, or null to wear nothing there. */
  changes: Partial<Outfit>;
  /** What happened, in plain sentences. The voice says it to the user and the mirror shows it as a caption. */
  report: string;
}

/**
 * The text the Decisions API reads for one garment, for example "OpenAI DevDay blue hoodie: logo casual blue hoodie".
 * - The plain description helps most: people say "blue jeans", not "Washed indigo denim".
 * - The tags stand before the description, like adjectives. They let a user ask for "the sporty one" or "the top
 *   with the logo". A tag whose word is already in the name or the description is left out: here "blue" and "hoodie".
 *
 * This exact form was measured against the real API with 16 sentences, and 15 were understood. Without tags it was
 * 13. With all tags after the description, as "(tags: blue, hoodie, logo, casual)", it was 12.
 * The API reacts strongly to small changes of this text, so measure again after you change it.
 */
function describeGarment(garment: Garment): string {
  const ownWords = `${garment.name} ${garment.description ?? ''}`.toLowerCase();
  const newTags = (garment.tags ?? []).filter(tag => !ownWords.includes(tag));
  const words = [...newTags, garment.description].filter(Boolean).join(' ');
  return words ? `${garment.name}: ${words}` : garment.name;
}

/** The questions for the current wardrobe. Garments that are still processing cannot be chosen. */
export function buildOutfitQuestions(garments: Garment[]): ChoiceQuestion[] {
  const wearable = garments.filter(garment => garment.status === 'ready');
  return CATEGORIES.map(category => {
    const { name, one, examples } = CATEGORY_WORDS[category];
    return {
      type: 'choice',
      name: category,
      instructions:
        `A person talks to a fitting mirror that dresses their avatar. Decide only about the avatar's ${name} (${examples}), ` +
        `and only from the person's latest request. Coats, jackets and blazers are outer layers, not tops. ` +
        `Choose a garment when the person asks to wear it or describes it. ` +
        `Choose ${TAKE_OFF} only when the person wants no ${name} at all. ` +
        `Choose ${NOT_FOUND} when the person asks for ${one} that no garment in the list matches. ` +
        `Choose ${KEEP} in every other case, also when the sentence is about other clothes or not meant for the mirror.`,
      choices: [
        ...wearable.filter(garment => garment.category === category).map(garment => ({ value: garment.id, description: describeGarment(garment) })),
        { value: KEEP, description: `Nothing is said about the ${name}.` },
        { value: TAKE_OFF, description: `The person wants to wear no ${name}.` },
        { value: NOT_FOUND, description: `The person asks for ${one} that is not in this list.` },
      ],
    };
  });
}

/** The parts of one answer that this file reads. The data comes from the network, so every field may be missing. */
interface ChoiceAnswer {
  name?: unknown;
  choice?: unknown;
  probabilities?: unknown;
}

/** "a", "a and b", "a, b and c". */
function joinWithAnd(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * The garments of one category that the answer gives a real chance, most likely first.
 * More than one garment means the request was not clear, for example "the jeans" with two pairs of jeans.
 */
function likelyGarments(answer: ChoiceAnswer, chosen: Garment, candidates: Garment[]): Garment[] {
  if (!Array.isArray(answer.probabilities)) return [chosen];
  const chanceOf = (garment: Garment): number => {
    const entry = (answer.probabilities as Array<{ value?: unknown; probability?: unknown }>).find(item => item?.value === garment.id);
    return typeof entry?.probability === 'number' ? entry.probability : 0;
  };
  const limit = chanceOf(chosen) * UNCLEAR_SHARE;
  const others = candidates.filter(garment => garment.id !== chosen.id && chanceOf(garment) > 0 && chanceOf(garment) >= limit);
  return [chosen, ...others.sort((first, second) => chanceOf(second) - chanceOf(first))];
}

/**
 * Reads the answers to the questions from buildOutfitQuestions.
 * `answers` is the "answers" list of a decision, as it arrived from the network. Anything unexpected in it counts as "no change".
 */
export function readOutfitAnswers(answers: unknown, garments: Garment[]): OutfitDecision {
  const changes: Partial<Outfit> = {};
  const putOn: string[] = [];
  const otherSentences: string[] = [];

  for (const category of CATEGORIES) {
    const answer: ChoiceAnswer | undefined = Array.isArray(answers) ? answers.find(item => item?.name === category) : undefined;
    const { name } = CATEGORY_WORDS[category];
    if (!answer || typeof answer.choice !== 'string' || answer.choice === KEEP) continue;

    if (answer.choice === TAKE_OFF) {
      changes[category] = null;
      // True in both cases: a garment was taken off, or the avatar wore nothing there before.
      otherSentences.push(`The avatar wears no ${name} now.`);
      continue;
    }
    const candidates = garments.filter(garment => garment.category === category && garment.status === 'ready');
    const chosen = candidates.find(garment => garment.id === answer.choice);
    // No such garment: the user asked for something the wardrobe does not have, or the garment was removed a moment ago.
    if (!chosen) {
      otherSentences.push(`The wardrobe has no ${name} like that.`);
      continue;
    }
    const likely = likelyGarments(answer, chosen, candidates);
    if (likely.length > 1) {
      otherSentences.push(`Which ${name} do you mean: ${likely.map(garment => `the ${garment.name}`).join(' or ')}?`);
      continue;
    }
    changes[category] = chosen.id;
    putOn.push(`the ${chosen.name}`);
  }

  const sentences = [...(putOn.length ? [`The avatar now wears ${joinWithAnd(putOn)}.`] : []), ...otherSentences];
  return { changes, report: sentences.length ? sentences.join(' ') : 'Nothing in the wardrobe matches this request, so nothing changed.' };
}
