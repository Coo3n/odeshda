import '@fontsource-variable/inter-tight';
import '@fontsource/jetbrains-mono/500.css';
import { CalendarCheck, Heart, Image as ImageIcon, Moon, Plus, RotateCcw, Search, Shuffle, Sparkles, Star, Sun, Undo2, X } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AvatarCaptureHandle } from '../../avatar/MannequinAvatar';
import * as store from './closetStore';
import { ANGLES, SLOTS, newId, plural, selectionKey, today, type Angle, type ClosetItem, type Look, type MePhoto, type Selection, type Slot } from './closetTypes';
import { AddCell, Board, ItemCell, Roll, pictureUrl } from './ClosetParts';
import { AddItemsSheet, CompareSheet, PosterSheet, imageFiles } from './ClosetSheets';
import { LooksView, MeView, StatsView } from './ClosetViews';
import { getRenderer } from './lookRenderer';
import { pictureColors } from './palette';
import { makePoster } from './poster';

// 3D тяжёлое, поэтому грузится отдельно от остального экрана.
const ModelStage = lazy(() => import('./ModelStage'));
const MODELS = [['regular', 'обычный'], ['big', 'крупный'], ['slim', 'худой'], ['girl', 'девушка']] as const;

type View = 'wardrobe' | 'looks' | 'me' | 'stats';
type Stage = 'model' | 'board' | 'me';
type Render = { status: 'idle' } | { status: 'working'; progress: number } | { status: 'error'; message: string };
type Open = { kind: 'add'; files: File[] } | { kind: 'compare'; pair: Look[] } | { kind: 'poster'; blob: Blob } | null;
type Cat = Slot | 'all' | 'fav';
type Sort = 'new' | 'stale' | 'often';

const ACCENT = '#B4BD9E';
const START: Selection = { tops: 'demo-hoodie', bottoms: 'demo-trouser' };
const VIEWS: { id: View; label: string }[] = [
  { id: 'wardrobe', label: 'гардероб' },
  { id: 'looks', label: 'образы' },
  { id: 'me', label: 'это я' },
  { id: 'stats', label: 'статистика' },
];
const viewFromHash = (): View => (['looks', 'me', 'stats'].includes(location.hash.slice(1)) ? (location.hash.slice(1) as View) : 'wardrobe');
const safe = <T,>(f: () => T, fallback: T) => {
  try {
    return f();
  } catch {
    return fallback;
  }
};

