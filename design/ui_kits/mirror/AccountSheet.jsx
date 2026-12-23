// Account sheet for a signed-in user: who they are and the way out.
// Signing in and registering happen in the neutral wizard (Onboarding.jsx); the backdrop is switched on the mirror.
function AccountSheet({ session, onClose, onSignOut }) {
  const { Sheet, Button } = window.SupergeilDesignSystem_a3156e;
  return (
    <Sheet
      title="Account" description={'Signed in as ' + session.email} onClose={onClose}
      footer={<Button variant="outline" block onClick={onSignOut}>Sign out</Button>}
    />
  );
}

Object.assign(window, { AccountSheet });
