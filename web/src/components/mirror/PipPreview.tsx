import { useEffect, useRef } from 'react';
import { IconButton } from '../core/IconButton';

interface PipPreviewProps {
  /** Camera stream from getUserMedia, or null while there is none. */
  stream: MediaStream | null;
  /** Text shown while there is no stream. */
  message: string;
  /** Width in px. The height follows at 3:4. */
  width: number;
  /** Adds the "Live" label and a close button that stops live movement. */
  onClose?: () => void;
}

/** Small rounded webcam preview. The picture is flipped like a mirror. */
export function PipPreview({ stream, message, width, onClose }: PipPreviewProps) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video || !stream) return;
    video.srcObject = stream;
    // play() fails when the browser blocks autoplay. The video then stays on its first frame, which is fine here.
    video.play().catch(() => {});
    return () => { video.srcObject = null; };
  }, [stream]);

  return (
    <div className="sg-pip" style={{ width }}>
      {stream
        ? <video ref={ref} className="sg-pip__media sg-pip__media--mirrored" muted playsInline autoPlay />
        : <span className="sg-pip__empty">{message}</span>}
      {onClose ? (
        <>
          <span className="sg-pip__live"><span className="sg-dot" />Live</span>
          <IconButton icon="x" label="Stop live movement" variant="chrome" size="xs" className="sg-pip__close" onClick={onClose} />
        </>
      ) : null}
    </div>
  );
}
