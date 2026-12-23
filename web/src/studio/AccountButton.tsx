import { useEffect, useRef, useState } from 'react';
import { createHeadPortrait, type HeadPortrait } from '../avatar/headPortrait';
import { IconButton } from '../components/core/IconButton';
import type { LoadedAvatarHead } from '../services/avatar';

interface AccountButtonProps {
  /** The user's 3D head, or null when no head is built yet. */
  avatarHead: LoadedAvatarHead | null;
  onClick: () => void;
}

/**
 * The round button that opens the account sheet. Once the user has a 3D head, the button shows the face,
 * and the face turns to look at the cursor. Without a head, and while the head loads, it shows the plain user icon.
 */
export function AccountButton({ avatarHead, onClick }: AccountButtonProps) {
  const faceRef = useRef<HTMLSpanElement>(null);
  // True once the 3D face is drawn. Until then the face element is see-through and the icon under it shows.
  const [faceDrawn, setFaceDrawn] = useState(false);

  useEffect(() => {
    if (!avatarHead) return;
    let portrait: HeadPortrait;
    try {
      portrait = createHeadPortrait(faceRef.current!, avatarHead.blobUrl, () => setFaceDrawn(true));
    } catch (error) {
      console.warn('Account button: WebGL is not available, so the icon stays', error);
      return;
    }
    return () => {
      portrait.dispose();
      setFaceDrawn(false);
    };
  }, [avatarHead]);

  return (
    <IconButton icon="user-round" label="Account" size="sm" variant="solid" className="kit-account" onClick={onClick}>
      <span ref={faceRef} className="kit-account__face" data-drawn={faceDrawn || undefined} />
    </IconButton>
  );
}
