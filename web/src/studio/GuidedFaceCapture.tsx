import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '../components/core/Button';
import { Icon } from '../components/core/Icon';
import { StatusCaption } from '../components/mirror/StatusCaption';
import { checkFace, HOLD_STILL_MS, isStill, type FaceCheck, type Hint } from '../faceCapture/captureGuide';
import { startFaceTracking, type FaceReading } from '../faceCapture/faceTracker';
import type { FaceAngle, Photo } from '../types';
import { useHoldStillPhoto } from './useHoldStillPhoto';

const HINT_TEXT: Record<Hint, string> = {
  'no-face': 'Put your face in the circle',
  'move-closer': 'Move closer',
  'move-back': 'Move back',
  center: 'Keep your face in the middle',
  'look-straight': 'Look straight at the camera',
  'turn-left': 'Turn your head to the left',
  'turn-right': 'Turn your head to the right',
  'turn-less': 'Turn back a little',
  level: 'Hold your head level',
  'hold-still': 'Hold still',
};

/** The label of the button that takes the photo by hand. It names the photo, because the slots are hidden meanwhile. */
const TAKE_PHOTO_TEXT: Record<FaceAngle, string> = {
  front: 'Take the front photo now',
  left: 'Take the left photo now',
  right: 'Take the right photo now',
};

// The ring around the camera picture is made of short marks. Each number is the place of one mark,
// in degrees clockwise from the top of the ring.
const MARK_COUNT = 60;
const MARKS = Array.from({ length: MARK_COUNT }, (_, index) => index * 360 / MARK_COUNT);

/** The shortest way around the ring between two places, in degrees: from 0 (same place) to 180 (opposite side). */
function ringDistance(degreesA: number, degreesB: number): number {
  const difference = Math.abs(degreesA - degreesB) % 360;
  return Math.min(difference, 360 - difference);
}

interface GuidedFaceCaptureProps {
  /** The running camera, from getUserMedia. This component shows it but does not stop it. */
  stream: MediaStream;
  /** The photo to take now. */
  angle: FaceAngle;
  /** Receives each photo shortly after it was taken. The parent then passes the next `angle`, or turns the camera off. */
  onCapture: (angle: FaceAngle, photo: Photo) => void;
}

/**
 * Round camera preview that guides the user to one face photo and takes it by itself. The ring of marks turns
 * green as the head gets into place. The user does not have to press a button. The button below the preview
 * is for users who want to take the photo by hand: it takes the photo at once and checks nothing.
 *
 * The rules (distances, angles, timing) are in faceCapture/captureGuide.ts. This file only shows them.
 * useHoldStillPhoto.ts has the waiting before a photo, the photo and the check mark after it. The body guide
 * uses it too.
 */
export function GuidedFaceCapture({ stream, angle, onCapture }: GuidedFaceCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  /**
   * The guide's answer for the newest camera picture, and the angle that the answer is for.
   * Null until the face tracking has looked at its first camera picture.
   */
  const [lastCheck, setLastCheck] = useState<(FaceCheck & { angle: FaceAngle }) | null>(null);
  const [failed, setFailed] = useState(false);
  const hold = useHoldStillPhoto(HOLD_STILL_MS, isStill);

  /** Takes a lossless PNG photo for the current angle. The guide calls it, and so does the button below the preview. */
  const takePhoto = () => hold.takePhoto(videoRef.current, angle + '.png', photo => onCapture(angle, photo));

  // Runs for every camera picture. useEffectEvent makes sure that it always works with the newest `angle`
  // and `onCapture`, although the face tracking below is only started once.
  const onFace = useEffectEvent((face: FaceReading | null) => {
    if (hold.isPaused()) return;

    const check = checkFace(angle, face);
    setLastCheck({ ...check, angle });
    const faceInRightPose = check.hint === 'hold-still' ? face : null;
    if (hold.hasHeldStill(faceInRightPose)) takePhoto();
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    // play() fails when the browser blocks autoplay. The tracking then gets no pictures and the guide waits.
    video.play().catch(() => {});
    const stopTracking = startFaceTracking(video, face => onFace(face), () => setFailed(true));
    return () => {
      stopTracking();
      video.srcObject = null;
    };
  }, [stream]);

  // Right after a photo, the parent passes the next angle. For a moment the answer on hand is still the one for
  // the old angle. It must not be shown: it would say "Hold still" for a pose that the user has not taken yet.
  const check = lastCheck?.angle === angle ? lastCheck : null;

  /** Decides if one mark of the ring is green. `markDegrees` is its place, clockwise from the top. */
  const isMarkLit = (markDegrees: number): boolean => {
    if (hold.photoTaken || hold.holding) return true;
    if (!check || angle === 'front') return false;
    // The preview is a mirror: when the user turns to their left, the face on screen turns to the left edge.
    // So the marks on that side light up. The mark in the middle of the side (9 o'clock for left, 3 o'clock
    // for right) is always lit and shows where to turn. From there the green spreads over half of the ring
    // as the head turns.
    const sideDegrees = angle === 'left' ? 270 : 90;
    return ringDistance(markDegrees, sideDegrees) <= check.turnProgress * 90;
  };

  return (
    <div className="kit-guide">
      <div className="kit-faceguide__stage">
        <video ref={videoRef} className="kit-faceguide__video" muted playsInline autoPlay />
        {/* The numbers in this drawing are on a 200 x 200 grid. The camera circle has a radius of 76 (see the CSS). */}
        <svg className="kit-faceguide__ring" viewBox="0 0 200 200" aria-hidden>
          {MARKS.map(degrees => (
            <line
              key={degrees} x1="100" y1="5" x2="100" y2="15" transform={'rotate(' + degrees + ' 100 100)'}
              className={'kit-faceguide__mark' + (isMarkLit(degrees) ? ' kit-faceguide__mark--lit' : '')}
            />
          ))}
          {/* The hold ring: a thin circle that closes while the user holds still. The photo is taken when it is closed. */}
          {hold.holding && !hold.photoTaken ? (
            <circle
              key={hold.holdCount} className="kit-guide__hold" cx="100" cy="100" r="80.5" pathLength="1"
              transform="rotate(-90 100 100)" style={{ animationDuration: HOLD_STILL_MS + 'ms' }}
            />
          ) : null}
        </svg>
        {hold.photoTaken ? (
          <>
            <span className="kit-faceguide__flash" />
            <span className="kit-guide__check"><Icon name="check" size={26} strokeWidth={2.5} /></span>
          </>
        ) : null}
      </div>
      {hold.photoTaken ? <StatusCaption tone="primary">Got it</StatusCaption>
        : failed ? <StatusCaption>The guide failed. Take the photos yourself.</StatusCaption>
        // While the user holds still, a short slip out of the right pose is forgiven and shows no other hint.
        : hold.holding ? <StatusCaption tone="primary">{HINT_TEXT['hold-still']}</StatusCaption>
        : check ? <StatusCaption tone="primary">{HINT_TEXT[check.hint]}</StatusCaption>
        : !lastCheck ? <StatusCaption shimmer>Getting ready</StatusCaption>
        // Waiting for the first answer for a new angle. The empty line keeps the height, so nothing below jumps.
        : <StatusCaption>&nbsp;</StatusCaption>}
      <Button variant="outline" size="sm" icon="camera" disabled={hold.photoTaken} onClick={takePhoto}>
        {TAKE_PHOTO_TEXT[angle]}
      </Button>
    </div>
  );
}
