import { useEffect, useState } from 'react';
import { EXPLAINER_BUBBLES, type BubbleId } from './explainerBubbles';

export interface ShownBubble {
  id: BubbleId;
  pictures: string[];
}

/** Follow actual progress. Fast builds can skip steps between two browser frames. */
export function useExplainer() {
  const [shown, setShown] = useState<ShownBubble | null>(null);
  useEffect(() => {
    if (!shown || EXPLAINER_BUBBLES[shown.id].kind !== 'result') return;
    const timer = setTimeout(() => setShown(current => current === shown ? null : current), 4500);
    return () => clearTimeout(timer);
  }, [shown]);

  return {
    shown,
    show: (id: BubbleId, pictures: string[] = []) => setShown({ id, pictures }),
    clear: () => setShown(null),
  };
}
