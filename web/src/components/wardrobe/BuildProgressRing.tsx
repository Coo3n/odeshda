import { useEffect, useState } from 'react';
import type { GarmentBuild } from '../../types';

/**
 * The stage of a build in one or two words. The wardrobe shows it under the garment's tile while the garment is
 * built (studio/WardrobeDock.tsx), and a screen reader reads it as the name of the ring.
 */
export const BUILD_STAGE_LABELS: Record<GarmentBuild['stage'], string> = {
  waiting: 'Waiting…',
  normalizing: 'Normalizing…',
  shaping: 'Building 3D…',
};

// The ring has two halves, one for each stage of the work:
// - First half: the photo is normalized.
// - Second half: the 3D garment is built. For a signed-in user the garment is named at the same time.
//
// The server says when a stage starts, so the jump to the half mark is real. It does not say how far a stage is.
// Inside a stage the ring shows an estimate, made from the time the stage has run: the stage's half is half full
// after the seconds below, and then it fills slower and slower. It never gets full by itself. The next stage, or
// the end of the build, moves the ring on.
//
const HALF_FULL_SECONDS = { normalizing: 0.6, shaping: 0.5 };

/** How much of the ring is filled, from 0 to 1, at the time `now` (a Date.now() value). */
function ringFill(build: GarmentBuild, now: number): number {
  if (build.stage === 'waiting') return 0;
  // Right after a stage has started, `now` can be a moment before stageStartedAt. The stage has run 0 seconds then.
  const secondsInStage = Math.max(0, now - build.stageStartedAt) / 1000;
  const stageDone = secondsInStage / (secondsInStage + HALF_FULL_SECONDS[build.stage]);
  return build.stage === 'normalizing' ? stageDone / 2 : 0.5 + stageDone / 2;
}

interface BuildProgressRingProps {
  /** How far the build is (Garment.build). */
  build: GarmentBuild;
}

/**
 * The ring in the middle of a garment tile while the garment is built. It is empty while the garment waits behind
 * other builds. Its first half fills while the photo is normalized, its second half while the 3D garment is built.
 * How far the ring is inside a half is an estimate: see the comment above HALF_FULL_SECONDS.
 */
export function BuildProgressRing({ build }: BuildProgressRingProps) {
  const waiting = build.stage === 'waiting';
  // The current time. It moves on and only while a stage of the build runs.
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (waiting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 125);
    return () => window.clearInterval(timer);
  }, [waiting]);

  const fill = ringFill(build, now);
  return (
    <svg
      className="kit-build-ring" viewBox="0 0 32 32" role="progressbar" aria-label={BUILD_STAGE_LABELS[build.stage]}
      // Without aria-valuenow a screen reader says that the progress is not known. That is right while the garment waits.
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={waiting ? undefined : Math.round(fill * 100)}
    >
      <circle className="kit-build-ring__track" cx="16" cy="16" r="13" />
      {/* pathLength="1" says that the line of the circle is 1 long. So an offset of "1 - fill" hides the part that is not done yet. */}
      <circle className="kit-build-ring__fill" cx="16" cy="16" r="13" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - fill} />
    </svg>
  );
}
