import React from 'react';
import { StatusCaption } from './StatusCaption.jsx';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const IMG_RE = /\.(png|jpe?g|webp|avif|gif|svg)(\?|#|$)/i;
const DEFAULT_STATUS = ['Reconstructing face', 'Calibrating body'];
const hasFiles = e => !!e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1;

export function MirrorViewport({
  baseAvatarUrl, equippedGarments = [], isFitting = false, livePose = null,
  isBuilding = false, buildStatus = DEFAULT_STATUS, buildStep = 0, buildEta = '<60s',
  mood = 'street', renderAvatar, onDropFiles, dropLabel = 'Drop it here', fittingLabel = 'Fitting\u2026',
  minZoom = 1, maxZoom = 3, vignette = true, className = '', style, children,
}) {
  const rootRef = React.useRef(null);
  const gestureRef = React.useRef(null);
  const pointers = React.useRef(new Map());
  const pinch = React.useRef(0);
  const dragDepth = React.useRef(0);
  const [view, setView] = React.useState({ rotation: 0, zoom: 1, x: 0, y: 0 });
  const [dragging, setDragging] = React.useState(false);
  const [dropping, setDropping] = React.useState(false);

  // Zoom about the pointer so the detail under the cursor stays put.
  const zoomAt = React.useCallback((factor, cx, cy) => {
    const el = rootRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setView(v => {
      const zoom = clamp(v.zoom * factor, minZoom, maxZoom);
      const k = zoom / v.zoom, lim = (zoom - 1) / 2;
      const px = cx - r.left - r.width / 2, py = cy - r.top - r.height / 2;
      return { ...v, zoom, x: clamp(px - (px - v.x) * k, -lim * r.width, lim * r.width), y: clamp(py - (py - v.y) * k, -lim * r.height, lim * r.height) };
    });
  }, [minZoom, maxZoom]);

  React.useEffect(() => {
    const el = gestureRef.current;
    if (!el) return undefined;
    const onWheel = e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY); };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = e => {
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointers */ }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const p = Array.from(pointers.current.values());
      pinch.current = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
    }
    setDragging(true);
  };
  const onPointerMove = e => {
    const last = pointers.current.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2) {
      const p = Array.from(pointers.current.values());
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      if (pinch.current) zoomAt(d / pinch.current, (p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2);
      pinch.current = d;
      return;
    }
    const h = rootRef.current ? rootRef.current.getBoundingClientRect().height : 0;
    setView(v => {
      const lim = ((v.zoom - 1) / 2) * h;
      return { ...v, rotation: v.rotation + dx * 0.45, y: clamp(v.y + dy, -lim, lim) };
    });
  };
  const onPointerUp = e => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = 0;
    if (!pointers.current.size) setDragging(false);
  };

  const drop = onDropFiles ? {
    onDragEnter: e => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth.current += 1; setDropping(true); },
    onDragOver: e => { if (hasFiles(e)) e.preventDefault(); },
    onDragLeave: e => { if (!hasFiles(e)) return; dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDropping(false); },
    onDrop: e => {
      if (!hasFiles(e)) return;
      e.preventDefault(); dragDepth.current = 0; setDropping(false);
      const files = Array.from(e.dataTransfer.files).filter(f => f.type.indexOf('image/') === 0);
      if (files.length) onDropFiles(files);
    },
  } : {};

  const ctx = { baseAvatarUrl, equippedGarments, isFitting, livePose, rotation: view.rotation, zoom: view.zoom };
  let avatar;
  if (renderAvatar) avatar = <div className="sg-mirror__fill">{renderAvatar(ctx)}</div>;
  else if (baseAvatarUrl && IMG_RE.test(baseAvatarUrl)) avatar = <><div className="sg-mirror__floor" /><img className="sg-mirror__img" src={baseAvatarUrl} alt="" draggable={false} /></>;
  else avatar = <div className="sg-mirror__placeholder"><span>Avatar viewport</span><small>Pass renderAvatar to mount a .glb viewer</small></div>;

  const cls = ['sg-mirror', isFitting && !isBuilding && 'sg-mirror--fitting', isBuilding && 'sg-mirror--building', dragging && 'sg-mirror--dragging', className].filter(Boolean).join(' ');
  return (
    <div ref={rootRef} className={cls} style={style} data-mood={mood} {...drop}>
      <div className="sg-mirror__spot" />
      <div className="sg-mirror__avatar" style={{ transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.zoom + ')' }}>{avatar}</div>
      <div className="sg-mirror__sheen" />
      {vignette ? <div className="sg-mirror__vignette" /> : null}
      <div
        ref={gestureRef} className="sg-mirror__gesture"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onDoubleClick={() => setView(v => ({ ...v, zoom: 1, x: 0, y: 0 }))}
      />
      {isBuilding ? (
        <div className="sg-mirror__build">
          {buildStatus.map((line, i) => <StatusCaption key={line} shimmer={i === buildStep} tone={i < buildStep ? 'primary' : 'secondary'}>{line}</StatusCaption>)}
          {buildEta ? <span className="sg-eyebrow sg-mirror__eta">{buildEta}</span> : null}
        </div>
      ) : null}
      {isFitting && !isBuilding ? <StatusCaption shimmer className="sg-mirror__fitting">{fittingLabel}</StatusCaption> : null}
      {children}
      {dropping ? <div className="sg-mirror__drop">{dropLabel}</div> : null}
    </div>
  );
}
