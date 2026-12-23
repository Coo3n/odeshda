import { Box, Columns2, Heart, Plus, RotateCcw, Sparkles, Undo2, UserRound } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as store from './closetStore';
import { ANGLES, SLOTS, newId, selectionKey, slotLabel, type Angle, type ClosetItem, type Look, type MePhotos, type Selection, type Slot } from './closetTypes';
import { AddCard, Board, ItemCard, LookThumb, SlotRail, pictureUrl } from './ClosetParts';
import { AddItemsSheet, CompareSheet, MeSheet, imageFiles } from './ClosetSheets';
import { getRenderer } from './lookRenderer';

type View = 'board' | 'me';
type Render = { status: 'idle' } | { status: 'working'; progress: number } | { status: 'error'; message: string };
type Open = { kind: 'add'; files: File[] } | { kind: 'me' } | { kind: 'compare' } | null;

const START: Selection = { tops: 'demo-hoodie', bottoms: 'demo-trouser' };

export function Closet({ onOpen3d }: { onOpen3d?: () => void }) {
  const [items, setItems] = useState<ClosetItem[]>([]);
  const [looks, setLooks] = useState<Look[]>([]);
  const [me, setMe] = useState<MePhotos>({});
  const [loaded, setLoaded] = useState<'loading' | 'ok' | 'failed'>('loading');
  const [selection, setSelection] = useState<Selection>(START);
  const [history, setHistory] = useState<Selection[]>([]);
  const [active, setActive] = useState<Slot>('tops');
  const [favOnly, setFavOnly] = useState(false);
  const [view, setView] = useState<View>('board');
  const [angle, setAngle] = useState<Angle>('front');
  const [renders, setRenders] = useState<Map<string, Blob>>(new Map());
  const [render, setRender] = useState<Render>({ status: 'idle' });
  const [draftOnly, setDraftOnly] = useState(false);
  const [openLook, setOpenLook] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [dragging, setDragging] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    Promise.all([store.loadItems(), store.loadLooks(), store.loadMe()]).then(
      ([i, l, m]) => {
        setItems(i);
        setLooks(l);
        setMe(m);
        setSelection(s => Object.fromEntries(Object.entries(s).filter(([, id]) => i.some(x => x.id === id))));
        setLoaded('ok');
      },
      () => setLoaded('failed'),
    );
    getRenderer().then(r => setDraftOnly(!r.real));
  }, []);

  const say = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(t => (t === text ? null : t)), 2600);
  };

  const change = useCallback((next: Selection) => {
    setHistory(h => [...h.slice(-30), selection]);
    setSelection(next);
    setOpenLook(null);
  }, [selection]);

  const undo = useCallback(() => {
    setHistory(h => {
      if (!h.length) return h;
      setSelection(h[h.length - 1]);
      return h.slice(0, -1);
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA/.test(target.tagName)) {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo]);

  // Фото можно бросить в любое место экрана.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e) || open) return;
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
      if (files.length && !open) setOpen({ kind: 'add', files });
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
  }, [open]);

  const key = selectionKey(selection);
  const current = renders.get(`${key}|${angle}`);
  const wornCount = SLOTS.filter(s => selection[s.id]).length;
  const shelf = useMemo(() => items.filter(i => i.slot === active && (!favOnly || i.favorite)), [items, active, favOnly]);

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
    setItems(list => [...added, ...list].sort((a, b) => b.createdAt - a.createdAt));
    added.forEach(i => void store.saveItem(i));
    setOpen(null);
    if (added[0]) setActive(added[0].slot);
    say(added.length === 1 ? 'Вещь добавлена' : `Добавлено вещей: ${added.length}`);
  };

  const tryOn = async (at: Angle = angle) => {
    if (!wornCount) return say('Сначала выберите хотя бы одну вещь');
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setView('me');
    setAngle(at);
    setRender({ status: 'working', progress: 0 });
    try {
      const renderer = await getRenderer();
      const chosen = SLOTS.map(s => items.find(i => i.id === selection[s.id])).filter((i): i is ClosetItem => Boolean(i));
      const blob = await renderer.render(
        { me: me[at] ?? me.front ?? null, angle: at, items: chosen.map(i => ({ slot: i.slot, name: i.name, picture: i.picture, kind: i.kind })) },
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

  const saveLook = () => {
    if (!wornCount) return say('Пустой образ не сохранить');
    const existing = looks.find(l => selectionKey(l.selection) === key);
    const own: Look['renders'] = {};
    ANGLES.forEach(a => {
      const blob = renders.get(`${key}|${a.id}`);
      if (blob) own[a.id] = blob;
    });
    const look: Look = existing
      ? { ...existing, renders: { ...existing.renders, ...own } }
      : { id: newId(), name: `Образ №${looks.length + 1}`, selection, renders: own, favorite: false, createdAt: Date.now() };
    setLooks(l => [look, ...l.filter(x => x.id !== look.id)]);
    setOpenLook(look.id);
    void store.saveLook(look);
    say(existing ? 'Образ обновлён' : `${look.name} сохранён`);
  };

  const showLook = (look: Look) => {
    change(look.selection);
    setOpenLook(look.id);
    const k = selectionKey(look.selection);
    setRenders(m => {
      const next = new Map(m);
      ANGLES.forEach(a => look.renders[a.id] && next.set(`${k}|${a.id}`, look.renders[a.id]!));
      return next;
    });
    setView(look.renders.front ? 'me' : 'board');
  };

  const patchLook = (look: Look) => {
    setLooks(l => l.map(x => (x.id === look.id ? look : x)));
    void store.saveLook(look);
  };

  const title = looks.find(l => l.id === openLook)?.name ?? 'Новый образ';
  const shelfEmpty = loaded === 'ok' && !items.some(i => i.slot === active);

  return (
    <div className="od-app">
      <header className="od-top">
        <a className="od-logo" href="#" aria-label="Одежда">
          Одежда<span>®</span>
        </a>
        <p className="od-top__tag od-kicker">личный гардероб · локально</p>
        <div className="od-top__actions">
          {onOpen3d && (
            <button className="od-ghost" onClick={onOpen3d}>
              <Box size={16} /> 3D-примерка
            </button>
          )}
          <button className="od-ghost od-ghost--me" onClick={() => setOpen({ kind: 'me' })}>
            {me.front ? <img src={pictureUrl(me.front)} alt="" /> : <UserRound size={16} />}
            Мои фото
          </button>
          <button className="od-btn" onClick={() => setOpen({ kind: 'add', files: [] })}>
            <Plus size={16} /> Добавить вещи
          </button>
        </div>
      </header>

      <main className="od-main">
        <aside className="od-side">
          <SlotRail items={items} selection={selection} active={active} onPick={setActive} />
          <div className="od-side__tools">
            <button className="od-ghost" onClick={undo} disabled={!history.length}>
              <Undo2 size={15} /> Назад
            </button>
            <button className="od-ghost" onClick={() => change({})} disabled={!wornCount}>
              <RotateCcw size={15} /> Снять всё
            </button>
          </div>
        </aside>

        <section className="od-stage" aria-label="Образ">
          <div className="od-stage__head">
            <div>
              <p className="od-kicker">{wornCount ? `${wornCount} ${wornCount === 1 ? 'вещь' : wornCount < 5 ? 'вещи' : 'вещей'}` : 'образ'}</p>
              <h1 className="od-display">{title}</h1>
            </div>
            <div className="od-seg" role="tablist" aria-label="Вид">
              <button role="tab" aria-selected={view === 'board'} className={view === 'board' ? 'is-on' : ''} onClick={() => setView('board')}>
                Раскладка
              </button>
              <button role="tab" aria-selected={view === 'me'} className={view === 'me' ? 'is-on' : ''} onClick={() => setView('me')}>
                На мне
              </button>
            </div>
          </div>

          <div className="od-stage__canvas">
            {view === 'board' ? (
              <Board items={items} selection={selection} />
            ) : current && render.status !== 'working' ? (
              <img key={`${key}|${angle}`} className="od-render" src={pictureUrl(current)} alt={`${title}, ${ANGLES.find(a => a.id === angle)?.label}`} />
            ) : render.status === 'working' ? (
              <div className="od-generating">
                <div className="od-generating__glow" />
                <p className="od-display od-display--sm">Собираем образ</p>
                <div className="od-progress">
                  <span style={{ width: `${Math.round(render.progress * 100)}%` }} />
                </div>
                <button className="od-ghost" onClick={() => {
                  abort.current?.abort();
                  setRender({ status: 'idle' });
                }}>
                  Отменить
                </button>
              </div>
            ) : render.status === 'error' ? (
              <div className="od-stage__empty">
                <p className="od-display od-display--sm">Не вышло</p>
                <p className="od-muted">{render.message}</p>
                <button className="od-btn" onClick={() => tryOn()}>Попробовать ещё</button>
              </div>
            ) : (
              <div className="od-stage__empty">
                {me.front ? <img className="od-stage__me" src={pictureUrl(me.front)} alt="" /> : <UserRound size={42} strokeWidth={1.2} />}
                <p className="od-display od-display--sm">{me.front ? 'Готово к примерке' : 'Добавьте своё фото'}</p>
                <p className="od-muted">{me.front ? 'Нажмите «Примерить на мне», чтобы увидеть образ на себе' : 'Без фото покажем раскладку вещей. С фото — вас в этих вещах.'}</p>
                {!me.front && (
                  <button className="od-ghost" onClick={() => setOpen({ kind: 'me' })}>
                    <UserRound size={15} /> Мои фото
                  </button>
                )}
              </div>
            )}
            {view === 'me' && (
              <div className="od-angles" role="tablist" aria-label="Ракурс">
                {ANGLES.map(a => (
                  <button key={a.id} role="tab" aria-selected={angle === a.id} className={angle === a.id ? 'is-on' : ''} onClick={() => (renders.get(`${key}|${a.id}`) ? setAngle(a.id) : tryOn(a.id))}>
                    {a.label}
                    {renders.get(`${key}|${a.id}`) && <i />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="od-stage__foot">
            <button className="od-btn od-btn--hero" onClick={() => tryOn()} disabled={render.status === 'working'}>
              <Sparkles size={17} /> {current ? 'Пересобрать' : 'Примерить на мне'}
            </button>
            <button className="od-ghost" onClick={saveLook}>
              <Heart size={15} /> Сохранить образ
            </button>
          </div>
          {draftOnly && view === 'me' && <p className="od-note">Черновик: настоящая генерация включится, когда локальный сервер начнёт её поддерживать</p>}
        </section>

        <section className="od-shelf" aria-label="Шкаф">
          <div className="od-shelf__head">
            <h2 className="od-display od-display--md">{slotLabel(active)}</h2>
            <div className="od-pills">
              <button className={`od-pill${!favOnly ? ' is-on' : ''}`} onClick={() => setFavOnly(false)}>Все</button>
              <button className={`od-pill${favOnly ? ' is-on' : ''}`} onClick={() => setFavOnly(true)}>
                <Heart size={12} /> Избранное
              </button>
            </div>
          </div>
          <div className="od-chips-mobile">
            {SLOTS.map(s => (
              <button key={s.id} className={`od-pill${active === s.id ? ' is-on' : ''}`} onClick={() => setActive(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
          {loaded === 'loading' ? (
            <div className="od-grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="od-card od-card--ghost" />)}</div>
          ) : loaded === 'failed' ? (
            <div className="od-shelf__empty">
              <p className="od-display od-display--sm">Шкаф не открылся</p>
              <p className="od-muted">Браузер не дал доступ к локальному хранилищу. Проверьте, что сайт открыт не в режиме инкогнито.</p>
            </div>
          ) : shelfEmpty ? (
            <div className="od-shelf__empty">
              <p className="od-display od-display--sm">Здесь пока пусто</p>
              <p className="od-muted">Сфотографируйте {SLOTS.find(s => s.id === active)!.one.toLowerCase()} на себе и перетащите фото сюда</p>
              <button className="od-btn" onClick={() => setOpen({ kind: 'add', files: [] })}><Plus size={16} /> Добавить</button>
              {!items.some(i => i.demo) && <button className="od-ghost" onClick={() => store.restoreDemo().then(store.loadItems).then(setItems)}>Вернуть демо-вещи</button>}
            </div>
          ) : (
            <div className="od-grid">
              <AddCard onClick={() => setOpen({ kind: 'add', files: [] })} />
              {shelf.map(item => (
                <ItemCard key={item.id} item={item} worn={selection[item.slot] === item.id} onToggle={() => toggle(item)} onFavorite={() => updateItem({ ...item, favorite: !item.favorite })} onRemove={() => deleteItem(item)} />
              ))}
              {favOnly && !shelf.length && <p className="od-muted od-grid__note">В избранном этой категории пусто</p>}
            </div>
          )}
        </section>
      </main>

      <footer className="od-looksbar">
        <div className="od-looksbar__head">
          <p className="od-kicker">Образы · {looks.length}</p>
          <button className="od-ghost" onClick={() => setOpen({ kind: 'compare' })} disabled={looks.length < 2}>
            <Columns2 size={15} /> Сравнить
          </button>
        </div>
        <div className="od-looks">
          {looks.length ? (
            [...looks].sort((a, b) => Number(b.favorite) - Number(a.favorite)).map(look => (
              <LookThumb key={look.id} look={look} items={items} active={look.id === openLook} picked={false} onOpen={() => showLook(look)} onFavorite={() => patchLook({ ...look, favorite: !look.favorite })} onRemove={() => {
                setLooks(l => l.filter(x => x.id !== look.id));
                void store.removeLook(look.id);
                if (openLook === look.id) setOpenLook(null);
              }} />
            ))
          ) : (
            <p className="od-muted">Соберите образ и нажмите «Сохранить образ» — он появится здесь</p>
          )}
        </div>
      </footer>

      {dragging && (
        <div className="od-dropzone">
          <p className="od-display">Отпустите — добавим в шкаф</p>
        </div>
      )}
      {toast && <div className="od-toast" role="status">{toast}</div>}

      {open?.kind === 'add' && <AddItemsSheet initial={open.files} defaultSlot={active} onClose={() => setOpen(null)} onAdd={addItems} />}
      {open?.kind === 'me' && (
        <MeSheet me={me} onClose={() => setOpen(null)} onSave={next => {
          setMe(next);
          void store.saveMe(next);
          setRenders(new Map());
          setOpen(null);
          say('Фото сохранены');
        }} />
      )}
      {open?.kind === 'compare' && <CompareSheet looks={looks} items={items} onClose={() => setOpen(null)} />}
    </div>
  );
}
