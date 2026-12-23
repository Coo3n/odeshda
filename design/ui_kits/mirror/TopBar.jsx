// Minimal floating top bar: wordmark left; Edit avatar plus either Sign in (demo studio) or the account icon (signed in).
function TopBar({ signedIn, onEditAvatar, onAccount, onRegister }) {
  const { Wordmark, TextButton, IconButton, Button } = window.SupergeilDesignSystem_a3156e;
  return (
    <header className="kit-top">
      <Wordmark />
      <div className="kit-top__actions">
        <TextButton onClick={onEditAvatar}>Edit avatar</TextButton>
        {signedIn
          ? <IconButton icon="user-round" label="Account" size="sm" variant="solid" onClick={onAccount} />
          : <Button variant="solid" size="sm" onClick={onRegister}>Sign in</Button>}
      </div>
    </header>
  );
}

Object.assign(window, { TopBar });
