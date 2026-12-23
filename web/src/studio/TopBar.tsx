import { AUTH0_ENABLED } from '../config';
import { Button } from '../components/core/Button';
import { Logo } from '../components/core/Logo';
import { TextButton } from '../components/core/TextButton';
import type { LoadedAvatarHead } from '../services/avatar';
import { AccountButton } from './AccountButton';

interface TopBarProps {
  signedIn: boolean;
  /** The user's 3D head, shown as the face in the account button. Null when no head is built yet. */
  avatarHead: LoadedAvatarHead | null;
  onEditAvatar: () => void;
  /** Opens the account sheet. Only reachable when signed in. */
  onAccount: () => void;
  /** Opens the setup wizard. Only reachable in the demo studio. */
  onSignIn: () => void;
}

/** Floating top bar: the Supergeil logo on the left; "Edit avatar" plus "Sign in" (demo studio) or the account button (signed in) on the right. */
export function TopBar({ signedIn, avatarHead, onEditAvatar, onAccount, onSignIn }: TopBarProps) {
  return (
    <header className="kit-top">
      <Logo height={40} />
      <div className="kit-top__actions">
        <TextButton onClick={onEditAvatar}>Edit avatar</TextButton>
        {signedIn
          ? <AccountButton avatarHead={avatarHead} onClick={onAccount} />
          : AUTH0_ENABLED ? <Button variant="solid" size="sm" onClick={onSignIn}>Sign in</Button> : null}
      </div>
    </header>
  );
}
