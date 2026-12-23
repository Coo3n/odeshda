// Placeholder avatar for the mirror: a lathe-turned clay mannequin drawn with three.js (r149, global THREE).
// It exists so rotate, zoom, try-on and live pose all work before the real .glb pipeline does.
// Replace it with a GLB viewer: the props are exactly MirrorViewport's renderAvatar context.
const SG_BODY = {
  torso: [[0.02, 0.84], [0.15, 0.88], [0.175, 0.95], [0.135, 1.08], [0.165, 1.22], [0.185, 1.36], [0.13, 1.44], [0.06, 1.48], [0.05, 1.5]],
  coat: [[0.2, 0.6], [0.205, 0.8], [0.2, 0.95], [0.17, 1.08], [0.195, 1.22], [0.215, 1.36], [0.16, 1.44], [0.085, 1.485]],
  skirt: [[0.21, 0.5], [0.19, 0.8], [0.152, 1.0], [0.145, 1.03]],
  arm: [[0.004, -0.6], [0.028, -0.585], [0.03, -0.54], [0.04, -0.4], [0.038, -0.29], [0.048, -0.14], [0.052, -0.04], [0.045, 0.02], [0.004, 0.045]],
  leg: [[0.004, 0.03], [0.034, 0.05], [0.036, 0.1], [0.058, 0.33], [0.05, 0.47], [0.08, 0.72], [0.092, 0.86], [0.07, 0.93], [0.004, 0.96]],
};
const SG_REST = { lean: 0, twist: 0, armL: 0, armR: 0, head: 0 };
const SG_HEIGHT = 1.8;

