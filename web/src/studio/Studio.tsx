import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Session } from '../auth/useSession';
import { MannequinAvatar, type AvatarCaptureHandle } from '../avatar/MannequinAvatar';
import portraits from '../assets/critics/portraits.webp';
import { Icon } from '../components/core/Icon';
import { Button } from '../components/core/Button';
import { IconButton } from '../components/core/IconButton';
import { MirrorViewport } from '../components/mirror/MirrorViewport';
import { PipPreview } from '../components/mirror/PipPreview';
import { StatusCaption } from '../components/mirror/StatusCaption';
import { BackdropPicker } from '../components/overlay/BackdropPicker';
import { MOODS } from '../../../shared/moods';
import type { CriticSuggestions, CriticId } from '../critics/critics';
import { useMirrorFocus } from './useMirrorFocus';
import { useLooks } from './useLooks';
import { CriticsSheet } from '../critics/CriticsSheet';
import { DEMO_WARDROBE } from '../data/demoWardrobe';
import { ExplainerBubble } from '../explainer/ExplainerBubble';
import { bubbleForHeadBuildStep } from '../explainer/explainerBubbles';
import { useExplainer } from '../explainer/useExplainer';
import { startPoseTracking } from '../pose/webcamPoseTracker';
import * as api from '../services/api';
import { buildAvatarHead, loadSavedAvatarHead, type HeadBuildProgress, type LoadedAvatarHead } from '../services/avatar';
import { saveBodyProfile, type BodyProfile } from '../services/bodyProfile';
import { requestGarmentLabels, type GarmentLabels } from '../services/garmentLabels';
import { loadPreferences, saveAccountMood, savePreferences } from '../services/preferences';
import type { AvatarFiles, Category, Filter, Garment, GarmentTag, Mood, Outfit } from '../types';
import { useVoiceControl, type StudioAction } from '../voice/useVoiceControl';
import { AccountSheet } from './AccountSheet';
import { AddClothesSheet } from './AddClothesSheet';
import { EditAvatarSheet } from './EditAvatarSheet';
import { useDockInset, useStageLayout } from './layout';
import { Onboarding, type SetupResult } from './Onboarding';
import { QrCodeSheet } from './QrCodeSheet';
import { RemoveGarmentSheet } from './RemoveGarmentSheet';
import { TagFilterSheet } from './TagFilterSheet';
import { TopBar } from './TopBar';
import { useAccountWardrobe } from './useAccountWardrobe';
import { useAvatarReadySound } from './useAvatarReadySound';
import { useBackdropMusic } from './useBackdropMusic';
import { WardrobeDock } from './WardrobeDock';

const DEMO_PROFILE: BodyProfile = { gender: 'male', heightCm: 180, weightKg: 71 };
const STUDIO_MODEL: LoadedAvatarHead = { blobUrl: '/mannequins/demo-portrait.glb?v=2', neckSkinHex: '#b7744e' };
const EMPTY_OUTFIT: Outfit = { tops: null, outerwear: null, bottoms: null };
// The order in which garments are layered on the avatar, bottom layer first.
const LAYER_ORDER: Category[] = ['bottoms', 'tops', 'outerwear'];
const MAX_FILES_PER_UPLOAD = 20;

/** Live movement: the webcam is off (null), starting, running, or not available. */
type LiveCamera = null | { stream: MediaStream | null; error: string | null };

export interface StudioProps {
  session: Session;
  /** Why the last sign-in failed, or null. */
  signInError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => void;
  /** The body details the server has for the signed-in user. Null when none are saved yet, and always null in the demo studio. */
  savedBodyProfile: BodyProfile | null;
  /** The backdrop the server has for the signed-in user. Null when none is saved yet, and always null in the demo studio. */
  savedMood: Mood | null;
  /** The Auth0 ID token for calls to our server. Fails in the demo studio. */
  getIdToken: () => Promise<string>;
}

/**
 * The whole product is this one screen: the mirror with the avatar, the wardrobe dock and two small sheets.
 * The setup wizard covers it on first use. This component owns the state; the pieces it renders only display it.
 */
