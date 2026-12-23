// The whole product is one screen. Registration is a neutral takeover; everything else is a sheet over the mirror.

// portrait: dock spans the lower edge. landscape: dock centred on the lower edge. side: short landscape, dock on the right edge.
function useKitLayout(ref) {
  const [layout, setLayout] = React.useState('landscape');
  React.useEffect(() => {
    const el = ref.current;
    const calc = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (w && h) setLayout(w / h < 0.8 ? 'portrait' : h < 560 ? 'side' : 'landscape');
    };
    const ro = new ResizeObserver(calc);
    ro.observe(el); calc();
    return () => ro.disconnect();
  }, []);
  return layout;
}

function App() {
  const { MirrorViewport, PipPreview, IconButton, BackdropPicker } = window.SupergeilDesignSystem_a3156e;
  const api = window.SupergeilAPI;
  const [tweaks, setTweak] = useTweaks(window.SG_TWEAK_DEFAULTS);
  const stage = React.useRef(null);
  const stack = React.useRef(null);
  const liveRef = React.useRef({});
  const layout = useKitLayout(stage);
  const side = layout === 'side';

  const [view, setView] = React.useState(window.SG_START || tweaks.start);
  const [session, setSession] = React.useState({ demo: true });
  const [mood, setMood] = React.useState('street');
  const [garments, setGarments] = React.useState(() => window.SG_DEMO_WARDROBE.map(g => ({ ...g, status: 'ready' })));
  const [equipped, setEquipped] = React.useState({ tops: 'g-knit', outerwear: null, bottoms: 'g-trouser' });
  const [filter, setFilter] = React.useState('all');
  const [fitting, setFitting] = React.useState(0);
  const [sheet, setSheet] = React.useState(null);
  const [building, setBuilding] = React.useState(-1);
  const [live, setLive] = React.useState(null);
  const [pose, setPose] = React.useState(null);
  const [inset, setInset] = React.useState({ bottom: 196, right: 0 });

  React.useEffect(() => { if (!window.SG_START) setView(tweaks.start); }, [tweaks.start]);

  // The avatar is framed in whatever the dock leaves free: above it, or to its left in the side layout.
  React.useEffect(() => {
    const el = stack.current;
    const measure = () => setInset(side ? { bottom: 20, right: el.offsetWidth + 24 } : { bottom: el.offsetHeight + 24, right: 0 });
    const ro = new ResizeObserver(measure);
    ro.observe(el); measure();
    return () => ro.disconnect();
  }, [side]);

  const worn = React.useMemo(
    () => ['bottoms', 'tops', 'outerwear'].map(c => garments.find(g => g.id === equipped[c])).filter(Boolean),
    [garments, equipped]
  );

  const toggle = g => {
    const on = equipped[g.category] === g.id;
    setEquipped(e => ({ ...e, [g.category]: on ? null : g.id }));
    if (on) return;
    setFitting(n => n + 1);
    api.equipGarment(g.id, true).then(() => setFitting(n => n - 1));
  };
  const remove = g => {
    setGarments(list => list.filter(x => x.id !== g.id));
    setEquipped(e => (e[g.category] === g.id ? { ...e, [g.category]: null } : e));
  };
  const addFiles = files => {
    const images = Array.from(files).filter(f => f.type.indexOf('image/') === 0).slice(0, 20);
    if (!images.length) return;
    const stamp = Date.now();
    const items = images.map((file, i) => ({ id: 'u' + stamp + '-' + i, file, name: file.name.replace(/\.[^.]+$/, ''), previewUrl: URL.createObjectURL(file) }));
    setGarments(list => items.map(it => ({ id: it.id, name: it.name, category: api.guessCategory(it.name), src: it.previewUrl, status: 'processing' })).concat(list));
    setFilter('all');
    api.batchUploadClothes(items, (id, res) => setGarments(list => list.map(x => (x.id === id ? { ...x, ...res, status: 'ready' } : x))));
  };

  const stopLive = () => {
    const r = liveRef.current;
    if (r.unsub) r.unsub();
    if (r.stream) r.stream.getTracks().forEach(t => t.stop());
    liveRef.current = {};
    setLive(null); setPose(null);
  };
  const toggleLive = async () => {
    if (live) { stopLive(); return; }
    const run = { unsub: api.subscribeLivePose(setPose) };
    liveRef.current = run;
    setLive({ stream: null, error: null });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      if (liveRef.current !== run) { stream.getTracks().forEach(t => t.stop()); return; }
      run.stream = stream;
      setLive({ stream, error: null });
    } catch (e) {
      if (liveRef.current === run) setLive({ stream: null, error: 'No camera found' });
    }
  };

  const build = async payload => {
    setSheet(null); setBuilding(0);
    await api.uploadFaceAngles(payload.face);
    setBuilding(1);
    await api.uploadBodyPhoto(payload.body);
    setBuilding(-1);
  };

  const floaters = (
    <div className={'kit-floaters' + (side ? ' kit-floaters--free' : '')}>
      {live ? <PipPreview stream={live.stream} message={live.error || 'Starting camera'} width={side ? 72 : 96} onClose={stopLive} /> : <span />}
      <div className="kit-floaters__group">
        <BackdropPicker size="xs" value={mood} onChange={setMood} />
        {worn.length ? <IconButton icon="eraser" label="Clear outfit" variant="chrome" size="sm" onClick={() => setEquipped({ tops: null, outerwear: null, bottoms: null })} /> : null}
      </div>
    </div>
  );

  return (
    <div className="kit-stage" ref={stage} data-layout={layout} style={{ '--kit-side': inset.right + 'px' }}>
      <MirrorViewport
        className="kit-mirror" mood={mood} style={{ '--mirror-inset-bottom': inset.bottom + 'px', '--mirror-inset-right': inset.right + 'px' }}
        baseAvatarUrl="/avatars/demo.glb" equippedGarments={worn} isFitting={fitting > 0} livePose={pose}
        isBuilding={building >= 0} buildStep={building}
        renderAvatar={ctx => <MannequinAvatar {...ctx} insetTop={side ? 52 : 64} insetBottom={inset.bottom} insetRight={inset.right} />}
        onDropFiles={addFiles}
      >
        <TopBar signedIn={!!session && !session.demo} onEditAvatar={() => setSheet('avatar')} onAccount={() => setSheet('account')} onRegister={() => setView('wizard')} />
        {side ? floaters : null}
        <div className="kit-bottom" ref={stack}>
          {side ? null : floaters}
          <WardrobeDock
            layout={layout} garments={garments} equipped={equipped} filter={filter} onFilter={setFilter}
            onToggle={toggle} onRemove={remove} onAddFiles={addFiles} live={!!live} onToggleLive={toggleLive}
          />
        </div>
        {sheet === 'account' && session && !session.demo ? (
          <AccountSheet
            session={session} onClose={() => setSheet(null)}
            onSignOut={() => { setSession({ demo: true }); setSheet(null); }}
          />
        ) : null}
        {sheet === 'avatar' ? <EditAvatarSheet onClose={() => setSheet(null)} onBuild={build} /> : null}
      </MirrorViewport>
      {view === 'wizard' ? (
        <Onboarding
          onDemo={() => { setSession({ demo: true }); setView('mirror'); }}
          onDone={r => {
            setSession({ email: r.account ? r.account.email : 'you@studio.local' });
            setMood(r.mood); setView('mirror');
            if (r.hasPhotos) build(r.avatar);
          }}
        />
      ) : null}
      <TweaksPanel>
        <TweakSection label="Prototype" />
        <TweakRadio label="Start screen" value={tweaks.start} options={['mirror', 'wizard']} onChange={v => setTweak('start', v)} />
      </TweaksPanel>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
