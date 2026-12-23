import { ImagePlus, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { ANGLES, SLOTS, newId, type ClosetItem, type Look, type MePhotos, type PhotoKind, type Slot, type Angle } from './closetTypes';
import { LookThumb, Sheet, pictureUrl } from './ClosetParts';

interface Draft {
  id: string;
  file: File;
  name: string;
  slot: Slot;
  kind: PhotoKind;
}

const guessName = (file: File, index: number) => {
  const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return /^(img|dsc|photo|image|\d)/i.test(base) || !base ? `Вещь ${index + 1}` : base.slice(0, 40);
};

export const imageFiles = (list: FileList | File[] | null) => Array.from(list ?? []).filter(f => f.type.startsWith('image/'));

export function AddItemsSheet({ initial, defaultSlot, onClose, onAdd }: { initial: File[]; defaultSlot: Slot; onClose: () => void; onAdd: (items: ClosetItem[]) => void }) {
  const toDrafts = (files: File[], offset: number) => files.map((file, i) => ({ id: newId(), file, name: guessName(file, offset + i), slot: defaultSlot, kind: 'worn' as PhotoKind }));
  const [drafts, setDrafts] = useState<Draft[]>(() => toDrafts(initial, 0));
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const add = (files: File[]) => setDrafts(d => [...d, ...toDrafts(files, d.length)]);
  const patch = (id: string, change: Partial<Draft>) => setDrafts(d => d.map(x => (x.id === id ? { ...x, ...change } : x)));
  const setAll = (change: Partial<Draft>) => setDrafts(d => d.map(x => ({ ...x, ...change })));

  const save = () => {
    const now = Date.now();
    onAdd(drafts.map((d, i) => ({ id: d.id, name: d.name.trim() || `Вещь ${i + 1}`, slot: d.slot, kind: d.kind, picture: d.file, favorite: false, createdAt: now + i })));
  };

  return (
    <Sheet title="Новые вещи" kicker="Добавление" onClose={onClose} wide>
      <div
        className={`od-drop${over ? ' is-over' : ''}${drafts.length ? ' od-drop--compact' : ''}`}
        onDragOver={e => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={e => {
          e.preventDefault();
          e.stopPropagation();
          setOver(false);
          add(imageFiles(e.dataTransfer.files));
        }}
        onClick={() => input.current?.click()}
        role="button"
        tabIndex={0}
      >
        <Upload size={drafts.length ? 18 : 28} />
        <div>
          <p className="od-drop__title">{drafts.length ? 'Добавить ещё фото' : 'Перетащите фото или выберите файлы'}</p>
          {!drafts.length && <p className="od-muted">Можно сразу много. Лучше всего — вы в этой вещи в полный рост, на ровном фоне.</p>}
        </div>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => add(imageFiles(e.target.files))} />
      </div>

      {drafts.length > 1 && (
        <div className="od-bulk">
          <span className="od-kicker">Всем сразу</span>
          {SLOTS.map(s => (
            <button key={s.id} className="od-pill od-pill--sm" onClick={() => setAll({ slot: s.id })}>
              {s.label}
            </button>
          ))}
        </div>
      )}

      <ul className="od-drafts">
        {drafts.map(d => (
          <li key={d.id} className="od-draft">
            <img src={pictureUrl(d.file)} alt="" />
            <div className="od-draft__fields">
              <input className="od-input" value={d.name} onChange={e => patch(d.id, { name: e.target.value })} aria-label="Название" />
              <div className="od-pills">
                {SLOTS.map(s => (
                  <button key={s.id} className={`od-pill od-pill--sm${d.slot === s.id ? ' is-on' : ''}`} onClick={() => patch(d.id, { slot: s.id })}>
                    {s.label}
                  </button>
                ))}
              </div>
              <div className="od-seg" role="radiogroup" aria-label="Что на фото">
                <button role="radio" aria-checked={d.kind === 'worn'} className={d.kind === 'worn' ? 'is-on' : ''} onClick={() => patch(d.id, { kind: 'worn' })}>
                  На мне
                </button>
                <button role="radio" aria-checked={d.kind === 'flat'} className={d.kind === 'flat' ? 'is-on' : ''} onClick={() => patch(d.id, { kind: 'flat' })}>
                  Только вещь
                </button>
              </div>
            </div>
            <button className="od-chipbtn" onClick={() => setDrafts(x => x.filter(y => y.id !== d.id))} aria-label="Убрать фото">
              ✕
            </button>
          </li>
        ))}
      </ul>

      <footer className="od-sheet__foot">
        <span className="od-muted">Фото остаются на этом компьютере</span>
        <button className="od-btn" disabled={!drafts.length} onClick={save}>
          {drafts.length ? `Добавить ${drafts.length}` : 'Добавить'}
        </button>
      </footer>
    </Sheet>
  );
}

export function MeSheet({ me, onClose, onSave }: { me: MePhotos; onClose: () => void; onSave: (me: MePhotos) => void }) {
  const [photos, setPhotos] = useState<MePhotos>(me);
  const pick = (angle: Angle, files: File[]) => files[0] && setPhotos(p => ({ ...p, [angle]: files[0] }));
  return (
    <Sheet title="Мои фото" kicker="Ваша внешность" onClose={onClose} wide>
      <p className="od-muted od-lead">По этим фото образ рисуется на вас. Снимите себя в полный рост в простой облегающей одежде, ступни в кадре, руки чуть в стороны.</p>
      <div className="od-me">
        {ANGLES.map(a => (
          <label
            key={a.id}
            className={`od-me__slot${photos[a.id] ? ' is-filled' : ''}`}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              e.stopPropagation();
              pick(a.id, imageFiles(e.dataTransfer.files));
            }}
          >
            {photos[a.id] ? <img src={pictureUrl(photos[a.id])} alt="" /> : <ImagePlus size={24} />}
            <span className="od-me__label">{a.label}</span>
            {a.id === 'front' && !photos.front && <span className="od-me__need">обязательно</span>}
            <input type="file" accept="image/*" hidden onChange={e => pick(a.id, imageFiles(e.target.files))} />
          </label>
        ))}
      </div>
      <footer className="od-sheet__foot">
        <span className="od-muted">Боковое и заднее фото нужны для поворота образа</span>
        <button className="od-btn" onClick={() => onSave(photos)}>
          Сохранить
        </button>
      </footer>
    </Sheet>
  );
}