function sgCreateRig(T, el) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  el.appendChild(canvas);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(24, 1, 1, 30);
  scene.add(new T.HemisphereLight(0xfff3e4, 0x2a241f, 0.55));
  const light = (color, intensity, x, y, z) => { const l = new T.DirectionalLight(color, intensity); l.position.set(x, y, z); scene.add(l); };
  light(0xffecd8, 0.85, 1.6, 3.2, 3);
  light(0xfff6ea, 0.5, -2.2, 2.4, -2.6);
  light(0xffe8d0, 0.18, -2.6, 1.2, 2);

  const lin = c => new T.Color(c).convertSRGBToLinear();
  const lathe = (pts, o) => {
    o = o || {};
    let p = new T.SplineCurve(pts.map(v => new T.Vector2(v[0], v[1]))).getPoints(64);
    if (o.from != null) p = p.filter(v => v.y >= o.from);
    if (o.to != null) p = p.filter(v => v.y <= o.to);
    return new T.LatheGeometry(p.map(v => new T.Vector2(Math.max(0.003, v.x + (o.grow || 0)), v.y)), 44);
  };
  const add = (geo, mat, parent, fn) => { const m = new T.Mesh(geo, mat); if (fn) fn(m); parent.add(m); return m; };

  // Body. `upper` pivots at the hips; `up` cancels the offset so children keep world-space heights.
  const skin = new T.MeshStandardMaterial({ color: lin('#B9ADA0'), roughness: 0.72, metalness: 0, side: T.DoubleSide });
  const root = new T.Group(); scene.add(root);
  const upper = new T.Group(); upper.position.y = 0.92; root.add(upper);
  const up = new T.Group(); up.position.y = -0.92; upper.add(up);
  add(lathe(SG_BODY.torso), skin, up, m => { m.scale.z = 0.6; });
  add(new T.CylinderGeometry(0.045, 0.052, 0.12, 24), skin, up, m => { m.position.y = 1.53; });
  const headPivot = new T.Group(); headPivot.position.y = 1.58; up.add(headPivot);
  add(new T.SphereGeometry(0.105, 40, 28), skin, headPivot, m => { m.position.y = 0.1; m.scale.set(0.9, 1.16, 1); });
  const arm = side => {
    const g = new T.Group(); g.position.set(side * 0.205, 1.385, 0); up.add(g);
    add(lathe(SG_BODY.arm), skin, g);
    add(new T.SphereGeometry(0.04, 20, 16), skin, g, m => { m.position.y = -0.64; m.scale.set(0.55, 1.5, 0.9); });
    return g;
  };
  const armL = arm(1), armR = arm(-1);
  [-1, 1].forEach(s => {
    add(lathe(SG_BODY.leg), skin, root, m => { m.position.x = s * 0.088; });
    add(new T.SphereGeometry(0.05, 20, 16), skin, root, m => { m.position.set(s * 0.088, 0.03, 0.055); m.scale.set(0.85, 0.55, 2.1); });
  });

  // Grounded floor shadow
  const sc = document.createElement('canvas'); sc.width = sc.height = 128;
  const sx = sc.getContext('2d'), grd = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(0.45, 'rgba(0,0,0,0.22)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  sx.fillStyle = grd; sx.fillRect(0, 0, 128, 128);
  add(new T.PlaneGeometry(1.5, 0.95), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false }), scene, m => { m.rotation.x = -Math.PI / 2; m.position.y = 0.001; });

  // Garments are fabric-coloured shells turned from the same profiles, one per category.
  function wear(g) {
    const mat = new T.MeshStandardMaterial({ color: lin(g.color || '#9C958B'), roughness: 0.94, metalness: 0, side: T.DoubleSide, transparent: true, opacity: 0 });
    const meshes = [];
    const put = (geo, parent, fn) => meshes.push(add(geo, mat, parent, fn));
    if (g.category === 'bottoms') {
      put(lathe(SG_BODY.torso, { from: 0.84, to: 1.02, grow: 0.011 }), up, m => { m.scale.z = 0.6; });
      if (g.cut === 'skirt') put(lathe(SG_BODY.skirt), root, m => { m.scale.z = 0.74; });
      else [-1, 1].forEach(s => put(lathe(SG_BODY.leg, { from: g.cut === 'short' ? 0.52 : 0.09, grow: 0.014 }), root, m => { m.position.x = s * 0.088; }));
    } else if (g.category === 'outerwear') {
      put(lathe(SG_BODY.coat, { from: g.length === 'short' ? 0.86 : 0.6 }), up, m => { m.scale.z = 0.66; });
      [armL, armR].forEach(a => put(lathe(SG_BODY.arm, { from: -0.57, grow: 0.026 }), a));
    } else {
      put(lathe(SG_BODY.torso, { from: 0.93, to: 1.47, grow: 0.016 }), up, m => { m.scale.z = 0.6; });
      if (g.sleeve !== 'none') [armL, armR].forEach(a => put(lathe(SG_BODY.arm, { from: g.sleeve === 'short' ? -0.2 : -0.56, grow: 0.013 }), a));
    }
    return { id: g.id, color: g.color, mat, meshes };
  }

  const S = { rot: 0, rotTarget: 0, zoom: 1, insetTop: 64, insetBottom: 196, pose: null, cur: Object.assign({}, SG_REST), fades: [], worn: {}, dirty: true, raf: 0, zoomTimer: 0 };

  function setGarments(list) {
    const next = {};
    (list || []).forEach(g => { next[g.category || 'tops'] = g; });
    Object.keys(S.worn).forEach(cat => {
      const w = S.worn[cat];
      if (next[cat] && next[cat].id === w.id && next[cat].color === w.color) return;
      S.fades = S.fades.filter(f => f.mat !== w.mat);
      w.mat.transparent = true; w.mat.needsUpdate = true;
      S.fades.push({ mat: w.mat, out: true, t0: performance.now(), done: () => { w.meshes.forEach(m => { m.parent.remove(m); m.geometry.dispose(); }); w.mat.dispose(); } });
      delete S.worn[cat];
    });
    Object.keys(next).forEach(cat => {
      if (S.worn[cat]) return;
      S.worn[cat] = wear(next[cat]);
      S.fades.push({ mat: S.worn[cat].mat, out: false, t0: performance.now() });
    });
    S.dirty = true;
  }

  // Frame the figure between the top bar and whatever overlays the lower edge (insets in CSS px).
  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * S.zoom, 3));
    renderer.setSize(w, h, false);
    const avail = Math.max(120, h - S.insetTop - S.insetBottom);
    const bodyPx = Math.min(avail * 0.94, w * 2.6);
    const mPerPx = SG_HEIGHT / bodyPx, H = h * mPerPx;
    const dist = H / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const cy = H / 2 - (S.insetBottom + avail * 0.03) * mPerPx;
    camera.position.set(0, cy, dist); camera.lookAt(0, cy, 0);
    camera.near = Math.max(0.5, dist - 3); camera.far = dist + 6; camera.aspect = w / h;
    camera.updateProjectionMatrix();
    S.dirty = true;
  }
  const ro = new ResizeObserver(resize); ro.observe(el); resize();

  function tick(now) {
    let dirty = S.dirty; S.dirty = false;
    const dr = S.rotTarget - S.rot;
    if (Math.abs(dr) > 0.0004) { S.rot += dr * 0.22; dirty = true; }
    root.rotation.y = S.rot;
    const target = S.pose || SG_REST;
    for (const k in SG_REST) {
      const dv = (target[k] || 0) - S.cur[k];
      if (Math.abs(dv) > 0.0004) { S.cur[k] += dv * 0.16; dirty = true; }
    }
    upper.rotation.z = S.cur.lean; upper.rotation.y = S.cur.twist; headPivot.rotation.z = S.cur.head;
    armL.rotation.z = 0.1 + S.cur.armL; armR.rotation.z = -0.1 - S.cur.armR;
    if (S.fades.length) {
      dirty = true;
      S.fades = S.fades.filter(f => {
        const k = Math.max(0, Math.min(1, (now - f.t0) / 520));
        f.mat.opacity = f.out ? 1 - k : k;
        if (k < 1) return true;
        if (f.out) f.done(); else { f.mat.transparent = false; f.mat.needsUpdate = true; }
        return false;
      });
    }
    if (dirty) renderer.render(scene, camera);
    S.raf = requestAnimationFrame(tick);
  }
  S.raf = requestAnimationFrame(tick);

  return {
    setRotation(deg) { S.rotTarget = (deg * Math.PI) / 180; },
    setZoom(z) { S.zoom = z; clearTimeout(S.zoomTimer); S.zoomTimer = setTimeout(resize, 180); },
    setInsets(top, bottom) { S.insetTop = top; S.insetBottom = bottom; resize(); },
    setPose(p) { S.pose = p; },
    setGarments,
    dispose() { cancelAnimationFrame(S.raf); clearTimeout(S.zoomTimer); ro.disconnect(); renderer.dispose(); if (canvas.parentNode) canvas.parentNode.removeChild(canvas); },
  };
}

