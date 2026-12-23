import React from 'react';
import { IconButton } from '../core/IconButton.jsx';

export function PipPreview({ stream, label = 'Live', message = 'Waiting for camera', onClose, width = 96, mirrored = true, className = '', style, children }) {
  const video = React.useRef(null);
  React.useEffect(() => {
    const v = video.current;
    if (!v || !stream) return undefined;
    v.srcObject = stream;
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
    return () => { v.srcObject = null; };
  }, [stream]);
  return (
    <div className={('sg-pip ' + className).trim()} style={{ width, ...style }}>
      {children || (stream
        ? <video ref={video} className={'sg-pip__media' + (mirrored ? ' sg-pip__media--mirrored' : '')} muted playsInline autoPlay />
        : <span className="sg-pip__empty">{message}</span>)}
      {label ? <span className="sg-pip__live"><span className="sg-dot" />{label}</span> : null}
      {onClose ? <IconButton icon="x" label="Stop live movement" variant="chrome" size="xs" className="sg-pip__close" onClick={onClose} /> : null}
    </div>
  );
}
