import type { LivePose } from '../types';

interface Frame {
  time: number;
  pose: LivePose;
}

const WINDOW_MS = 3000;
const MIN_CLIP_MS = 500;

/** Only joint directions, angles and expressions stay in memory. Camera pictures never enter this buffer. */
export class PoseHistory {
  private frames: Frame[] = [];

  add(time: number, pose: LivePose | null) {
    while (this.frames.length && this.frames[0].time < time - WINDOW_MS) this.frames.shift();
    if (pose) this.frames.push({ time, pose });
  }

  get ready() {
    return this.frames.length > 1 && this.frames[this.frames.length - 1].time - this.frames[0].time >= MIN_CLIP_MS;
  }

  /** Freeze this loop while new movement continues to arrive. Preserve the timing of slower cameras. */
  snapshot() {
    if (!this.ready) return null;
    const frames = this.frames.slice();
    const start = frames[0].time;
    const span = frames[frames.length - 1].time - start;
    // Hold the final sample for one picture, but don't repeat a long tracking gap at the seam.
    const duration = span + Math.min(100, span / (frames.length - 1));
    let index = 0;
    const poseAt = (elapsed: number) => {
      const time = start + (elapsed % duration);
      if (frames[index].time > time) index = 0;
      while (index + 1 < frames.length && frames[index + 1].time <= time) index++;
      return frames[index].pose;
    };
    return { duration, poseAt };
  }
}
