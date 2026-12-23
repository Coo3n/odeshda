import { ArrowUpRight, ZoomIn, Maximize, Minimize, ArrowLeftRight, Undo2, Rotate3D, MessageCircle, Pause, Play, Camera, Check, Eraser, ImagePlus, Mic, MicOff, PersonStanding, Plus, QrCode, ScanFace, Shirt, SlidersHorizontal, Trash2, UserRound, Video, Volume2, VolumeX, Webcam, X } from 'lucide-react';
import type { CSSProperties } from 'react';

// The icons the app uses, under their Lucide names (https://lucide.dev/icons).
// To use another icon: import it from 'lucide-react' above and add one line here.
const ICONS = {
  'zoom-in': ZoomIn,
  'arrow-up-right': ArrowUpRight,
  maximize: Maximize,
  minimize: Minimize,
  compare: ArrowLeftRight,
  undo: Undo2,
  rotate: Rotate3D,
  front: ScanFace,
  message: MessageCircle,
  play: Play,
  pause: Pause,
  camera: Camera,
  check: Check,
  eraser: Eraser,
  'image-plus': ImagePlus,
  mic: Mic,
  'mic-off': MicOff,
  'person-standing': PersonStanding,
  plus: Plus,
  'qr-code': QrCode,
  'scan-face': ScanFace,
  shirt: Shirt,
  'sliders-horizontal': SlidersHorizontal,
  'trash-2': Trash2,
  'user-round': UserRound,
  video: Video,
  'volume-2': Volume2,
  'volume-x': VolumeX,
  webcam: Webcam,
  x: X,
};

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  /** Width and height in px. */
  size?: number;
  strokeWidth?: number;
  className?: string;
  style?: CSSProperties;
}

/** Lucide icon in the colour of the surrounding text. Decorative: the text or aria-label next to it names the action. */
export function Icon({ name, size = 16, strokeWidth = 2, className, style }: IconProps) {
  const Glyph = ICONS[name];
  return <Glyph size={size} strokeWidth={strokeWidth} aria-hidden className={className} style={{ display: 'block', flex: 'none', ...style }} />;
}