function MannequinAvatar({ rotation = 0, zoom = 1, equippedGarments = [], livePose = null, insetTop = 64, insetBottom = 196, insetRight = 0 }) {
  const host = React.useRef(null);
  const rig = React.useRef(null);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    if (!window.THREE) { setFailed(true); return undefined; }
    let r;
    try { r = sgCreateRig(window.THREE, host.current); } catch (e) { console.warn('Mannequin: WebGL unavailable', e); setFailed(true); return undefined; }
    rig.current = r;
    return () => { r.dispose(); rig.current = null; };
  }, []);
  React.useEffect(() => { if (rig.current) rig.current.setInsets(insetTop, insetBottom); }, [insetTop, insetBottom]);
  React.useEffect(() => { if (rig.current) rig.current.setRotation(rotation); }, [rotation]);
  React.useEffect(() => { if (rig.current) rig.current.setZoom(zoom); }, [zoom]);
  React.useEffect(() => { if (rig.current) rig.current.setGarments(equippedGarments); }, [equippedGarments]);
  React.useEffect(() => { if (rig.current) rig.current.setPose(livePose); }, [livePose]);
  return (
    <div ref={host} style={{ position: 'absolute', top: 0, left: 0, bottom: 0, right: insetRight }}>
      {failed ? <div className="kit-avatar-fallback">3D preview unavailable in this browser</div> : null}
    </div>
  );
}

Object.assign(window, { MannequinAvatar });
