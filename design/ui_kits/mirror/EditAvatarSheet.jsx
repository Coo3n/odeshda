// Edit avatar sheet: the shared Face and Body capture under a single Build avatar CTA.
// Submitting closes the sheet; progress shows on the mirror itself.
function EditAvatarSheet({ onClose, onBuild }) {
  const { Sheet, Button } = window.SupergeilDesignSystem_a3156e;
  const [face, setFace] = React.useState({});
  const [body, setBody] = React.useState(null);
  return (
    <Sheet
      title="Edit avatar" description="Face and body are separate. Update either." onClose={onClose}
      footer={<Button size="lg" block onClick={() => onBuild(sgAvatarPayload(face, body))}>Build avatar</Button>}
    >
      <AvatarCapture face={face} setFace={setFace} body={body} setBody={setBody} />
    </Sheet>
  );
}

Object.assign(window, { EditAvatarSheet });
