import { useRef, useState } from 'react';
import { Button } from '../components/core/Button';
import { Eyebrow } from '../components/core/Eyebrow';
import { TextButton } from '../components/core/TextButton';
import { Sheet } from '../components/overlay/Sheet';
import type { BodyProfile } from '../services/bodyProfile';
import { isLocalHead } from '../services/localHead';
import type { AvatarFiles, FacePhotos, Photo } from '../types';
import { AvatarCapture } from './AvatarCapture';
import { avatarFiles } from './avatarFiles';
import { BodyDetailsForm, toBodyDetailsDraft, toBodyProfile } from './BodyDetailsForm';

interface EditAvatarSheetProps {
  onClose: () => void;
  getIdToken?: () => Promise<string>;
  demo?: { hasHead: boolean; toggleModel: () => void; profile: BodyProfile };
  onBuild: (files: AvatarFiles, demoProfile?: BodyProfile) => void;
  previewing: boolean;
  onPreview: (file: File | null) => void;
}

/** Guests can adjust the same measurements that a signed-in user edits in Account. */
export function EditAvatarSheet({ onClose, getIdToken, onBuild, demo, previewing, onPreview }: EditAvatarSheetProps) {
  const picker = useRef<HTMLInputElement>(null);
  const [invalid, setInvalid] = useState(false);
  const [checking, setChecking] = useState(false);
  const openHead = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    setChecking(true);
    const valid = await isLocalHead(file);
    setChecking(false);
    if (!input.isConnected) return;
    setInvalid(!valid);
    if (valid) onPreview(file);
  };
  const [face, setFace] = useState<FacePhotos>({});
  const [body, setBody] = useState<Photo | null>(null);
  const [draft, setDraft] = useState(() => toBodyDetailsDraft(demo?.profile ?? null));
  const next = demo && toBodyProfile(draft);
  const changed = next && (next.gender !== demo?.profile.gender ||
    next.heightCm !== demo?.profile.heightCm || next.weightKg !== demo?.profile.weightKg);
  const files = avatarFiles(face, body);
  const ready = Boolean(files && (!demo || next) && (changed || files.face || files.body));
  const submit = () => {
    if (!ready || !files) return;
    onBuild(files, next ? { ...demo?.profile, ...next } : undefined);
  };
  return (
    <Sheet
      title="Edit avatar" description="Update your face, body or both." onClose={onClose}
      footer={<Button size="lg" block disabled={!ready || checking} onClick={submit}>
        {ready && !files?.face ? 'Update body' : 'Build avatar'}
      </Button>}
    >
      {demo && (
        <details className="demo-measurements">
          <summary>Body details · {draft.gender === 'female' ? 'Female' : 'Male'} · {draft.heightCm} cm · {draft.weightKg} kg</summary>
          <BodyDetailsForm value={draft} onChange={setDraft} />
        </details>
      )}
      <AvatarCapture getIdToken={getIdToken} face={face} setFace={setFace} body={body} setBody={setBody} />
      {files && !files.face && !files.body && !changed && (
        <section className="kit-section">
          <div className="kit-section__head">
            <Eyebrow as="h3">Saved 3D head</Eyebrow>
            <input ref={picker} type="file" accept=".glb" hidden onChange={event => openHead(event.currentTarget)} />
            <TextButton icon="rotate" disabled={checking} onClick={() => picker.current?.click()}>
              {checking ? 'Checking file…' : 'Open .glb'}
            </TextButton>
          </div>
          <p className="fit-guidance">Preview on this device without changing your avatar.</p>
          {invalid && <p className="fit-guidance" role="alert">Choose a complete Supergeil head file with embedded textures.</p>}
          {previewing && <Button variant="outline" block onClick={() => onPreview(null)}>Restore previous head</Button>}
        </section>
      )}
      {demo && files && !files.face && !files.body && !changed && <Button variant="quiet" block onClick={demo.toggleModel}>{demo.hasHead ? 'Use plain mannequin' : 'Use studio model'}</Button>}
    </Sheet>
  );
}
