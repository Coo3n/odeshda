import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { AvatarRenderContext } from '../components/mirror/MirrorViewport';
import type { LoadedAvatarHead } from '../services/avatar';
import type { BodyProfile } from '../services/bodyProfile';
import { createMannequinRig, type MannequinRig } from './mannequinRig';

interface MannequinAvatarProps extends AvatarRenderContext {
  ref?: Ref<AvatarCaptureHandle>;
  /** Reports whether the mirror can render an avatar. */
  onReadyChange: (ready: boolean) => void;
  /** Space in px that the top bar covers. */
  insetTop: number;
  detail: boolean;
  /** Space in px that the dock covers at the bottom. */
  insetBottom: number;
  /** Space in px that the dock covers on the right (side layout). */
  insetRight: number;
  /** Textured head (.glb) and sampled neck skin tone, or null while using the clay placeholder. */
  avatarHead: LoadedAvatarHead | null;
  /** Gender, height and weight used to proportion the mannequin. */
  bodyProfile: BodyProfile | null;
}

export type AvatarCaptureHandle = Pick<MannequinRig, 'captureOutfit'>;

/**
 * Full-body 3D mirror viewer: mounts the user's textured head onto the skin-matched mannequin
 * and drives rotation, zoom, wardrobe garments, and live webcam pose tracking.
 */
export function MannequinAvatar({
  ref,
  onReadyChange,
  mood,
  rotation,
  zoom,
  equippedGarments,
  livePose,
  insetTop,
  detail,
  insetBottom,
  insetRight,
  avatarHead,
  bodyProfile,
}: MannequinAvatarProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [rig, setRig] = useState<MannequinRig | null>(null);
  // The garment fit is checked with WebGL, so the mirror always uses it. One retry covers a lost graphics context.
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useImperativeHandle(ref, () => ({
    captureOutfit: signal => rig?.captureOutfit(signal) ?? Promise.resolve(null),
  }), [rig]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let active: MannequinRig | undefined;
    const retry = () => {
      if (signal.aborted) return;
      setRig(null);
      if (attempt === 0) setAttempt(1);
      else setFailed(true);
    };
    createMannequinRig(hostRef.current!, { signal, forceWebGL: true, onDeviceLost: retry }).then(next => {
      if (signal.aborted) {
        next.dispose();
        return;
      }
      active = next;
      setRig(next);
      onReadyChange(true);
    }).catch(error => {
      if (signal.aborted) return;
      console.warn('Could not start the 3D mirror', error);
      retry();
    });
    return () => {
      controller.abort();
      active?.dispose();
      onReadyChange(false);
    };
  }, [onReadyChange, attempt]);

  useEffect(() => rig?.setDetail(detail), [rig, detail]);
  useEffect(() => rig?.setMood(mood), [rig, mood]);
  useEffect(() => rig?.setInsets(insetTop, insetBottom), [rig, insetTop, insetBottom]);
  useEffect(() => rig?.setRotation(rotation), [rig, rotation]);
  useEffect(() => rig?.setZoom(zoom), [rig, zoom]);
  useEffect(() => rig?.setBodyProfile(bodyProfile), [rig, bodyProfile]);
  useEffect(() => rig?.setGarments(equippedGarments), [rig, equippedGarments]);
  useEffect(() => rig?.setPose(livePose), [rig, livePose]);
  useEffect(() => rig?.setHead(avatarHead), [rig, avatarHead]);

  return (
    <div ref={hostRef} style={{ position: 'absolute', top: 0, left: 0, bottom: 0, right: insetRight }}>
      {failed ? <div className="kit-avatar-fallback">Этот браузер не показывает 3D</div> : null}
    </div>
  );
}
