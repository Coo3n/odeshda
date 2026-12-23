// Face (three angles, optional webcam capture) and Body (one photo): two decoupled sections.
// Shared by the registration wizard and the Edit avatar sheet. State lives in the parent.
function sgAvatarPayload(face, body) {
  return {
    face: { front: face.front && face.front.file, left: face.left && face.left.file, right: face.right && face.right.file },
    body: body && body.file,
  };
}
function sgHasPhotos(face, body) { return !!(face.front || face.left || face.right || body); }

function AvatarCapture({ face, setFace, body, setBody }) {
  const { UploadSlot, Eyebrow, TextButton, Button, PipPreview, StatusCaption } = window.SupergeilDesignSystem_a3156e;
  const [cam, setCam] = React.useState(null);
  const video = React.useRef(null);
  const stream = React.useRef(null);

  const stopTracks = () => { if (stream.current) stream.current.getTracks().forEach(t => t.stop()); stream.current = null; };
  React.useEffect(() => stopTracks, []);
  React.useEffect(() => {
    const v = video.current;
    if (!v || !cam || !cam.stream) return;
    v.srcObject = cam.stream;
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
  }, [cam]);

  const toggleCam = async () => {
    if (cam) { stopTracks(); setCam(null); return; }
    setCam({});
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      stream.current = s; setCam({ stream: s });
    } catch (e) { setCam({ error: 'No camera found' }); }
  };

  const next = window.SG_FACE_SLOTS.find(s => !face[s.key]);
  const capture = () => {
    const v = video.current;
    if (!v || !v.videoWidth || !next) return;
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    const x = c.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(v, 0, 0);
    c.toBlob(blob => {
      if (!blob) return;
      setFace(f => ({ ...f, [next.key]: { file: new File([blob], next.key + '.jpg', { type: 'image/jpeg' }), url: URL.createObjectURL(blob) } }));
    }, 'image/jpeg', 0.92);
  };

  return (
    <div className="kit-capture-set">
      <section className="kit-section">
        <div className="kit-section__head">
          <Eyebrow as="h3">Face</Eyebrow>
          <TextButton tone="quiet" icon="webcam" onClick={toggleCam}>{cam ? 'Stop webcam' : 'Use webcam'}</TextButton>
        </div>
        {cam ? (
          <div className="kit-capture">
            <PipPreview label="" width={66} message={cam.error || 'Starting camera'}>
              {cam.stream ? <video ref={video} className="sg-pip__media sg-pip__media--mirrored" muted playsInline autoPlay /> : null}
            </PipPreview>
            {cam.error ? <StatusCaption>Upload photos instead</StatusCaption>
              : next ? <Button variant="outline" size="sm" icon="camera" disabled={!cam.stream} onClick={capture}>{'Capture ' + next.label.toLowerCase()}</Button>
              : <StatusCaption>All three angles captured</StatusCaption>}
          </div>
        ) : null}
        <div className="kit-slots">
          {window.SG_FACE_SLOTS.map(s => (
            <UploadSlot
              key={s.key} label={s.label} icon="scan-face" value={face[s.key] ? face[s.key].url : null}
              onChange={(file, url) => setFace(f => ({ ...f, [s.key]: file ? { file, url } : null }))}
            />
          ))}
        </div>
      </section>
      <section className="kit-section">
        <div className="kit-section__head"><Eyebrow as="h3">Body</Eyebrow></div>
        <UploadSlot
          label="Full-body photo" hint="Standing, arms relaxed" icon="person-standing" shape="wide"
          value={body ? body.url : null} onChange={(file, url) => setBody(file ? { file, url } : null)}
        />
      </section>
    </div>
  );
}

Object.assign(window, { AvatarCapture, sgAvatarPayload, sgHasPhotos });
