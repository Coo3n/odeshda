import type { Garment, GarmentTag, Outfit } from '../types';

// The order matches the portrait sheet, left to right and top to bottom.
export const CRITICS = [
  { id: 'cruella', name: 'Cruella de Vil', lens: 'Drama and contrast' },
  { id: 'anna', name: 'Anna Wintour', lens: 'The editorial edit' },
  { id: 'karl', name: 'Karl Lagerfeld', lens: 'Precision and tailoring' },
  { id: 'coco', name: 'Coco Chanel', lens: 'Ease and elegance' },
  { id: 'law', name: 'Law Roach', lens: 'Red-carpet storytelling' },
  { id: 'iris', name: 'Iris Apfel', lens: 'Colour and collecting' },
] as const;

export type CriticId = (typeof CRITICS)[number]['id'];
export type CritiqueNotes = Record<CriticId, string>;

export type CriticSuggestions = Partial<Record<CriticId, Partial<Outfit>>>;
export interface CriticReview {
  critiques: CritiqueNotes;
  suggestions: CriticSuggestions;
}

const favourites: Record<CriticId, GarmentTag[]> = {
  cruella: ['leather', 'black', 'red', 'white', 'blazer', 'coat'],
  anna: ['shirt', 'blouse', 'blazer', 'formal', 'trousers'],
  karl: ['skirt', 'blazer', 'trousers', 'shirt', 'black'],
  coco: ['tank top', 'knit', 'cardigan', 'beige', 'white', 'plain'],
  law: ['coat', 'jacket', 'leather', 'skirt', 'blazer', 'print'],
  iris: ['floral', 'print', 'striped', 'checked', 'orange', 'purple', 'pink', 'red', 'yellow', 'green', 'blue'],
};

function localNote(id: CriticId, piece: Garment, worn: readonly Garment[]) {
  const name = piece.name.toLowerCase();
  const current = worn.find(item => item.category === piece.category);
  const anchor = (current ?? worn[0]).name.toLowerCase();
  const has = (tag: GarmentTag) => piece.tags?.includes(tag);
  switch (id) {
    case 'cruella': return has('leather')
      ? `Darling, the ${anchor} is being terribly polite. Give me the ${name}. A little leather will put some bite into it.`
      : `Darling, the ${anchor} is being terribly polite. Give me the ${name}. I want an entrance.`;
    case 'anna': return has('shirt') && current
      ? `Cut the ${anchor}. Use the ${name}. The collar gives this look a sharper line.`
      : `The ${anchor} needs focus. ${current ? 'Replace it with' : 'Add'} the ${name}. Then stop.`;
    case 'karl': return has('skirt') && current
      ? `The ${anchor} takes up too much space. Try the ${name}. The change of hem will do more than another layer.`
      : `The ${piece.category === 'bottoms' ? 'hem' : 'shoulder'} decides the silhouette. Try the ${name} and watch where the line breaks.`;
    case 'coco': return has('tank top') && current
      ? `The ${anchor} does too much. A bare shoulder and the ${name} would give the rest a little room.`
      : `I would keep things simple. ${current ? 'Trade the ' + anchor + ' for' : 'Slip on'} the ${name} and leave the rest alone.`;
    case 'law': return has('coat') && piece.length === 'long'
      ? `Give me the ${name}. That long line is the first thing you’ll see when you walk in. The ${anchor} can take a supporting role.`
      : `Who’s getting top billing here? Put the ${name} in the lead. I want that to be the first thing we see.`;
    case 'iris': return has('denim') && worn.some(item => item.category === 'tops' && item.tags?.includes('blue'))
      ? `I’d double up on the blue with the ${name}. Two shades are much more fun than one, and neither has to match!`
      : `I’d like to see the ${name} in the mix. A little mischief never hurt a wardrobe, did it?`;
  }
}

/** Keep the demo usable while a mirror review is loading, offline, or unavailable. */
export function localReview(outfit: readonly Garment[], garments: readonly Garment[]): CriticReview {
  const suggestions: CriticSuggestions = {};
  const critiques = {} as CritiqueNotes;
  const available = garments.filter(item => item.status === 'ready' && !outfit.some(worn => worn.id === item.id));
  const missing = !outfit.some(item => item.category === 'bottoms') ? 'bottoms'
    : outfit.every(item => item.category === 'bottoms') ? 'tops' : null;
  const fillGap = available.filter(item => item.category === missing);
  const choices = fillGap.length ? fillGap : available;
  const used = new Set<string>();
  for (const { id } of CRITICS) {
    if (!outfit.length || !choices.length) {
      critiques[id] = outfit.length ? 'Add another piece to get a new suggestion.' : 'Put on a piece to get a critique.';
      continue;
    }
    // Prefer a different edit from each stylist whenever there are enough pieces.
    if (used.size === choices.length) used.clear();
    const pool = choices.filter(piece => !used.has(piece.id));
    const pick = favourites[id].map(tag => pool.find(piece => piece.tags?.includes(tag))).find(Boolean) ?? pool[0];
    used.add(pick.id);
    critiques[id] = localNote(id, pick, outfit);
    suggestions[id] = { [pick.category]: pick.id };
  }
  return { critiques, suggestions };
}

function encodeJpeg(image: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(image);
  });
}

export function parseReview(answer: unknown, choices: readonly Garment[]): CriticReview | null {
  if (!answer || typeof answer !== 'object') return null;
  const { critiques, suggestions } = answer as Partial<CriticReview>;
  if (!critiques || !suggestions) return null;
  const verified: CriticSuggestions = {};
  for (const { id } of CRITICS) {
    const note = critiques[id];
    const change = suggestions[id];
    if (typeof note !== 'string' || !note.trim() || note.length > 1000 ||
        !change || typeof change !== 'object' || Object.keys(change).length !== 1) return null;
    const piece = choices.find(item => item.status === 'ready' && change[item.category] === item.id);
    if (!piece) return null;
    verified[id] = { [piece.category]: piece.id };
  }
  return { critiques, suggestions: verified };
}

export async function fetchCritiques(
  image: Blob, outfit: readonly Garment[], garments: readonly Garment[], idToken: string, signal: AbortSignal,
): Promise<CriticReview> {
  const choices = garments.filter(item => item.status === 'ready' && !outfit.some(worn => worn.id === item.id))
    .slice(0, 64 - outfit.length);
  const wardrobe = [...outfit, ...choices].map(({ id, name, category }, index) => ({
    id, name: name.slice(0, 120), category, worn: index < outfit.length,
  }));
  const response = await fetch('/api/critics/review', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jpeg: await encodeJpeg(image), wardrobe }),
    signal,
  });
  if (!response.ok) throw new Error('Mirror review unavailable.');
  const result = parseReview(await response.json(), choices);
  if (!result) throw new Error('Incomplete mirror review.');
  return result;
}