export function CompareSheet({ looks, items, onClose }: { looks: Look[]; items: ClosetItem[]; onClose: () => void }) {
  const [picked, setPicked] = useState<string[]>(() => looks.slice(0, 2).map(l => l.id));
  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p.slice(-1), id]));
  const pair = picked.map(id => looks.find(l => l.id === id)).filter((l): l is Look => Boolean(l));
  return (
    <Sheet title="Сравнить образы" kicker="Два рядом" onClose={onClose} wide>
      {looks.length < 2 ? (
        <p className="od-muted">Сохраните хотя бы два образа, чтобы сравнить их.</p>
      ) : (
        <>
          <div className="od-compare">
            {pair.map((look, i) => {
              const cover = look.renders.front;
              return (
                <figure key={look.id} className="od-compare__side">
                  <span className="od-kicker">{i === 0 ? 'А' : 'Б'}</span>
                  {cover ? (
                    <img src={pictureUrl(cover)} alt="" />
                  ) : (
                    <div className="od-compare__flat">
                      {SLOTS.map(s => items.find(x => x.id === look.selection[s.id])).filter(Boolean).map(x => (
                        <img key={x!.id} src={pictureUrl(x!.picture)} alt="" />
                      ))}
                    </div>
                  )}
                  <figcaption>
                    <strong>{look.name}</strong>
                    <span className="od-muted">
                      {SLOTS.map(s => items.find(x => x.id === look.selection[s.id])?.name).filter(Boolean).join(' · ')}
                    </span>
                  </figcaption>
                </figure>
              );
            })}
          </div>
          <p className="od-kicker">Выберите два</p>
          <div className="od-looks od-looks--pick">
            {looks.map(l => (
              <LookThumb key={l.id} look={l} items={items} active={false} picked={picked.includes(l.id)} onOpen={() => {}} onFavorite={() => {}} onRemove={() => {}} onPick={() => toggle(l.id)} />
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
