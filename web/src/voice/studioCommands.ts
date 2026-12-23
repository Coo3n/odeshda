import type { CriticId } from '../critics/critics';
import type { Mood } from '../types';
import type { ChoiceQuestion } from './outfitQuestions';

export type StudioAction =
  | { type: 'feedback' | 'undo' | 'compare' | 'turn' | 'front' | 'hideWardrobe' | 'showWardrobe' }
  | { type: 'suggestion'; critic?: CriticId }
  | { type: 'backdrop'; mood?: Mood };

/** Ask one extra question alongside the three garment questions. A request like "How does the
 * jacket look?" can name a garment without asking to wear it. Only "clothes" uses the garment answers. */
export function buildStudioCommands(critics: readonly { id: CriticId; name: string }[], moods: readonly Mood[]) {
  const choices: ChoiceQuestion['choices'] = [];
  const commands = new Map<string, StudioAction | 'clothes' | null>();
  const add = (value: string, description: string, command: StudioAction | 'clothes' | null) => {
    choices.push({ value, description });
    commands.set(value, command);
  };

  add('ignore', 'Unrelated speech, background noise or no request.', null);
  add('clothes', 'Wear, change or remove clothing by name or description, e.g. "show me the blue hoodie".', 'clothes');
  add('feedback', 'Ask for advice, a review or a suggestion, e.g. "How do I look?" or "What do the stylists think?"', { type: 'feedback' });
  add('suggestion', 'Try the current suggestion without naming a stylist, e.g. "show me" or "try that".', { type: 'suggestion' });
  for (const { id, name } of critics) {
    add(`suggestion_${id}`, `Try ${name}’s suggestion, e.g. "show me ${name.split(' ')[0]}’s look".`, { type: 'suggestion', critic: id });
  }
  add('undo', 'Undo an outfit change, go back or restore the previous look.', { type: 'undo' });
  add('compare', 'Compare both looks, see before and after or show the two outfits side by side.', { type: 'compare' });
  add('turn', 'Turn around, rotate the avatar or see the outfit from behind.', { type: 'turn' });
  add('front', 'Return to the front, face me or reset the view.', { type: 'front' });
  add('backdrop', 'Change the background or backdrop without naming one.', { type: 'backdrop' });
  for (const mood of moods) {
    add(`backdrop_${mood}`, `Switch to the ${mood} backdrop.`, { type: 'backdrop', mood });
  }
  add('hide_wardrobe', 'Hide or close the wardrobe, closet or clothing rail.', { type: 'hideWardrobe' });
  add('show_wardrobe', 'Show or open the wardrobe, closet or clothing rail.', { type: 'showWardrobe' });

  const question: ChoiceQuestion = {
    type: 'choice',
    name: 'studio',
    instructions:
      'Choose the fitting mirror action requested in the latest sentence. Prefer a named stylist or backdrop when specified. ' +
      'Asking for an opinion is feedback. Applying an existing recommendation is a suggestion. ' +
      'Choose clothes only for a direct garment request, including a garment description on its own.',
    choices,
  };

  function read(answers: unknown) {
    if (!Array.isArray(answers)) return null;
    const answer = answers.find(item => item?.name === question.name);
    return commands.get(answer?.choice) ?? null;
  }

  return { question, read };
}
