import { useId, useState } from 'react';
import { Button } from '../components/core/Button';
import { Sheet } from '../components/overlay/Sheet';
import type { BodyProfile } from '../services/bodyProfile';
import { BodyDetailsForm, toBodyDetailsDraft, toBodyProfile, type BodyDetailsDraft } from './BodyDetailsForm';

interface AccountSheetProps {
  email: string;
  bodyProfile: BodyProfile | null;
  /** Saves the updated body details. The parent closes the sheet on success; on failure the promise rejects. */
  onSaveBodyProfile: (profile: BodyProfile) => Promise<void>;
  onClose: () => void;
  onSignOut: () => void;
}

const sameBodyProfile = (first: BodyProfile, second: BodyProfile | null) =>
  second !== null
  && first.gender === second.gender
  && first.heightCm === second.heightCm
  && first.weightKg === second.weightKg;

/** Sheet for a signed-in user: who they are, their body details, and the way out. */
export function AccountSheet({ email, bodyProfile, onSaveBodyProfile, onClose, onSignOut }: AccountSheetProps) {
  const formId = useId();
  const [draft, setDraft] = useState<BodyDetailsDraft>(() => toBodyDetailsDraft(bodyProfile));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const nextProfile = toBodyProfile(draft);
  const hasChanges = nextProfile !== null && !sameBodyProfile(nextProfile, bodyProfile);

  const handleDraftChange = (nextDraft: BodyDetailsDraft) => {
    setDraft(nextDraft);
    if (saveError) setSaveError(null);
  };

  const save = () => {
    if (!nextProfile || !hasChanges || saving) return;
    setSaving(true);
    setSaveError(null);
    onSaveBodyProfile(nextProfile).catch((error: unknown) => {
      setSaving(false);
      setSaveError(error instanceof Error ? error.message : 'Try again.');
    });
  };

  return (
    <Sheet
      title="Account" description={'Signed in as ' + email} onClose={onClose}
      footer={
        <>
          <Button type="submit" form={formId} size="lg" block loading={saving} disabled={!hasChanges}>Save</Button>
          {saveError ? <p className="kit-sheet__error" role="alert">Your details were not saved. {saveError}</p> : null}
          <Button variant="outline" block onClick={onSignOut}>Sign out</Button>
        </>
      }
    >
      <form id={formId} onSubmit={event => { event.preventDefault(); save(); }}>
        <BodyDetailsForm value={draft} onChange={handleDraftChange} />
      </form>
    </Sheet>
  );
}
