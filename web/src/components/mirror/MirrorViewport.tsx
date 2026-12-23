import { useCallback, useEffect, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent, type ReactNode } from 'react';
import type { Garment, LivePose, Mood } from '../../types';
import { Icon } from '../core/Icon';
import { Spinner } from '../core/Spinner';
import { StatusCaption } from './StatusCaption';

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ROTATION_DEGREES_PER_PIXEL = 0.45;
const BUILD_STATUS_LINES = [
  'Checking all three photos',
  'Fitting the FLAME head',
  'Matching your face and hair with FLUX',
  'Refining the sides and back with FLUX',
];

// Size in px of the icon before each build status line.
const BUILD_ICON_SIZE = 14;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
// True while the user drags files from the desktop, not text or page elements.
const carriesFiles = (event: DragEvent) => Array.from(event.dataTransfer.types).includes('Files');

// The icon before a build status line: a check when the step is done, a spinner while it runs,
// and an empty ring while it waits. The ring has the spinner's size, so the lines never move sideways.
function buildStepIcon(index: number, buildStep: number) {
  if (index < buildStep) return <Icon name="check" size={BUILD_ICON_SIZE} strokeWidth={3} className="sg-mirror__step-done" />;
  if (index === buildStep) return <Spinner size={BUILD_ICON_SIZE} />;
  return <span className="sg-mirror__step-waiting" style={{ width: BUILD_ICON_SIZE, height: BUILD_ICON_SIZE }} />;
}

/** What the avatar viewer receives on every render. */
export interface AvatarRenderContext {
  mood: Mood;
  /** Worn garments, bottom layer first. */
  equippedGarments: Garment[];
  /** Null while Live movement is off. */
  livePose: LivePose | null;
  /** In degrees. 0 faces the user; dragging to the right raises it. */
  rotation: number;
  /** 1 to 3. The mirror already scales the avatar layer; use this only to render more pixels. */
  zoom: number;
}

interface MirrorViewportProps {
  /** Studio paper. Sets data-mood, which also switches the ink colour of everything on the mirror. */
  mood: Mood;
  /** Worn garments, bottom layer first. */
  equippedGarments: Garment[];
  /** Reset pan and zoom. Omit the angle to preserve the current rotation. */
  cameraMove: { angle?: 0 | 180 } | null;
  /** Index of the build status line in progress, or null when no avatar is being built. */
  buildStep: number | null;
  /** Null while Live movement is off. */
  livePose: LivePose | null;
  /** Draws the avatar. Mount the 3D viewer here. */
  renderAvatar: (context: AvatarRenderContext) => ReactNode;
  /** Called with the image files the user drops anywhere on the mirror. */
  onDropFiles: (files: File[]) => void;
  className?: string;
  /** Set --mirror-inset-bottom and --mirror-inset-right (px) to the space the dock covers. */
  style?: CSSProperties;
  /** Overlays: top bar, dock, webcam preview, sheets. */
  children: ReactNode;
}

/**
 * The fitting-mirror stage: studio paper, spotlight, avatar layer and feedback captions.
 * Gestures: drag sideways to turn the avatar freely, wheel or pinch to zoom,
 * drag up and down to pan while zoomed, double-click to reset zoom and pan.
 */