export function Closet() {
  const [view, setView] = useState<View>(viewFromHash);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (safe(() => localStorage.getItem('od-theme'), null) === 'dark' ? 'dark' : 'light'));
  const [items, setItems] = useState<ClosetItem[]>([]);
  const [looks, setLooks] = useState<Look[]>([]);
  const [photos, setPhotos] = useState<MePhoto[]>([]);
  const [loaded, setLoaded] = useState<'loading' | 'ok'>('loading');
  const [selection, setSelection] = useState<Selection>(START);
  const [history, setHistory] = useState<Selection[]>([]);
  const [cat, setCat] = useState<Cat>('all');
  const [sort, setSort] = useState<Sort>('new');
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState<Stage>('model');
  const [angle, setAngle] = useState<Angle>('front');
  const [renders, setRenders] = useState<Map<string, Blob>>(new Map());
  const [render, setRender] = useState<Render>({ status: 'idle' });
  const [canGenerate, setCanGenerate] = useState(false);
  const [model, setModel] = useState<string>(() => safe(() => localStorage.getItem('od-model'), null) ?? 'regular');
  const avatar = useRef<AvatarCaptureHandle>(null);
  const [openLook, setOpenLook] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [dragging, setDragging] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.odTheme = theme;
    safe(() => localStorage.setItem('od-theme', theme), undefined);
  }, [theme]);

  useEffect(() => {
    Promise.all([store.loadItems(), store.loadLooks(), store.loadMe()]).then(async ([i, l, m]) => {
      setItems(i);
      setLooks(l);
      setPhotos(m);
      setSelection(s => Object.fromEntries(Object.entries(s).filter(([, id]) => i.some(x => x.id === id))));
      setLoaded('ok');
      // Цвета считаются один раз и сохраняются вместе с вещью.
      for (const item of i.filter(x => !x.colors)) {
        const colors = await pictureColors(item.picture).catch(() => []);
        const next = { ...item, colors };
        setItems(list => list.map(x => (x.id === item.id ? next : x)));
        void store.saveItem(next);
      }
      // Вещи, добавленные до появления 3D по фото, разбираем один раз при открытии.
      for (const item of i.filter(x => !x.demo && !x.examined && x.picture instanceof Blob && ['tops', 'bottoms', 'outerwear'].includes(x.slot))) {
        const { readPhoto } = await import('./photo');
        const pieces = await readPhoto(item.picture as Blob, item.slot).catch(() => null);
        if (!pieces) break;
        const piece = pieces.find(x => x.slot === item.slot) ?? pieces[0];
        const texture = await piece?.texture(piece.shape).catch(() => undefined);
        setItems(list => list.map(x => {
          if (x.id !== item.id) return x;
          const next: ClosetItem = piece && texture
            ? { ...x, picture: piece.cutout, original: item.picture as Blob, slot: piece.slot, shape: piece.shape, kind: piece.kind, texture, examined: true, colors: undefined }
            : { ...x, examined: true };
          void store.saveItem(next);
          return next;
        }));
        if (texture) say(`«${item.name}»: 3D готово`);
      }
    });
    getRenderer().then(r => setCanGenerate(r !== null));
  }, []);

  const say = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(t => (t === text ? null : t)), 2400);
  };
  const go = (next: View) => {
    location.hash = next === 'wardrobe' ? '' : next;
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const change = useCallback((next: Selection) => {
    setHistory(h => [...h.slice(-40), selection]);
    setSelection(next);
    setOpenLook(null);
  }, [selection]);
  const undo = useCallback(() => {
    if (!history.length) return;
    setSelection(history[history.length - 1]);
    setHistory(h => h.slice(0, -1));
  }, [history]);

  const shuffle = useCallback(() => {
    const next: Selection = {};
    for (const slot of SLOTS) {
      const pool = items.filter(i => i.slot === slot.id);
      const must = slot.id === 'tops' || slot.id === 'bottoms' || slot.id === 'shoes';
      if (pool.length && (must || Math.random() < 0.5)) next[slot.id] = pool[Math.floor(Math.random() * pool.length)].id;
    }
    change(next);
    setStage(s => (s === 'me' ? 'model' : s));
  }, [items, change]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName) || open) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (!e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'r' && view === 'wardrobe') {
        shuffle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, shuffle, open, view]);

  // Фото можно бросить в любое место экрана.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e) || open || view === 'me') return;
      depth++;
      setDragging(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const files = imageFiles(e.dataTransfer?.files ?? null);
      if (files.length && !open && view !== 'me') setOpen({ kind: 'add', files });
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [open, view]);

  const key = selectionKey(selection);
  const current = renders.get(`${key}|${angle}`);
  const chosen = SLOTS.map(s => items.find(i => i.id === selection[s.id])).filter((i): i is ClosetItem => Boolean(i));
  const lookName = looks.find(l => l.id === openLook)?.name;
  const meFor = (a: Angle) => [...photos].reverse().find(p => p.angle === a)?.blob ?? [...photos].reverse().find(p => p.angle === 'front')?.blob ?? photos[0]?.blob ?? null;

  const shelf = useMemo(() => {
    const q = query.trim().toLowerCase();
    const last = (i: ClosetItem) => (i.worn?.length ? Math.max(...i.worn) : 0);
    return items
      .filter(i => (cat === 'all' ? true : cat === 'fav' ? i.favorite : i.slot === cat))
      .filter(i => !q || i.name.toLowerCase().includes(q))
      .sort((a, b) => (sort === 'stale' ? last(a) - last(b) : sort === 'often' ? (b.worn?.length ?? 0) - (a.worn?.length ?? 0) : b.createdAt - a.createdAt));
  }, [items, cat, query, sort]);

  const toggle = (item: ClosetItem) => change({ ...selection, [item.slot]: selection[item.slot] === item.id ? undefined : item.id });
  const updateItem = (item: ClosetItem) => {
    setItems(list => list.map(i => (i.id === item.id ? item : i)));
    void store.saveItem(item);
  };
  const deleteItem = (item: ClosetItem) => {
    setItems(list => list.filter(i => i.id !== item.id));
    if (selection[item.slot] === item.id) change({ ...selection, [item.slot]: undefined });
    void store.removeItem(item.id);
    say(`«${item.name}» удалена`);
  };
  const addItems = (added: ClosetItem[]) => {
    setItems(list => [...added, ...list]);
    setOpen(null);
    if (view !== 'wardrobe') go('wardrobe');
    setCat('all');
    say(added.length === 1 ? 'Вещь в шкафу' : `В шкафу +${added.length}`);
    // Сразу надеваем новое, чтобы увидеть его на модели.
    const outfit = Object.fromEntries([...added].reverse().filter(i => i.texture).map(i => [i.slot, i.id]));
    if (Object.keys(outfit).length) {
      change({ ...selection, ...(outfit.tops && !outfit.outerwear ? { outerwear: undefined } : {}), ...outfit });
      setStage('model');
    }
    for (const item of added) {
      void store.saveItem(item);
      pictureColors(item.picture).then(colors => updateItem({ ...item, colors }), () => {});
    }
  };

  const tryOn = async (at: Angle = angle) => {
    if (!chosen.length) return say('Сначала выбери хотя бы одну вещь');
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setStage('me');
    setAngle(at);
    setRender({ status: 'working', progress: 0 });
    try {
      const renderer = await getRenderer();
      if (!renderer) throw new Error('Модель FLUX на этом компьютере не установлена');
      const blob = await renderer.render(
        { me: meFor(at), angle: at, items: chosen.map(i => ({ slot: i.slot, name: i.name, picture: i.picture, kind: i.kind })) },
        progress => setRender({ status: 'working', progress }),
        controller.signal,
      );
      setRenders(m => new Map(m).set(`${key}|${at}`, blob));
      setRender({ status: 'idle' });
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      setRender({ status: 'error', message: (error as Error).message || 'Не получилось собрать образ' });
    }
  };

  const rendersFor = (k: string) => {
    const own: Look['renders'] = {};
    ANGLES.forEach(a => {
      const blob = renders.get(`${k}|${a.id}`);
      if (blob) own[a.id] = blob;
    });
    return own;
  };

  const saveLook = (extra?: Partial<Look>) => {
    if (!chosen.length) {
      say('Пустой образ не сохранить');
      return null;
    }
    const existing = looks.find(l => selectionKey(l.selection) === key);
    const look: Look = existing
      ? { ...existing, renders: { ...existing.renders, ...rendersFor(key) }, ...extra }
      : { id: newId(), name: `Образ ${String(looks.length + 1).padStart(2, '0')}`, selection, renders: rendersFor(key), favorite: false, createdAt: Date.now(), ...extra };
    setLooks(l => [look, ...l.filter(x => x.id !== look.id)]);
    setOpenLook(look.id);
    void store.saveLook(look);
    // Обложка — снимок с модели. Он готовится мгновение, поэтому добавляется следом.
    if (stage === 'model' && avatar.current) {
      avatar.current.captureOutfit(new AbortController().signal).then(cover => {
        if (!cover) return;
        setLooks(l => l.map(x => {
          if (x.id !== look.id) return x;
          const next = { ...x, cover };
          void store.saveLook(next);
          return next;
        }));
      }, () => {});
    }
    return { look, existed: Boolean(existing) };
  };

  const wearToday = () => {
    if (!chosen.length) return say('Сначала собери образ');
    const day = today();
    const mark = <T extends { worn?: number[] }>(x: T): T => ({ ...x, worn: x.worn?.includes(day) ? x.worn : [...(x.worn ?? []), day] });
    chosen.forEach(i => updateItem(mark(i)));
    const existing = looks.find(l => selectionKey(l.selection) === key);
    saveLook({ worn: mark(existing ?? { worn: [] }).worn });
    say('Записал: сегодня в этом');
  };

  const showLook = (look: Look) => {
    setHistory(h => [...h.slice(-40), selection]);
    setSelection(look.selection);
    setOpenLook(look.id);
    const k = selectionKey(look.selection);
    setRenders(m => {
      const next = new Map(m);
      ANGLES.forEach(a => look.renders[a.id] && next.set(`${k}|${a.id}`, look.renders[a.id]!));
      return next;
    });
    setStage(look.renders.front ? 'me' : 'model');
    go('wardrobe');
  };
  const patchLook = (look: Look) => {
    setLooks(l => l.map(x => (x.id === look.id ? look : x)));
    void store.saveLook(look);
  };

  const poster = async () => {
    if (!chosen.length) return say('Сначала собери образ');
    try {
      await document.fonts?.ready;
      const shot = current ?? (stage === 'model' ? await avatar.current?.captureOutfit(new AbortController().signal) : null) ?? undefined;
      const blob = await makePoster({ title: lookName ?? 'Мой образ', items: chosen, render: shot, onMe: Boolean(current), accent: ACCENT });
      setOpen({ kind: 'poster', blob });
    } catch {
      say('Постер не получился');
    }
  };

  const savePhotos = (next: MePhoto[]) => {
    setPhotos(next);
    void store.saveMe(next);
    setRenders(new Map());
  };

  return (
    <div className="od" data-view={view}>
      <header className="od-bar">
        <div className="od-bar__pill">
          <a className="od-logo" href="#" onClick={e => (e.preventDefault(), go('wardrobe'))} aria-label="Одежда, на главную">
            <span className="od-logo__blob" aria-hidden="true" />
            <span>.одежда</span>
          </a>
          <nav className="od-nav" aria-label="Разделы">
            {VIEWS.map(v => (
              <button key={v.id} className={view === v.id ? 'is-on' : ''} onClick={() => go(v.id)} aria-current={view === v.id ? 'page' : undefined}>
                <Roll text={v.label} />
                {v.id === 'looks' && looks.length > 0 && <sup>{looks.length}</sup>}
              </button>
            ))}
          </nav>
        </div>
        <div className="od-bar__side">
          <button className="od-round" onClick={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))} aria-label={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}>
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button className="od-round od-round--me" onClick={() => go('me')} aria-label="Мои фото">
            {photos[0] ? <img src={pictureUrl(photos[0].blob)} alt="" /> : <span className="od-ghost-face" aria-hidden="true" />}
          </button>
        </div>
      </header>

      {view === 'wardrobe' && (
        <>
          <nav className="od-cats" aria-label="Категории">
            {([['all', 'Всё'], ...SLOTS.map(s => [s.id, s.label]), ['fav', 'Избранное']] as [Cat, string][]).map(([id, label]) => {
              const n = id === 'all' ? items.length : id === 'fav' ? items.filter(i => i.favorite).length : items.filter(i => i.slot === id).length;
              return (
                <button key={id} className={cat === id ? 'is-on' : ''} onClick={() => setCat(id)}>
                  {id === 'fav' && <Star size={18} fill={cat === id ? 'currentColor' : 'none'} />}
                  {label}
                  {n > 0 && <sup>{n}</sup>}
                </button>
              );
            })}
          </nav>
          <div className="od-tools">
            <label className="od-search">
              <Search size={17} />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="поиск" aria-label="Поиск по вещам" />
              {query && <button onClick={() => setQuery('')} aria-label="Очистить поиск"><X size={14} /></button>}
            </label>
            <div className="od-seg od-seg--sm" role="radiogroup" aria-label="Сортировка">
              {([['new', 'новые'], ['often', 'часто ношу'], ['stale', 'давно не носил']] as [Sort, string][]).map(([id, l]) => (
                <button key={id} role="radio" aria-checked={sort === id} className={sort === id ? 'is-on' : ''} onClick={() => setSort(id)}>{l}</button>
              ))}
            </div>
          </div>

          <main className="od-split">
            <section className="od-stage" aria-label="Образ">
              <div className="od-stage__frame">
                <div className="od-stage__top">
                  <span className="od-tag od-tag--solid">{lookName ?? 'новый образ'} · {chosen.length} {plural(chosen.length, 'вещь', 'вещи', 'вещей')}</span>
                  <div className="od-stage__quick">
                    <button className="od-round" onClick={shuffle} aria-label="Случайный образ (R)" title="Случайный образ · R"><Shuffle size={16} /></button>
                    <button className="od-round" onClick={undo} disabled={!history.length} aria-label="Назад (Cmd+Z)" title="Назад · ⌘Z"><Undo2 size={16} /></button>
                    <button className="od-round" onClick={() => change({})} disabled={!chosen.length} aria-label="Снять всё" title="Снять всё"><RotateCcw size={16} /></button>
                  </div>
                </div>

                <div className="od-stage__canvas">
                  {stage === 'model' ? (
                    <Suspense fallback={<p className="od-model__wait">Модель выходит…</p>}>
                      <ModelStage items={chosen} model={model} captureRef={avatar} />
                    </Suspense>
                  ) : stage === 'board' ? (
                    <Board items={items} selection={selection} />
                  ) : render.status === 'working' ? (
                    <div className="od-gen">
                      <div className="od-gen__scan" />
                      <p className="od-h2">СОБИРАЮ ОБРАЗ</p>
                      <div className="od-progress"><span style={{ width: `${Math.round(render.progress * 100)}%` }} /></div>
                      <button className="od-chip" onClick={() => {
                        abort.current?.abort();
                        setRender({ status: 'idle' });
                      }}>отменить</button>
                    </div>
                  ) : render.status === 'error' ? (
                    <div className="od-empty">
                      <p className="od-h2">НЕ ВЫШЛО</p>
                      <p className="od-muted">{render.message}</p>
                      <button className="od-btn" onClick={() => tryOn()}>Ещё раз</button>
                    </div>
                  ) : current ? (
                    <img key={`${key}|${angle}`} className="od-render" src={pictureUrl(current)} alt={`Образ, ${ANGLES.find(a => a.id === angle)?.label}`} />
                  ) : (
                    <div className="od-empty">
                      {photos[0] ? <img className="od-empty__me" src={pictureUrl(meFor(angle) ?? undefined)} alt="" /> : <span className="od-ghost-face od-ghost-face--big" aria-hidden="true" />}
                      <p className="od-h2">{!photos.length ? 'НУЖНО ТВОЁ ФОТО' : canGenerate ? 'ГОТОВ К ПРИМЕРКЕ' : 'ФОТО НА МЕСТЕ'}</p>
                      <p className="od-muted">{canGenerate ? 'Жми «Примерить на мне» — нарисую тебя в этих вещах' : 'Тебя в этих вещах рисует FLUX на Маке. Пока модель не установлена, смотри образ на модели.'}</p>
                      {!photos.length && <button className="od-btn" onClick={() => go('me')}>Добавить фото</button>}
                    </div>
                  )}
                </div>

                {stage === 'model' && (
                  <div className="od-people od-seg od-seg--sm" role="radiogroup" aria-label="Кто примеряет">
                    {MODELS.map(([id, label]) => (
                      <button key={id} role="radio" aria-checked={model === id} className={model === id ? 'is-on' : ''} onClick={() => {
                        setModel(id);
                        safe(() => localStorage.setItem('od-model', id), undefined);
                      }}>{label}</button>
                    ))}
                  </div>
                )}

                <div className="od-widget">
                  <div className="od-seg od-seg--sm" role="tablist" aria-label="Вид">
                    <button role="tab" aria-selected={stage === 'model'} className={stage === 'model' ? 'is-on' : ''} onClick={() => setStage('model')}>модель</button>
                    <button role="tab" aria-selected={stage === 'board'} className={stage === 'board' ? 'is-on' : ''} onClick={() => setStage('board')}>вещи</button>
                    <button role="tab" aria-selected={stage === 'me'} className={stage === 'me' ? 'is-on' : ''} onClick={() => setStage('me')}>на мне</button>
                  </div>
                  {stage === 'me' && canGenerate && (
                    <div className="od-seg od-seg--sm" role="tablist" aria-label="Ракурс">
                      {ANGLES.map(a => (
                        <button key={a.id} role="tab" aria-selected={angle === a.id} className={angle === a.id ? 'is-on' : ''} onClick={() => (renders.get(`${key}|${a.id}`) ? setAngle(a.id) : tryOn(a.id))}>
                          {a.label.toLowerCase()}
                          {renders.get(`${key}|${a.id}`) && <i className="od-dot" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="od-outfit" aria-label="Состав образа">
                {SLOTS.map(s => {
                  const item = items.find(i => i.id === selection[s.id]);
                  return (
                    <button key={s.id} className={`od-outfit__slot${cat === s.id ? ' is-on' : ''}${item ? ' is-filled' : ''}`} onClick={() => setCat(s.id)} title={item?.name ?? s.label}>
                      {item ? <img src={pictureUrl(item.picture)} alt="" /> : <Plus size={14} />}
                      <span>{s.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="od-actions">
                {canGenerate && (
                  <button className="od-btn od-btn--accent od-btn--big" onClick={() => tryOn()} disabled={render.status === 'working'}>
                    <Sparkles size={18} /> {current ? 'Пересобрать' : 'Примерить на мне'}
                  </button>
                )}
                <button className={canGenerate ? 'od-btn od-btn--line' : 'od-btn od-btn--accent od-btn--big'} onClick={() => {
                  const r = saveLook();
                  if (r) say(r.existed ? 'Образ обновлён' : `${r.look.name} сохранён`);
                }}>{canGenerate ? 'Сохранить' : <><Heart size={18} /> Сохранить образ</>}</button>
                <button className="od-round" onClick={wearToday} aria-label="Надел сегодня" title="Надел сегодня"><CalendarCheck size={17} /></button>
                <button className="od-round" onClick={poster} aria-label="Постер для сторис" title="Постер для сторис"><ImageIcon size={17} /></button>
              </div>
            </section>

            <section className="od-shelf" aria-label="Шкаф">
              {loaded === 'loading' ? (
                <div className="od-grid">{Array.from({ length: 8 }, (_, i) => <div key={i} className="od-cell od-cell--ghost" />)}</div>
              ) : (
                <div className="od-grid">
                  <AddCell onClick={() => setOpen({ kind: 'add', files: [] })} />
                  {shelf.map((item, i) => (
                    <ItemCell key={item.id} index={i} item={item} worn={selection[item.slot] === item.id} onToggle={() => toggle(item)} onFavorite={() => updateItem({ ...item, favorite: !item.favorite })} onRemove={() => deleteItem(item)} />
                  ))}
                  {!shelf.length && (
                    <div className="od-grid__note">
                      <p className="od-h3">{query ? 'Ничего не нашёл' : cat === 'fav' ? 'В избранном пусто' : 'Здесь пока пусто'}</p>
                      <p className="od-muted">{query ? 'Попробуй другое слово' : cat !== 'all' && cat !== 'fav' ? `Сфоткай ${SLOTS.find(s => s.id === cat)!.one} на себе и кинь фото сюда` : 'Отмечай вещи сердечком'}</p>
                      {!items.some(i => i.demo) && !query && <button className="od-chip" onClick={() => store.restoreDemo().then(store.loadItems).then(setItems)}>вернуть демо-вещи</button>}
                    </div>
                  )}
                </div>
              )}
            </section>
          </main>
        </>
      )}

      {view === 'looks' && (
        <LooksView looks={looks} items={items} onOpen={showLook} onPatch={patchLook} onCompare={pair => setOpen({ kind: 'compare', pair })} onRemove={look => {
          setLooks(l => l.filter(x => x.id !== look.id));
          void store.removeLook(look.id);
          if (openLook === look.id) setOpenLook(null);
          say(`${look.name} удалён`);
        }} />
      )}
      {view === 'me' && <MeView photos={photos} onChange={savePhotos} />}
      {view === 'stats' && <StatsView items={items} looks={looks} onPick={item => {
        go('wardrobe');
        setCat(item.slot);
        change({ ...selection, [item.slot]: item.id });
      }} />}

      <footer className="od-foot">
        <span>.одежда — личный гардероб</span>
        <span>всё хранится на этом устройстве</span>
        <span className="od-foot__keys">R — случайный образ · ⌘Z — назад</span>
      </footer>

      {dragging && <div className="od-dropzone"><p className="od-h1">КИДАЙ</p><p className="od-label">добавлю в шкаф</p></div>}
      {toast && <div className="od-toast" role="status">{toast}</div>}

      {open?.kind === 'add' && <AddItemsSheet initial={open.files} defaultSlot={cat === 'all' || cat === 'fav' ? 'tops' : cat} onClose={() => setOpen(null)} onAdd={addItems} />}
      {open?.kind === 'compare' && <CompareSheet pair={open.pair} items={items} onClose={() => setOpen(null)} />}
      {open?.kind === 'poster' && <PosterSheet poster={open.blob} onClose={() => setOpen(null)} />}
    </div>
  );
}