export function Studio({ session, signInError, onSignIn, onSignOut, savedBodyProfile, savedMood, getIdToken }: StudioProps) {
  const signedIn = session.kind === 'user';
  // Preferences are stored per user. The demo studio has its own entry.
  const userKey = signedIn ? session.userId : 'demo';

  const stageRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<AvatarCaptureHandle>(null);
  const layout = useStageLayout(stageRef);
  const side = layout === 'side';
  const studio = layout === 'studio';
  const [detail, setDetail] = useState(false);
  const dockInset = useDockInset(dockRef, layout);
  const [cameraMove, moveCamera] = useState<{ angle?: 0 | 180 } | null>(null);
  const frameLook = (close: boolean) => {
    setDetail(close);
    moveCamera({});
  };
  const [notice, setNotice] = useState<string | null>(null);
  const sessionExpired = session.kind === 'demo' && session.expired;
  useEffect(() => {
    if (sessionExpired) setNotice('Sign in again to open your saved wardrobe. You can still use the demo.');
  }, [sessionExpired]);
  const advice = useRef<{ suggestions: CriticSuggestions; focused: CriticId } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6500);
    return () => clearTimeout(timer);
  }, [notice]);

  // The browser remembers the preferences per user. For a signed-in user, the backdrop that the server has wins
  // (App.tsx loads it before the studio opens), so the backdrop is the same on every device.
  const [preferences, setPreferences] = useState(() => {
    const remembered = loadPreferences(userKey);
    return savedMood ? { ...remembered, mood: savedMood } : remembered;
  });
  // The wizard opens by itself for a signed-in user who has no saved body details yet, and to show a failed sign-in.
  // Its last step saves the body details, so it opens only until the user has finished it once.
  const [wizardOpen, setWizardOpen] = useState(() => (signedIn && savedBodyProfile === null) || signInError !== null);
  const [sheet, setSheet] = useState<null | 'avatar' | 'account' | 'filter' | 'clothes' | 'critics' | 'qr'>(null);
  // Sign-in can also start in the stylists sheet. Show any failure in the same place.
  useEffect(() => {
    if (!signedIn && signInError) {
      setSheet(null);
      setWizardOpen(true);
    }
  }, [signedIn, signInError]);
  // The garment whose × the user pressed, while the popup asks whether to remove it. Null when that popup is closed.
  const [garmentToRemove, setGarmentToRemove] = useState<Garment | null>(null);
  const [reviewedOutfit, setReviewedOutfit] = useState<Garment[]>([]);
  const prepareAvatarReadySound = useAvatarReadySound();
  // Explainer bubbles tell the audience of the demo what the app is doing. Their texts are in explainer/explainerBubbles.ts.
  const explainer = useExplainer();

  // The wardrobe starts as the demo wardrobe. For a signed-in user, useAccountWardrobe adds the clothes from earlier
  // visits and keeps new uploads in the account. In the demo studio, uploads are gone after a page reload.
  const [garments, setGarments] = useState<Garment[]>(DEMO_WARDROBE);
  const accountWardrobe = useAccountWardrobe({ signedIn, getIdToken, garments, setGarments });
  const looks = useLooks();
  const { outfit, livePose, setLivePose, clearReplay, comparison } = looks;
  // The wardrobe filter has two parts: the category tab above the rail, and the tags chosen in the filter sheet.
  const [filter, setFilter] = useState<Filter>('all');
  const [tagFilter, setTagFilter] = useState<GarmentTag[]>([]);
  // Index of the avatar build step in progress, or null when no avatar is being built.
  const [buildStep, setBuildStep] = useState<number | null>(null);
  const [avatarReady, setAvatarReady] = useState(false);
  const reviewUnavailable = wizardOpen ? 'Finish setup and open the mirror to review your outfit.'
    : buildStep !== null ? 'Your avatar is still building. The review starts when it is visible.'
    : !avatarReady ? 'The critics need a visible avatar to review your outfit.'
    : null;
  const showMirrorFeedback = !wizardOpen && (signedIn || reviewUnavailable === null);
  const [baseHead, setBaseHead] = useState<LoadedAvatarHead | null>(signedIn ? null : STUDIO_MODEL);
  const [previewHead, setPreviewHead] = useState<LoadedAvatarHead | null>(null);
  // Keep the worker's temporary preview separate from a locally opened
  // file and the last saved head. Both survive a failed refinement.
  const [interimHead, setInterimHead] = useState<LoadedAvatarHead | null>(null);
  const avatarHead = interimHead ?? previewHead ?? baseHead;
  useEffect(() => {
    if (interimHead) return () => URL.revokeObjectURL(interimHead.blobUrl);
  }, [interimHead]);
  useEffect(() => {
    const url = baseHead?.blobUrl;
    if (url?.startsWith('blob:')) return () => URL.revokeObjectURL(url);
  }, [baseHead]);
  useEffect(() => {
    if (previewHead) return () => URL.revokeObjectURL(previewHead.blobUrl);
  }, [previewHead]);

  const [bodyProfile, setBodyProfile] = useState<BodyProfile | null>(savedBodyProfile);

  useEffect(() => {
    setBodyProfile(savedBodyProfile);
  }, [savedBodyProfile]);

  // A saved 3D head belongs to an account. The demo uses a synthetic portrait.
  const headRequest = useRef(0);
  useEffect(() => {
    if (!signedIn) return;
    const request = ++headRequest.current;
    const stopped = () => headRequest.current !== request;
    let resumed = false;
    (async () => {
      try {
        const saved = await loadSavedAvatarHead(await getIdToken(), step => {
          resumed = true;
          setBuildStep(step);
        }, stopped, setInterimHead);
        if (stopped()) {
          if (saved) URL.revokeObjectURL(saved.blobUrl);
          return;
        }
        setBaseHead(saved);
      } catch (error) {
        console.warn('Could not load saved 3D head', error);
      } finally {
        if (resumed && !stopped()) {
          setInterimHead(null);
          setBuildStep(null);
        }
      }
    })();
    return () => {
      headRequest.current++;
    };
  }, [signedIn, userKey, getIdToken]);

  const [liveCamera, setLiveCamera] = useState<LiveCamera>(null);
  const { focus, setFocus } = useMirrorFocus(
    !!liveCamera?.stream && !!livePose && !sheet && !wizardOpen && !garmentToRemove &&
    !notice && buildStep === null && !comparison && !garments.some(g => g.status === 'processing'),
  );
  const inset = focus ? { bottom: 24, right: 0 } : dockInset;
  // The running Live movement session. A ref, because stopping it must reach the newest one, not the one from an old render.
  // `stream` and `stopTracking` are null until the browser has given us the camera.
  const liveRun = useRef<{ stream: MediaStream | null; stopTracking: (() => void) | null } | null>(null);
  // Functions that stop listening for uploads that are still in the queue.
  const uploadStoppers = useRef<Array<() => void>>([]);

  useEffect(() => savePreferences(userKey, preferences), [userKey, preferences]);

  /** The user chose a backdrop. For a signed-in user it is also saved in the account, so other devices get it. */
  const chooseMood = (mood: Mood) => {
    setPreferences({ mood });
    if (!signedIn) return;
    // The mirror shows the choice at once and does not wait for the server.
    // When the save fails, this browser still remembers the choice, but other devices do not get it.
    getIdToken()
      .then(idToken => saveAccountMood(idToken, mood))
      .catch(error => console.warn('Could not save the backdrop choice in the account', error));
  };

  const wornGarments = useMemo(
    () => LAYER_ORDER.map(category => garments.find(garment => garment.id === outfit[category])).filter(garment => garment !== undefined),
    [garments, outfit],
  );

  const captureOutfit = useCallback((signal: AbortSignal) => (
    avatarRef.current?.captureOutfit(signal) ?? Promise.resolve(null)
  ), []);

  const openCritics = () => {
    if (comparison) looks.show(looks.showingPrevious ? 'previous' : 'current');
    advice.current = null;
    setReviewedOutfit(wornGarments);
    setSheet('critics');
  };

  // Voice, the wardrobe and the stylists all apply the same reversible edit.
  const changeOutfit = (changes: Partial<Outfit>) => {
    if (sheet === 'critics') setSheet(null);
    if (explainer.shown?.id === 'clothesReady') explainer.clear();
    looks.change(changes);
  };

  const toggleGarment = (garment: Garment) => {
    const isOn = outfit[garment.category] === garment.id;
    changeOutfit({ [garment.category]: isOn ? null : garment.id });
  };

  const removeGarment = (garment: Garment) => {
    setGarments(list => list.filter(item => item.id !== garment.id));
    advice.current = null;
    looks.forget(garment.id);
    accountWardrobe.removeFromAccount(garment);
  };

  const studioAction = (action: StudioAction) => {
    if (wizardOpen) return 'Finish setup first.';
    if (sheet && sheet !== 'critics') return 'Close the open panel first.';
    if (sheet === 'critics' && action.type !== 'feedback') setSheet(null);
    switch (action.type) {
      case 'feedback':
        openCritics();
        return 'Here are the stylists.';
      case 'suggestion': {
        const review = advice.current;
        const changes = review?.suggestions[action.critic ?? review.focused];
        if (!changes) return 'Ask the stylists for a suggestion first.';
        changeOutfit(changes);
        return 'Trying that suggestion.';
      }
      case 'undo':
        if (!looks.canUndo) return 'No previous look yet.';
        looks.undo();
        return 'Back to your previous outfit.';
      case 'compare':
        if (!looks.canUndo) return 'Try another garment first.';
        looks.show(comparison ? null : 'auto');
        return comparison ? 'Back to the current look.' : 'Showing both looks in turn.';
      case 'turn':
        moveCamera({ angle: 180 });
        return 'Showing the back.';
      case 'front':
        moveCamera({ angle: 0 });
        return 'Facing front.';
      case 'showWardrobe':
      case 'hideWardrobe':
        setFocus(action.type === 'hideWardrobe');
        return action.type === 'hideWardrobe' ? 'Wardrobe hidden.' : 'Wardrobe open.';
      case 'backdrop': {
        const mood = action.mood ?? MOODS[(MOODS.indexOf(preferences.mood) + 1) % MOODS.length];
        chooseMood(mood);
        return 'Switched to ' + mood + '.';
      }
    }
  };

  const { voiceState, voiceCaption, toggleVoice } = useVoiceControl({
    garments, getIdToken, onOutfitChange: changeOutfit, onStudioAction: studioAction,
  });

  const { musicOn, toggleMusic, playSignature } = useBackdropMusic(preferences.mood, sheet === 'critics' || voiceState !== 'off');

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (sheet || wizardOpen || garmentToRemove) return;
    if (event.key === 'Escape') {
      if (comparison) looks.show(null);
      else setFocus(false);
    } else if (event.key.toLowerCase() === 'z' && (event.metaKey || event.ctrlKey) && looks.canUndo) {
      event.preventDefault();
      looks.undo();
    }
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // --- Clothes upload ---
  /**
   * Asks the server for the name, description, category and tags of one new garment, made from its picture.
   * This never throws. It returns null when the naming fails: the garment then keeps its file name and can still be worn.
   */
  const labelsOrNull = async (pictureUrl: string): Promise<GarmentLabels | null> => {
    try {
      return await requestGarmentLabels(await getIdToken(), pictureUrl);
    } catch (error) {
      console.warn('Could not name a new garment', error);
      return null;
    }
  };

  const addClothes = (files: File[]) => {
    const images = files.filter(file => file.type.startsWith('image/')).slice(0, MAX_FILES_PER_UPLOAD);
    if (!images.length) return;
    setFocus(false);
    const batch = Date.now();
    const uploads: api.ClothesUpload[] = images.map((file, index) => ({
      id: `upload-${batch}-${index}`,
      file,
      name: file.name.replace(/\.[^.]+$/, ''),
      previewUrl: URL.createObjectURL(file),
    }));
    // Each photo appears at the start of the rail at once, as a processing tile with the raw photo on it.
    const processing: Garment[] = uploads.map(upload => ({
      id: upload.id, name: upload.name, category: api.guessCategory(upload.name), src: upload.previewUrl, status: 'processing',
      build: { stage: 'waiting', stageStartedAt: Date.now() },
    }));
    setGarments(list => [...processing, ...list]);
    uploads.forEach(upload => accountWardrobe.saveWhenReady(upload.id));
    // Both parts of the filter are switched off, so the new tiles show. A new tile has no tags yet, and a tag filter would hide it.
    setFilter('all');
    setTagFilter([]);
    /** Puts new values on the garment of one upload. */
    const updateUpload = (id: string, changes: Partial<Garment>) => {
      setGarments(list => list.map(item => (item.id === id ? { ...item, ...changes } : item)));
    };
    // The naming of each upload that has started, by garment id. It runs while the 3D garment is built.
    const naming = new Map<string, Promise<GarmentLabels | null>>();
    let stillProcessing = uploads.length;
    let aBuildFailed = false;

    // What happens to each upload, in this order. The tile shows every step: a progress ring, the name of the step
    // under the tile, and the picture. The explainer bubbles tell the audience the same.
    // 1. The server normalizes the photo: it makes a clean cutout of the garment.
    // 2. Two things start together and both read the cutout: the server builds the 3D garment, and (only for a
    //    signed-in user) an OpenAI model names and tags the garment.
    // 3. The fitted piece is wearable immediately. Optional labels arrive independently.
    explainer.show('clothesNormalizing');
    const stop = api.batchUploadClothes(uploads, {
      onBuildStarted: id => updateUpload(id, { build: { stage: 'normalizing', stageStartedAt: Date.now() } }),
      onNormalized: (id, pictureUrl) => {
        // From here the tile shows the normalized clothing in place of the raw photo.
        updateUpload(id, { src: pictureUrl, build: { stage: 'shaping', stageStartedAt: Date.now() } });
        explainer.show(signedIn ? 'clothesShapingAndNaming' : 'clothesShapingOnly', [pictureUrl]);
        // The naming reads the normalized clothing, never the raw photo: a raw photo can show a room or a person.
        // The server names pictures only for signed-in users. In the demo studio a garment keeps its file name.
        if (signedIn) naming.set(id, labelsOrNull(pictureUrl));
      },
      onReady: (id, ready) => {
        const labels = naming.get(id);
        // Keep the worker's category so a garment already worn cannot change slots.
        updateUpload(id, { ...ready, status: 'ready', build: undefined, labeling: !!labels });
        void labels?.then(value => {
          updateUpload(id, { ...value, ...(ready.category ? { category: ready.category } : {}), labeling: false });
        });
        // A garment without a 3D file is the simple shape of a failed build (ReadyGarment in services/api.ts).
        if (!ready.meshUrl) aBuildFailed = true;
        stillProcessing -= 1;
        if (stillProcessing === 0) explainer.show(aBuildFailed ? 'clothesBuildFailed' : 'clothesReady');
      },
    // The last value: a signed-in user starts the builds with their sign-in, a visitor of the demo studio (null) without.
    }, signedIn ? getIdToken : null);
    uploadStoppers.current.push(stop);
  };

  // --- Avatar build ---
  /** Runs about once a second while the head is built: moves the status lines on and shows the bubble of the step. */
  const showHeadBuildProgress = (progress: HeadBuildProgress) => {
    setBuildStep(progress.step);
    const bubble = bubbleForHeadBuildStep(progress.step);
    // The normalized photos are ready when the "shape" step starts. Only its bubble shows them.
    if (bubble) explainer.show(bubble, bubble === 'headShape' ? progress.normalizedFaceUrls : []);
  };

  const buildAvatar = async (files: AvatarFiles, preparedSound?: () => void, demoProfile?: BodyProfile) => {
    if (buildStep !== null) return;
    setSheet(null);
    setNotice(null);
    if (files.face) headRequest.current++;
    const playReadySound = preparedSound ?? (files.face || files.body ? prepareAvatarReadySound() : undefined);
    let headIsNew = false;
    try {
      if (files.body) {
        setBuildStep(-1);
        const proportions = await api.measureBodyPhoto(files.body);
        const next: BodyProfile = { ...(demoProfile ?? bodyProfile ?? DEMO_PROFILE), proportions };
        if (signedIn) await saveBodyProfile(await getIdToken(), next);
        setBodyProfile(next);
      } else if (demoProfile) {
        setBodyProfile(demoProfile);
      }
      if (!files.face && demoProfile?.gender === 'female' && baseHead === STUDIO_MODEL) setBaseHead(null);
      if (files.face) {
        setBuildStep(0);
        const token = signedIn ? await getIdToken() : null;
        const nextHead = await buildAvatarHead(files.face, token, showHeadBuildProgress, setInterimHead);
        setPreviewHead(null);
        setBaseHead(nextHead);
        headIsNew = true;
      }
      if (headIsNew || files.body) playReadySound?.();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Avatar build failed. Try another photo.');
      return;
    } finally {
      setInterimHead(null);
      setBuildStep(null);
      // The build is over, however it ended. The bubbles of its steps must go now, also the ones that still wait:
      // they sit in the middle of the mirror, where the avatar is shown again.
      explainer.clear();
    }
    if (headIsNew) explainer.show('headReady');
    else if (files.body || demoProfile?.proportions) explainer.show('bodyCalibrated');
    else if (demoProfile) explainer.show('bodySized');
  };

  // --- Live movement ---
  const stopLive = () => {
    liveRun.current?.stopTracking?.();
    liveRun.current?.stream?.getTracks().forEach(track => track.stop());
    liveRun.current = null;
    setLiveCamera(null);
    clearReplay();
  };

  const toggleLive = async () => {
    if (liveCamera) {
      stopLive();
      return;
    }
    const run: NonNullable<typeof liveRun.current> = { stream: null, stopTracking: null };
    liveRun.current = run;
    setLiveCamera({ stream: null, error: null });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      // The user may have stopped Live movement while the browser asked for camera permission.
      if (liveRun.current !== run) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      run.stream = stream;
      run.stopTracking = startPoseTracking(stream, setLivePose, () => {
        // The tracking did not start. Turn the camera off and say so in the small preview.
        stream.getTracks().forEach(track => track.stop());
        run.stream = null;
        clearReplay();
        setLiveCamera({ stream: null, error: 'Tracking failed' });
      });
      setLiveCamera({ stream, error: null });
    } catch {
      // No camera, or the user refused permission.
      if (liveRun.current === run) setLiveCamera({ stream: null, error: 'No camera found' });
    }
  };

  // When the studio goes away: turn the camera off and stop waiting for uploads.
  useEffect(() => () => {
    liveRun.current?.stopTracking?.();
    liveRun.current?.stream?.getTracks().forEach(track => track.stop());
    uploadStoppers.current.forEach(stop => stop());
  }, []);

  // --- Setup wizard ---
  const finishSetup = async (result: SetupResult) => {
    const playReadySound = result.avatarFiles ? prepareAvatarReadySound() : undefined;
    // This throws when the server did not save. The wizard then stays open and shows the error.
    const body = result.avatarFiles?.body;
    const profile = body ? { ...result.bodyProfile, proportions: await api.measureBodyPhoto(body) } : result.bodyProfile;
    await saveBodyProfile(await getIdToken(), profile);
    setBodyProfile(profile);
    chooseMood(result.mood);
    setWizardOpen(false);
    // The avatar is hidden while it is built. So the bubble about the body comes after the build.
    if (result.avatarFiles?.face) {
      await buildAvatar({ face: result.avatarFiles.face }, playReadySound);
    } else {
      playReadySound?.();
      explainer.show(body ? 'bodyCalibrated' : 'bodySized');
    }
  };

  const updateBodyProfile = async (nextProfile: BodyProfile) => {
    // This throws when the server did not save. The Account sheet then stays open and shows the error.
    if (bodyProfile?.proportions) nextProfile = { ...nextProfile, proportions: bodyProfile.proportions };
    await saveBodyProfile(await getIdToken(), nextProfile);
    setBodyProfile(nextProfile);
    setSheet(current => (current === 'account' ? null : current));
    // Skip the bubble while a head build is running, so it does not replace the build-step bubble.
    if (buildStep === null) explainer.show(nextProfile.proportions ? 'bodyCalibrated' : 'bodySized');
  };

  // Outfit feedback and webcam preview on the left, mirror controls on the right.
  const movement = <Button size="md" icon="video" variant="solid" aria-pressed={!!liveCamera} onClick={toggleLive}>Live movement</Button>;
  const floaters = (
    <div className={'kit-floaters' + (side || studio ? ' kit-floaters--free' : '')}>
      <div className="kit-floaters__feedback">
        {liveCamera
          ? <PipPreview stream={liveCamera.stream} message={liveCamera.error ?? 'Starting camera'} width={side ? 72 : 96} onClose={stopLive} />
          : null}
        {studio ? movement : showMirrorFeedback ? <Button size="sm" aria-haspopup="dialog" icon="message" onClick={openCritics}>Ask stylists</Button> : null}
      </div>
      <div className="kit-floaters__group">
        <BackdropPicker size="xs" value={preferences.mood} onChange={chooseMood} />
        <IconButton icon={musicOn ? 'volume-2' : 'volume-x'} label="Music" variant="chrome" size="sm" aria-pressed={musicOn} onClick={toggleMusic} />
        {signedIn ? (
          <IconButton
            icon={voiceState === 'off' ? 'mic-off' : 'mic'} label="Voice control" variant="chrome" size="sm"
            aria-pressed={voiceState !== 'off'} onClick={toggleVoice}
          />
        ) : null}
        {wornGarments.length ? <IconButton icon="eraser" label="Clear outfit" variant="chrome" size="sm" onClick={() => changeOutfit(EMPTY_OUTFIT)} /> : null}
      </div>
    </div>
  );

  return (
    <div className="kit-stage" ref={stageRef} data-layout={layout} data-focus={focus} style={{ '--kit-side': inset.right + 'px' } as CSSProperties}>
      <MirrorViewport
        className="kit-mirror" mood={preferences.mood}
        style={{ '--mirror-inset-bottom': inset.bottom + 'px', '--mirror-inset-right': inset.right + 'px' } as CSSProperties}
        equippedGarments={wornGarments} cameraMove={cameraMove} buildStep={interimHead ? null : buildStep} livePose={livePose}
        renderAvatar={context => (
          <MannequinAvatar
            ref={avatarRef}
            onReadyChange={setAvatarReady}
            {...context}
            detail={detail}
            insetTop={focus ? 22 : side ? 52 : studio && !comparison ? 26 : 64}
            insetBottom={inset.bottom}
            insetRight={inset.right}
            avatarHead={avatarHead}
            bodyProfile={bodyProfile}
          />
        )}
        onDropFiles={addClothes}
      >
        <TopBar
          signedIn={signedIn} avatarHead={avatarHead}
          onEditAvatar={() => setSheet('avatar')} onAccount={() => setSheet('account')} onSignIn={() => setWizardOpen(true)}
        />
        {(notice || voiceCaption || interimHead) ? (
          <StatusCaption tone="primary" className="sg-status--pill kit-voice-caption">
            {notice ?? voiceCaption ?? 'Preview · Refining the sides and back…'}
          </StatusCaption>
        ) : null}
        <div className="mirror-tools sg-chrome" role="group" aria-label="Mirror controls">
          <IconButton icon={focus ? 'minimize' : 'maximize'} label={focus ? 'Show wardrobe' : 'Hide wardrobe'} variant="ghost" size="sm" onClick={() => setFocus(!focus)} />
          {(!studio || focus) && <IconButton icon={detail ? 'person-standing' : 'zoom-in'} label={detail ? 'Full look' : 'Close-up'} variant="ghost" size="sm" aria-pressed={detail}
            onClick={() => frameLook(!detail)} />}
          <IconButton icon="rotate" label="Turn around" variant="ghost" size="sm" onClick={() => moveCamera({ angle: 180 })} />
          <IconButton icon="front" label="Face front" variant="ghost" size="sm" onClick={() => moveCamera({ angle: 0 })} />
          {looks.canUndo ? <>
            <span className="mirror-tools__divider" />
            <IconButton icon="undo" label="Undo outfit change" variant="ghost" size="sm" onClick={looks.undo} />
            <IconButton icon="compare" label="Compare looks" aria-pressed={!!comparison} variant="ghost" size="sm"
              onClick={() => looks.show(comparison ? null : 'auto')} />
          </> : null}
          {looks.canReplay ? <IconButton icon={looks.replaying ? 'pause' : 'play'} label={looks.replaying ? 'Return to live movement' : 'Replay last movement'}
            aria-pressed={looks.replaying} variant="ghost" size="sm" onClick={looks.toggleReplay} /> : null}
          {focus && liveCamera ? <IconButton icon="video" label="Stop live movement" aria-pressed variant="ghost" size="sm" onClick={stopLive} /> : null}
          {focus && signedIn ? <IconButton icon="mic" label="Voice control" aria-pressed={voiceState !== 'off'} variant="ghost" size="sm" onClick={toggleVoice} /> : null}
        </div>
        {comparison ? (
          <div className="look-compare sg-chrome" role="group" aria-label="Compare outfits">
            <Button size="sm" variant="quiet" aria-pressed={looks.showingPrevious} onClick={() => looks.show('previous')}>Before</Button>
            <Button size="sm" variant="quiet" aria-pressed={!looks.showingPrevious} onClick={() => looks.show('current')}>Now</Button>
            <IconButton size="sm" variant="ghost" icon={comparison === 'auto' ? 'pause' : 'play'} label={comparison === 'auto' ? 'Pause comparison' : 'Play comparison'}
              onClick={() => looks.show(comparison === 'auto' ? (looks.showingPrevious ? 'previous' : 'current') : 'auto')} />
            <IconButton size="sm" variant="ghost" icon="x" label="End comparison" onClick={() => looks.show(null)} />
          </div>
        ) : null}
        {side || studio ? floaters : null}
        {studio && !focus && <div className="studio-view-switch" role="group" aria-label="Camera framing">
          <button type="button" aria-pressed={!detail} onClick={() => frameLook(false)}>
            <Icon name="person-standing" size={16}/> Full look
          </button>
          <button type="button" aria-pressed={detail} onClick={() => frameLook(true)}>
            <Icon name="zoom-in" size={16}/> Close-up
          </button>
        </div>}
        <div className="kit-bottom" ref={dockRef}>
          {side || studio ? null : floaters}
          <WardrobeDock
            layout={layout} garments={garments} outfit={outfit} filter={filter} onFilter={setFilter}
            tagFilter={tagFilter} onOpenTagFilter={() => setSheet('filter')}
            onToggle={toggleGarment} onRemove={setGarmentToRemove} onAddFiles={addClothes} onOpenAddSheet={() => setSheet('clothes')} live={liveCamera !== null} onToggleLive={toggleLive}
          />
          {studio && (
            <div className="studio-stylists">
              <button type="button" className="studio-ask" aria-haspopup="dialog" disabled={!showMirrorFeedback} onClick={openCritics}>
                <span className="studio-portraits" aria-hidden="true">
                  {[0, 4, 5].map(i => <span key={i} style={{ backgroundImage: `url(${portraits})`, backgroundPosition: `${i % 3 * 50}% ${i < 3 ? 0 : 100}%` }} />)}
                </span>Ask stylists<Icon name="arrow-up-right" size={19} />
              </button>
              <IconButton icon="qr-code" variant="chrome" label="Show QR code" onClick={() => setSheet('qr')} />
            </div>
          )}
          <ExplainerBubble shown={explainer.shown} place="wardrobe" />
        </div>
        {/* The small QR code button in the lower right corner of the page. product.css places it (.kit-qr-open). */}
        {!studio && <IconButton
          icon="qr-code" label="Show QR code" variant="chrome" size="sm" className="kit-qr-open"
          aria-haspopup="dialog" onClick={() => setSheet('qr')}
        />}
        {!interimHead && <ExplainerBubble shown={explainer.shown} place="build" />}
        <ExplainerBubble shown={explainer.shown} place="avatar" />
        {sheet === 'account' && signedIn ? (
          <AccountSheet
            email={session.email} bodyProfile={bodyProfile} onSaveBodyProfile={updateBodyProfile}
            onClose={() => setSheet(null)} onSignOut={onSignOut}
          />
        ) : null}
        {sheet === 'avatar' ? <EditAvatarSheet getIdToken={signedIn ? getIdToken : undefined} onClose={() => setSheet(null)} onBuild={(files, profile) => buildAvatar(files, undefined, profile)}
          previewing={!!previewHead} onPreview={file => {
            setPreviewHead(file ? { blobUrl: URL.createObjectURL(file), neckSkinHex: '#bc9075' } : null);
            setSheet(null);
            if (file) frameLook(true);
          }}
          demo={signedIn ? undefined : {
            profile: bodyProfile ?? DEMO_PROFILE,
            hasHead: !!avatarHead,
            toggleModel: () => {
              setPreviewHead(null);
              setBaseHead(avatarHead ? null : STUDIO_MODEL);
              setSheet(null);
            },
          }} /> : null}
        {sheet === 'clothes' ? <AddClothesSheet onAddFiles={addClothes} onClose={() => setSheet(null)} /> : null}
        {sheet === 'filter' ? (
          <TagFilterSheet garments={garments} category={filter} selected={tagFilter} onChange={setTagFilter} onClose={() => setSheet(null)} />
        ) : null}
        {sheet === 'critics' ? (
          <CriticsSheet playSignature={playSignature} garments={garments} onTry={changeOutfit}
            onSuggestions={(suggestions, focused) => { advice.current = { suggestions, focused }; }}
            voice={signedIn ? { state: voiceState, toggle: toggleVoice, caption: voiceCaption } : undefined}
            outfit={reviewedOutfit} signedIn={signedIn} captureOutfit={captureOutfit}
            unavailableReason={reviewUnavailable} getIdToken={getIdToken} onSignIn={onSignIn} onClose={() => setSheet(null)} />
        ) : null}
        {sheet === 'qr' ? <QrCodeSheet onClose={() => setSheet(null)} /> : null}
        {garmentToRemove ? (
          <RemoveGarmentSheet
            garment={garmentToRemove}
            onRemove={() => { removeGarment(garmentToRemove); setGarmentToRemove(null); }}
            onClose={() => setGarmentToRemove(null)}
          />
        ) : null}
      </MirrorViewport>
      {wizardOpen ? (
        <Onboarding
          getIdToken={getIdToken} signedIn={signedIn} signInError={signInError} initialMood={preferences.mood}
          onSignIn={onSignIn} onEnterDemo={() => setWizardOpen(false)} onDone={finishSetup}
          onOpenCritics={signedIn ? openCritics : undefined}
        />
      ) : null}
    </div>
  );
}
