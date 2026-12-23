import { Button } from '../components/core/Button';
import { TextButton } from '../components/core/TextButton';
import { Sheet } from '../components/overlay/Sheet';
import type { Garment } from '../types';

interface RemoveGarmentSheetProps {
  /** The garment the user wants to remove. */
  garment: Garment;
  /** The user pressed "Remove". The caller removes the garment and closes the popup. */
  onRemove: () => void;
  /** The user wants to keep the garment: "Keep it", the close button, a click beside the popup, or the Escape key. */
  onClose: () => void;
}

/**
 * Popup that asks before a garment is removed from the wardrobe. The × on a garment tile opens it (Studio.tsx).
 * It protects against a wrong click: a removed upload is gone for good, and for a signed-in user it is also
 * deleted from the account.
 */
export function RemoveGarmentSheet({ garment, onRemove, onClose }: RemoveGarmentSheetProps) {
  return (
    <Sheet
      title="Remove this garment?" description={`"${garment.name}" will be removed from your wardrobe.`} onClose={onClose}
      footer={
        <>
          <Button size="lg" block icon="trash-2" onClick={onRemove}>Remove</Button>
          <TextButton tone="quiet" onClick={onClose}>Keep it</TextButton>
        </>
      }
    />
  );
}
