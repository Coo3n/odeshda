import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Eyebrow } from '../components/core/Eyebrow';
import { TextButton } from '../components/core/TextButton';
import { StatusCaption } from '../components/mirror/StatusCaption';
import { UploadSlot } from '../components/overlay/UploadSlot';
import { headAvailable } from '../services/avatar';
import type { FaceAngle, FacePhotos, Photo } from '../types';
import { GuidedBodyCapture } from './GuidedBodyCapture';
import { GuidedFaceCapture } from './GuidedFaceCapture';

// The face slots in the order they are shown on screen. The front photo sits in the middle, between the two sides.
const FACE_SLOTS: { angle: FaceAngle; label: string }[] = [
  { angle: 'left', label: 'Left 3/4' },
  { angle: 'front', label: 'Front' },
  { angle: 'right', label: 'Right 3/4' },
];

// The order in which the webcam takes the photos. It is not the order on screen: the guide starts with the front,
// because the user first has to find the right distance to the camera.
const WEBCAM_ORDER: FaceAngle[] = ['front', 'left', 'right'];

/** The section of the form that the webcam takes photos for. */
type CameraUse = 'face' | 'body';

/** The webcam is off (null), starting, running, or not available. One webcam serves one section at a time. */
type Camera = null | { use: CameraUse; stream: MediaStream | null; error: string | null };

interface AvatarCaptureProps {
  getIdToken?: () => Promise<string>;
  face: FacePhotos;
  setFace: Dispatch<SetStateAction<FacePhotos>>;
  body: Photo | null;
  setBody: Dispatch<SetStateAction<Photo | null>>;
}

/**
 * The photo inputs for an avatar: Face (three angles) and Body (one photo), each by upload or by webcam.
 * Used by the setup wizard and by the Edit avatar sheet. The parent owns the photos.
 *
 * With the webcam, GuidedFaceCapture and GuidedBodyCapture tell the user how to stand and take the photos
 * by themselves. While the webcam is on, the form shows only that guide, so it does not grow tall.
 */
