import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { startBodyTracking, type BodyReading } from '../bodyCapture/bodyTracker';
import { checkBody, FRAME_BOTTOM, FRAME_TOP, HOLD_STILL_MS, isStill, type BodyCheck, type Hint } from '../bodyCapture/captureGuide';
import { Button } from '../components/core/Button';
import { Icon } from '../components/core/Icon';
import { StatusCaption } from '../components/mirror/StatusCaption';
import type { Photo } from '../types';
import { useHoldStillPhoto } from './useHoldStillPhoto';

const HINT_TEXT: Record<Hint, string> = {
  'no-body': 'Step into the picture',
  'move-back': 'Step back until you fit in the frame',
  'move-closer': 'Come closer',
  center: 'Move to the middle',
  'arms-down': 'Let your arms hang down',
  'hold-still': 'Hold still',
};

// The frame is drawn on a grid of 300 x 400, the 3:4 shape of the camera preview. Its top and bottom are the
// same lines that the rules in captureGuide.ts check.
const GRID_WIDTH = 300;
const GRID_HEIGHT = 400;
const FRAME = {
  left: 15,
  right: GRID_WIDTH - 15,
  top: FRAME_TOP * GRID_HEIGHT,
  bottom: FRAME_BOTTOM * GRID_HEIGHT,
};
/** How round the corners of the frame are, and how long the two lines of each corner are. In grid units. */
const CORNER_RADIUS = 14;
const CORNER_LENGTH = 44;

/**
 * The drawing of one corner of the frame: a line along the side, a round bend, and a line along the top or bottom.
 * `x` and `y` are the tip of the corner. `inwardX` and `inwardY` say on which side the inside of the frame is:
 * 1 means to the right (or below), -1 means to the left (or above).
 */
function cornerPath(x: number, y: number, inwardX: 1 | -1, inwardY: 1 | -1): string {
  return [
    'M', x, y + inwardY * CORNER_LENGTH,
    'V', y + inwardY * CORNER_RADIUS,
    'Q', x, y, x + inwardX * CORNER_RADIUS, y,
    'H', x + inwardX * CORNER_LENGTH,
  ].join(' ');
}

interface GuidedBodyCaptureProps {
  /** The running camera, from getUserMedia. This component shows it but does not stop it. */
  stream: MediaStream;
  /** Receives the photo shortly after it was taken. The parent then turns the camera off. */
  onCapture: (photo: Photo) => void;
}

/**
 * Upright camera preview that guides the user to one full-body photo and takes it by itself. The user stands
 * two or three metres from the camera and cannot press a button. From there the words are hard to read,
 * so the frame speaks with colour: the top corners turn green when the head is inside the frame, and the
 * bottom corners when the feet are. A green line then closes around the frame, and the photo is taken.
 *
 * The button below the preview is for taking the photo by hand, for example when a second person stands at
 * the computer. It takes the photo at once and checks nothing.
 *
 * The rules (frame, distances, timing) are in bodyCapture/captureGuide.ts. This file only shows them.
 * useHoldStillPhoto.ts has the waiting before the photo, the photo and the check mark after it. The face guide
 * uses it too.
 */
export function GuidedBodyCapture({ stream, onCapture }: GuidedBodyCaptureProps) {
  const guideRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  /** The guide's answer for the newest camera picture. Null until the body tracking has looked at its first one. */
  const [check, setCheck] = useState<BodyCheck | null>(null);
  const [failed, setFailed] = useState(false);
  const hold = useHoldStillPhoto(HOLD_STILL_MS, isStill);

  /** Takes the photo. The guide calls it, and so does the button below the preview. */
  const takePhoto = () => hold.takePhoto(videoRef.current, 'body.jpg', onCapture);

  // Runs for every camera picture. useEffectEvent makes sure that it always works with the newest `onCapture`,
  // although the body tracking below is only started once.
  const onBody = useEffectEvent((body: BodyReading | null) => {
    if (hold.isPaused()) return;

    const newCheck = checkBody(body);
    setCheck(newCheck);
    const bodyInRightPose = newCheck.hint === 'hold-still' ? body : null;
    if (hold.hasHeldStill(bodyInRightPose)) takePhoto();
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    // play() fails when the browser blocks autoplay. The tracking then gets no pictures and the guide waits.
    video.play().catch(() => {});
    const stopTracking = startBodyTracking(video, body => onBody(body), () => setFailed(true));
    return () => {
      stopTracking();
      video.srcObject = null;
    };
  }, [stream]);

  // The preview is tall. In a low window a part of it can be below the visible area of the form.
  // The user is about to walk away from the screen: bring the whole preview into view now.
  useEffect(() => {
    guideRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);

  const frameIsDone = hold.holding || hold.photoTaken;
  const topCornerClass = cornerClass(frameIsDone || Boolean(check?.headInFrame));
  const bottomCornerClass = cornerClass(frameIsDone || Boolean(check?.feetInFrame));

  return (
    <div className="kit-guide" ref={guideRef}>
      <div className="kit-bodyguide__stage">
        <video ref={videoRef} className="kit-bodyguide__video" muted playsInline autoPlay />
        <svg className="kit-bodyguide__frame" viewBox={'0 0 ' + GRID_WIDTH + ' ' + GRID_HEIGHT} aria-hidden>
          <path className={topCornerClass} d={cornerPath(FRAME.left, FRAME.top, 1, 1)} />
          <path className={topCornerClass} d={cornerPath(FRAME.right, FRAME.top, -1, 1)} />
          <path className={bottomCornerClass} d={cornerPath(FRAME.left, FRAME.bottom, 1, -1)} />
          <path className={bottomCornerClass} d={cornerPath(FRAME.right, FRAME.bottom, -1, -1)} />
          {/* The hold line: it closes around the frame while the user holds still. The photo is taken when it is closed. */}
          {hold.holding && !hold.photoTaken ? (
            <rect
              key={hold.holdCount} className="kit-guide__hold" pathLength="1" rx={CORNER_RADIUS}
              x={FRAME.left} y={FRAME.top} width={FRAME.right - FRAME.left} height={FRAME.bottom - FRAME.top}
              style={{ animationDuration: HOLD_STILL_MS + 'ms' }}
            />
          ) : null}
        </svg>
        {hold.photoTaken ? (
          <>
            <span className="kit-bodyguide__flash" />
            <span className="kit-guide__check"><Icon name="check" size={26} strokeWidth={2.5} /></span>
          </>
        ) : null}
      </div>
      {hold.photoTaken ? <StatusCaption tone="primary">Got it</StatusCaption>
        : failed ? <StatusCaption>The guide failed. Take the photo yourself.</StatusCaption>
        // While the user holds still, a short slip out of the right pose is forgiven and shows no other hint.
        : hold.holding ? <StatusCaption tone="primary">{HINT_TEXT['hold-still']}</StatusCaption>
        : check ? <StatusCaption tone="primary">{HINT_TEXT[check.hint]}</StatusCaption>
        : <StatusCaption shimmer>Getting ready</StatusCaption>}
      <Button variant="outline" size="sm" icon="camera" disabled={hold.photoTaken} onClick={takePhoto}>
        Take the photo now
      </Button>
    </div>
  );
}

function cornerClass(lit: boolean): string {
  return 'kit-bodyguide__corner' + (lit ? ' kit-bodyguide__corner--lit' : '');
}
