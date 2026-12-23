import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/core/Button';
import { TextButton } from '../components/core/TextButton';
import { StatusCaption } from '../components/mirror/StatusCaption';
import { Sheet } from '../components/overlay/Sheet';
import { photoFromVideo } from '../photoFromVideo';
import type { Photo } from '../types';

/** Seconds between the press on "Take photo" and the photo. The user needs both hands to hold the garment up. */
const COUNTDOWN_SECONDS = 3;

// The file name of a webcam photo. Without ".jpg" it is the garment's name in the wardrobe, until the server
// has found a better name.
const WEBCAM_PHOTO_NAME = 'Webcam photo.jpg';

/**
 * What the sheet shows:
 * - choice: the two buttons, "Upload photos" and "Take a photo with the webcam".
 * - camera: the camera preview and the "Take photo" button.
 * - review: the photo that was taken, with "Add to wardrobe" and "Retake".
 * - no-camera: there is no camera, or the user refused permission. Only "Upload photos" is left.
 */
type Step = 'choice' | 'camera' | 'review' | 'no-camera';

interface AddClothesSheetProps {
  /** Receives the photos to add to the wardrobe: the chosen files, or the one webcam photo. */
  onAddFiles: (files: File[]) => void;
  onClose: () => void;
}

/**
 * Sheet with the two ways to add clothes on a computer: upload photo files, or take one photo with the webcam.
 * The sheet closes by itself after the photos were handed to `onAddFiles`.
 *
 * Phones and tablets do not open this sheet. Their own file picker already offers the camera (see WardrobeDock.tsx).
 */
export function AddClothesSheet({ onAddFiles, onClose }: AddClothesSheetProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  /** False while the sheet shows the two choices. True from the press on "Take a photo with the webcam". */
  const [webcamOn, setWebcamOn] = useState(false);
  /** The running camera. Null while the webcam is off, while it starts, and when there is no camera. */
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [noCamera, setNoCamera] = useState(false);
  /** Seconds until the photo is taken. Null while no countdown runs. */
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  /** The photo that was taken and waits for "Add to wardrobe" or "Retake". */
  const [photo, setPhoto] = useState<Photo | null>(null);

  const step: Step = !webcamOn ? 'choice' : noCamera ? 'no-camera' : photo ? 'review' : 'camera';

  // --- Upload ---
  const addUploads = (files: File[]) => {
    onAddFiles(files);
    onClose();
  };

  // --- Webcam ---
  // Turns the camera on when the user chooses the webcam. Turns it off when the sheet closes, so the camera
  // light goes out.
  useEffect(() => {
    if (!webcamOn) return;
    // Opening the camera takes a moment, and longer when the browser asks for permission. The sheet can close
    // in that time. `closed` tells the code below that it must turn the new camera off again.
    let closed = false;
    let camera: MediaStream | null = null;
    (async () => {
      try {
        // Ask for up to 4K so high-res webcams capture maximum fabric detail; cameras fall back to their best native size.
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 3840 }, height: { ideal: 2160 } },
          audio: false,
        });
        if (closed) {
          opened.getTracks().forEach(track => track.stop());
          return;
        }
        camera = opened;
        setStream(opened);
      } catch {
        // No camera, or the user refused permission.
        if (!closed) setNoCamera(true);
      }
    })();
    return () => {
      closed = true;
      camera?.getTracks().forEach(track => track.stop());
    };
  }, [webcamOn]);

  // Shows the running camera in the preview.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream) return;
    video.srcObject = stream;
    // play() fails when the browser blocks autoplay. The preview then stays dark.
    video.play().catch(() => {});
    return () => {
      video.srcObject = null;
    };
  }, [stream]);

  // The countdown: one step each second. At zero the photo is taken.
  useEffect(() => {
    if (secondsLeft === null) return;
    if (secondsLeft === 0) {
      const video = videoRef.current;
      if (!video) return;
      // The answer is null when the browser could not make the photo. The sheet then shows the camera again.
      photoFromVideo(video, WEBCAM_PHOTO_NAME).then(newPhoto => {
        setSecondsLeft(null);
        setPhoto(newPhoto);
      });
      return;
    }
    const timer = window.setTimeout(() => setSecondsLeft(secondsLeft - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  // The browser keeps the picture behind a photo's `url` in memory until the URL is given back. This gives it
  // back when the photo goes away: after "Retake", and when the sheet closes.
  useEffect(() => {
    if (!photo) return;
    return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  const addWebcamPhoto = () => {
    if (!photo) return;
    onAddFiles([photo.file]);
    onClose();
  };

  // --- What the sheet shows ---
  const uploadButton = (
    <>
      <Button size="lg" block icon="image-plus" onClick={() => fileInputRef.current?.click()}>Upload photos</Button>
      {/* Resetting the value lets the user pick the same files again. WardrobeDock.tsx has the same input for phones. */}
      <input
        ref={fileInputRef} type="file" accept="image/*" multiple hidden
        onChange={event => { addUploads(Array.from(event.target.files ?? [])); event.target.value = ''; }}
      />
    </>
  );

  const footer = {
    choice: (
      <>
        {uploadButton}
        <Button variant="outline" size="lg" block icon="webcam" onClick={() => setWebcamOn(true)}>Take a photo with the webcam</Button>
      </>
    ),
    camera: (
      // Off while the camera starts, and while the countdown runs.
      <Button size="lg" block icon="camera" disabled={!stream || secondsLeft !== null} onClick={() => setSecondsLeft(COUNTDOWN_SECONDS)}>
        Take photo
      </Button>
    ),
    review: (
      <>
        <Button size="lg" block icon="check" onClick={addWebcamPhoto}>Add to wardrobe</Button>
        <TextButton tone="quiet" onClick={() => setPhoto(null)}>Retake</TextButton>
      </>
    ),
    'no-camera': uploadButton,
  }[step];

  const description = step === 'choice' ? 'Use one piece per photo, front and centre on a plain background. The cut and back are estimated.'
    : `Hold one garment up to the camera. The photo is taken ${COUNTDOWN_SECONDS} seconds after you press the button.`;

  return (
    <Sheet title="Add clothes" description={description} onClose={onClose} footer={footer}>
      {step === 'no-camera' ? <StatusCaption>No camera found. Upload photos instead.</StatusCaption> : null}
      {step === 'camera' || step === 'review' ? (
        <div className="kit-clothescam">
          <div className="kit-clothescam__stage">
            {/* The video stays in the page while the photo is shown over it. So "Retake" shows the camera at once. */}
            <video ref={videoRef} className="kit-clothescam__video" muted playsInline autoPlay />
            {photo ? <img className="kit-clothescam__photo" src={photo.url} alt="The photo you took" /> : null}
            {/* The key starts the pop animation again for every number. The caption below says the same in words. */}
            {secondsLeft ? <span key={secondsLeft} className="kit-clothescam__count" aria-hidden="true">{secondsLeft}</span> : null}
          </div>
          {photo ? <StatusCaption tone="primary">Photo taken</StatusCaption>
            : !stream ? <StatusCaption shimmer>Starting camera</StatusCaption>
            : secondsLeft ? <StatusCaption tone="primary">Hold still. Photo in {secondsLeft}</StatusCaption>
            : <StatusCaption tone="primary">Fill the picture with the garment</StatusCaption>}
        </div>
      ) : null}
    </Sheet>
  );
}
