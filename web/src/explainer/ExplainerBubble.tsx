import { EXPLAINER_BUBBLES, type BubblePlace } from './explainerBubbles';
import type { ShownBubble } from './useExplainer';

interface ExplainerBubbleProps {
  /** The bubble that is on screen now, or null. From useExplainer. */
  shown: ShownBubble | null;
  /** This component draws the bubble only when the bubble belongs to this place. */
  place: BubblePlace;
}

/**
 * Draws the explainer bubble at one place of the screen: a black box with an arrow, a title, sometimes a row of
 * pictures, and a short text.
 *
 * Studio.tsx renders this component once for every place, because the CSS positions a bubble against the element
 * it is drawn in. Only the one whose place matches the current bubble draws something.
 */
export function ExplainerBubble({ shown, place }: ExplainerBubbleProps) {
  if (!shown) return null;
  const bubble = EXPLAINER_BUBBLES[shown.id];
  if (bubble.place !== place) return null;
  return (
    // The key makes React build a new element for every bubble, so the entry animation plays again.
    // The bubble is black in every backdrop, like the dock: sg-chrome gives it the black background and white ink.
    <aside key={shown.id} role="status" className={`kit-explainer kit-explainer--${place} kit-explainer--${bubble.kind} sg-chrome`}>
      <p className="kit-explainer__title">{bubble.title}</p>
      {shown.pictures.length ? (
        <div className="kit-explainer__pictures">
          {shown.pictures.map(url => <img key={url} className="kit-explainer__picture" src={url} alt="" draggable={false} />)}
        </div>
      ) : null}
      <p className="kit-explainer__text">{bubble.text}</p>
    </aside>
  );
}