export function AvatarCapture({ face, setFace, body, setBody, getIdToken }: AvatarCaptureProps) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    headAvailable(signal, getIdToken).catch(() => false).then(ready => {
      if (!signal.aborted) setAvailable(ready);
    });
    return () => controller.abort();
  }, [getIdToken, attempt]);

  const [camera, setCamera] = useState<Camera>(null);
  // The camera that is starting or running, or null when the webcam is off. `stream` stays null while the browser
  // is still opening the camera. This is a ref and not state, so that the code below can see at once that the
  // user has stopped the webcam.
  const cameraRun = useRef<{ stream: MediaStream | null } | null>(null);

  const stopCamera = () => {
    cameraRun.current?.stream?.getTracks().forEach(track => track.stop());
    cameraRun.current = null;
  };
  // Turn the camera light off when the sheet or wizard step closes.
  useEffect(() => stopCamera, []);

  const closeCamera = () => {
    stopCamera();
    setCamera(null);
  };

  /** The face photos that the running webcam still has to take, in the order it takes them. */
  const [anglesToTake, setAnglesToTake] = useState<FaceAngle[]>([]);
  const emptyFaceSlots = WEBCAM_ORDER.filter(angle => !face[angle]);

  /** The "Use webcam" button of one section. It turns the webcam on for that section, or off when it was on for it. */
  const toggleCamera = async (use: CameraUse) => {
    const wasOnForThisSection = camera?.use === use;
    // Always turn the webcam off first. This also clears a "No camera found" message of the other section.
    closeCamera();
    if (wasOnForThisSection) return;

    const run: NonNullable<typeof cameraRun.current> = { stream: null };
    cameraRun.current = run;
    setCamera({ use, stream: null, error: null });
    try {
      // Ask for up to 4K so high-res webcams and Continuity Camera capture maximum facial detail.
      // Lower-res cameras automatically provide their highest supported native size.
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 3840 }, height: { ideal: 2160 } },
        audio: false,
      });
      // Opening the camera takes a moment, and longer when the browser asks for permission. If the user pressed
      // "Stop webcam" or closed the form in that time, this run is over: turn the new camera off again.
      if (cameraRun.current !== run) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      run.stream = stream;
      // The webcam fills the empty face slots. When no slot is empty, the user wants new photos: it takes all three
      // again. An old photo stays until its new photo replaces it, so stopping the webcam never loses a photo.
      if (use === 'face') setAnglesToTake(emptyFaceSlots.length > 0 ? emptyFaceSlots : WEBCAM_ORDER);
      setCamera({ use, stream, error: null });
    } catch {
      // No camera, or the user refused permission. Stay quiet if the user has already stopped the webcam.
      if (cameraRun.current === run) setCamera({ use, stream: null, error: 'No camera found' });
    }
  };

  const setFacePhoto = (angle: FaceAngle, photo: Photo | null) => {
    setFace(current => {
      const next = { ...current };
      if (photo) next[angle] = photo;
      else delete next[angle];
      return next;
    });
  };

  /** GuidedFaceCapture calls this for each photo it takes. */
  const addWebcamFacePhoto = (angle: FaceAngle, photo: Photo) => {
    setFacePhoto(angle, photo);
    const anglesLeft = anglesToTake.filter(other => other !== angle);
    setAnglesToTake(anglesLeft);
    // That was the last photo: turn the camera off.
    if (anglesLeft.length === 0) closeCamera();
  };

  /** GuidedBodyCapture calls this for the photo it takes. */
  const addWebcamBodyPhoto = (photo: Photo) => {
    setBody(photo);
    closeCamera();
  };

  // The webcam as each section sees it: null when the webcam is off or busy with the other section.
  const faceCamera = camera?.use === 'face' ? camera : null;
  const bodyCamera = camera?.use === 'body' ? camera : null;

  // While the webcam is starting or running for one section, the form shows only that section's guide: the photo
  // slots and the other section are hidden. So the form does not grow tall. Everything comes back when the
  // webcam stops, and also when it could not start: the user then needs the slots to upload photos.
  const guideFor = camera && !camera.error ? camera.use : null;
  const showSlots = guideFor === null;
  // Keep previously selected photos visible when returning from the backdrop step.
  const showFace = available || emptyFaceSlots.length < FACE_SLOTS.length;

  return (
    <div className="kit-capture-set">
      {guideFor !== 'body' ? (
        <section className="kit-section">
          <div className="kit-section__head">
            <Eyebrow as="h3">Face · FLAME + FLUX</Eyebrow>
            {showFace ? (
              <TextButton tone="quiet" icon="webcam" onClick={() => toggleCamera('face')}>
                {faceCamera ? 'Stop webcam' : emptyFaceSlots.length > 0 ? 'Use webcam' : 'Retake with webcam'}
              </TextButton>
            ) : available === false && (
              <TextButton onClick={() => { setAvailable(null); setAttempt(value => value + 1); }}>Check again</TextButton>
            )}
          </div>
          {showSlots && (showFace ? (
            <p className="fit-guidance">
              Add all three views. Turn 30° each way in even light. Keep your hair, chin and neck in frame.
            </p>
          ) : available === null ? (
            <StatusCaption shimmer>Checking face setup</StatusCaption>
          ) : (
            <p className="fit-guidance" role="status">
              To build a face from photos, <a href="https://github.com/MrLesk/supergeil/blob/main/head_worker/README.md#flame--flux"
                target="_blank" rel="noreferrer">set up FLAME + FLUX</a> on an Apple silicon Mac. You can still update your body.
            </p>
          ))}
          {!faceCamera ? null
            : faceCamera.error ? <StatusCaption>{faceCamera.error}. Upload photos instead.</StatusCaption>
            : !faceCamera.stream ? <StatusCaption shimmer>Starting camera</StatusCaption>
            // anglesToTake is never empty here: the webcam turns off with its last photo.
            : anglesToTake.length > 0 ? <GuidedFaceCapture stream={faceCamera.stream} angle={anglesToTake[0]} onCapture={addWebcamFacePhoto} />
            : null}
          {showSlots && showFace ? (
            <div className="kit-slots">
              {FACE_SLOTS.map(slot => (
                <UploadSlot
                  key={slot.angle} label={slot.label} icon="scan-face"
                  photo={face[slot.angle] ?? null} onChange={photo => setFacePhoto(slot.angle, photo)}
                />
              ))}
            </div>
          ) : null}
          {showSlots && showFace && emptyFaceSlots.length < FACE_SLOTS.length && (
            <p className="fit-guidance" role="status">
              {emptyFaceSlots.length === 0 ? 'Three photos ready. Allow a few minutes to build.'
                : `Add ${emptyFaceSlots.length === 1 ? 'one more photo' : 'two more photos'} or clear the face photos to update only your body.`}
            </p>
          )}
        </section>
      ) : null}
      {guideFor !== 'face' ? (
        <section className="kit-section">
          <div className="kit-section__head">
            <Eyebrow as="h3">Body</Eyebrow>
            <TextButton tone="quiet" icon="webcam" onClick={() => toggleCamera('body')}>
              {bodyCamera ? 'Stop webcam' : body ? 'Retake with webcam' : 'Use webcam'}
            </TextButton>
          </div>
          {showSlots ? <p className="fit-guidance">Wear fitted clothes. This photo stays on your device.</p> : null}
          {!bodyCamera ? null
            : bodyCamera.error ? <StatusCaption>{bodyCamera.error}. Upload a photo instead.</StatusCaption>
            : !bodyCamera.stream ? <StatusCaption shimmer>Starting camera</StatusCaption>
            : <GuidedBodyCapture stream={bodyCamera.stream} onCapture={addWebcamBodyPhoto} />}
          {showSlots ? (
            <UploadSlot label="Full-body photo" hint="Face forward, feet visible, arms slightly out" icon="person-standing" shape="wide" photo={body} onChange={setBody} />
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