export function MirrorViewport({ mood, equippedGarments, cameraMove, buildStep, livePose, renderAvatar, onDropFiles, className = '', style, children }: MirrorViewportProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<HTMLDivElement>(null);
  // Fingers or mouse buttons that are down right now, by pointer id, with their last position.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  // Distance between two fingers at the last pinch step. 0 while no pinch is running.
  const pinchDistance = useRef(0);
  // dragenter and dragleave also fire for every child element, so count them to know when the drag really left.
  const dragDepth = useRef(0);
  const [view, setView] = useState({ rotation: 0, zoom: 1, x: 0, y: 0 });
  useEffect(() => {
    if (!cameraMove) return;
    const { angle } = cameraMove;
    setView(current => ({
      rotation: angle === undefined ? current.rotation : Math.round((current.rotation - angle) / 360) * 360 + angle,
      x: 0, y: 0, zoom: 1,
    }));
  }, [cameraMove]);
  const [dragging, setDragging] = useState(false);
  const [dropping, setDropping] = useState(false);
  const isBuilding = buildStep !== null;

  // Measure the visible mirror without the wardrobe so the detail under the pointer stays in place.
  const zoomAt = useCallback((factor: number, clientX: number, clientY: number) => {
    const root = gestureRef.current;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    setView(current => {
      const zoom = clamp(current.zoom * factor, MIN_ZOOM, MAX_ZOOM);
      const scale = zoom / current.zoom;
      // The avatar layer may move by at most this share of the stage, so it always covers the stage.
      const limit = (zoom - 1) / 2;
      const pointerX = clientX - rect.left - rect.width / 2;
      const pointerY = clientY - rect.top - rect.height / 2;
      return {
        ...current,
        zoom,
        x: clamp(pointerX - (pointerX - current.x) * scale, -limit * rect.width, limit * rect.width),
        y: clamp(pointerY - (pointerY - current.y) * scale, -limit * rect.height, limit * rect.height),
      };
    });
  }, []);

  // React registers wheel listeners as passive, and a passive listener cannot stop the page from scrolling.
  // So this one is attached by hand.
  useEffect(() => {
    const gestureLayer = gestureRef.current;
    if (!gestureLayer) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      // A trackpad pinch arrives as a wheel event with ctrlKey set and small deltas.
      zoomAt(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)), event.clientX, event.clientY);
    };
    gestureLayer.addEventListener('wheel', onWheel, { passive: false });
    return () => gestureLayer.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // Capture keeps the drag alive when the pointer leaves the mirror.
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [first, second] = Array.from(pointers.current.values());
      pinchDistance.current = Math.hypot(first.x - second.x, first.y - second.y);
    }
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const last = pointers.current.get(event.pointerId);
    if (!last) return;
    const deltaX = event.clientX - last.x;
    const deltaY = event.clientY - last.y;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    // Two fingers: pinch to zoom.
    if (pointers.current.size >= 2) {
      const [first, second] = Array.from(pointers.current.values());
      const distance = Math.hypot(first.x - second.x, first.y - second.y);
      if (pinchDistance.current) zoomAt(distance / pinchDistance.current, (first.x + second.x) / 2, (first.y + second.y) / 2);
      pinchDistance.current = distance;
      return;
    }

    // One pointer: sideways turns the avatar, up and down pans while zoomed in.
    const stageHeight = rootRef.current ? rootRef.current.getBoundingClientRect().height : 0;
    setView(current => {
      const panLimit = ((current.zoom - 1) / 2) * stageHeight;
      return {
        ...current,
        rotation: current.rotation + deltaX * ROTATION_DEGREES_PER_PIXEL,
        y: clamp(current.y + deltaY, -panLimit, panLimit),
      };
    });
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchDistance.current = 0;
    if (pointers.current.size === 0) setDragging(false);
  };

  const onDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    dragDepth.current += 1;
    setDropping(true);
  };
  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    // Without preventDefault the browser refuses the drop and opens the file instead.
    if (carriesFiles(event)) event.preventDefault();
  };
  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!carriesFiles(event)) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDropping(false);
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDropping(false);
    const images = Array.from(event.dataTransfer.files).filter(file => file.type.startsWith('image/'));
    if (images.length) onDropFiles(images);
  };

  const classes = [
    'sg-mirror',
    isBuilding && 'sg-mirror--building',
    dragging && 'sg-mirror--dragging',
    className,
  ].filter(Boolean).join(' ');

  // The order of the elements below is the stacking order, back to front.
  return (
    <div ref={rootRef} className={classes} style={style} data-mood={mood} onDragEnter={onDragEnter} onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
      <div className="sg-mirror__spot" />
      <div className="sg-mirror__avatar" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
        <div className="sg-mirror__fill">{renderAvatar({ mood, equippedGarments, livePose, rotation: view.rotation, zoom: view.zoom })}</div>
      </div>
      <div className="sg-mirror__vignette" />
      <div
        ref={gestureRef} className="sg-mirror__gesture"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        role="slider" tabIndex={0} aria-label="Rotate avatar" aria-valuemin={0} aria-valuemax={359}
        aria-valuenow={((Math.round(view.rotation) % 360) + 360) % 360}
        onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) return;
          event.preventDefault();
          setView(current => ({ ...current, rotation: event.key === 'Home' ? Math.round(current.rotation / 360) * 360 :
            current.rotation + (event.key === 'ArrowRight' ? 30 : -30) }));
        }}
        onDoubleClick={() => setView(current => ({ rotation: Math.round(current.rotation / 360) * 360, zoom: 1, x: 0, y: 0 }))}
      />
      {isBuilding ? (
        <div className="sg-mirror__build">
          <div className="sg-mirror__steps">
            {buildStep < 0 ? <StatusCaption shimmer icon={<Spinner size={14} />}>Reading your proportions</StatusCaption> : BUILD_STATUS_LINES.map((line, index) => (
              <StatusCaption key={line} icon={buildStepIcon(index, buildStep)} shimmer={index === buildStep} tone={index < buildStep ? 'primary' : 'secondary'}>{line}</StatusCaption>
            ))}
          </div>
        </div>
      ) : null}
      {children}
      {dropping ? <div className="sg-mirror__drop">Drop it here</div> : null}
    </div>
  );
}
