import { useCallback, useEffect, useRef, useState } from 'react';
import type { LivePose } from '../types';
import { PoseHistory } from './poseReplay';

/** Loop the latest movement across outfit changes, then return to the user's current pose. */
export function usePoseReplay() {
  const history = useRef(new PoseHistory());
  const current = useRef<LivePose | null>(null);
  const request = useRef<number | null>(null);
  const [livePose, showPose] = useState<LivePose | null>(null);
  const [canReplay, setCanReplay] = useState(false);
  const [replayDuration, setDuration] = useState(0);
  const [replayCycle, setCycle] = useState(0);

  const setLivePose = useCallback((pose: LivePose | null) => {
    current.current = pose;
    history.current.add(performance.now(), pose);
    if (request.current === null) {
      setCanReplay(history.current.ready);
      showPose(pose);
    }
  }, []);

  const cancel = useCallback(() => {
    if (request.current !== null) cancelAnimationFrame(request.current);
    request.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);

  const toggleReplay = useCallback(() => {
    if (request.current !== null) {
      cancel();
      setDuration(0);
      setCycle(0);
      setCanReplay(history.current.ready);
      showPose(current.current);
      return;
    }
    const clip = history.current.snapshot();
    if (!clip) return;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = Math.max(0, now - start);
      setCycle(Math.floor(elapsed / clip.duration));
      showPose(clip.poseAt(elapsed));
      request.current = requestAnimationFrame(tick);
    };
    setDuration(clip.duration);
    tick(start);
  }, [cancel]);

  const clearReplay = useCallback(() => {
    cancel();
    history.current = new PoseHistory();
    current.current = null;
    setDuration(0);
    setCycle(0);
    setCanReplay(false);
    showPose(null);
  }, [cancel]);

  return { livePose, setLivePose, canReplay, replaying: replayDuration > 0, replayDuration, replayCycle, toggleReplay, clearReplay };
}
