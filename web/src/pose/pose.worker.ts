import { createPoseDetector } from './detectPose';
import type { LivePose } from '../types';

export type PoseMessage = { type: 'ready' } | { type: 'pose'; pose: LivePose | null } | { type: 'error' };
export interface Picture {
  bitmap: ImageBitmap;
  timestamp: number;
}

const send = (message: PoseMessage) => self.postMessage(message);

createPoseDetector().then(detect => {
  self.onmessage = ({ data }: MessageEvent<Picture>) => {
    try {
      send({ type: 'pose', pose: detect(data.bitmap, data.timestamp) });
    } catch {
      send({ type: 'error' });
    } finally {
      data.bitmap.close();
    }
  };
  send({ type: 'ready' });
}).catch(() => send({ type: 'error' }));
