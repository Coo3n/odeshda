import { Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { SLOTS, newId, type ClosetItem, type Look, type PhotoKind, type Slot } from './closetTypes';
import { LookCover, Sheet, lookParts, pictureUrl } from './ClosetParts';

interface Draft {
  id: string;
  file: File;
  name: string;
  slot: Slot;
  kind: PhotoKind;
}

const guessName = (file: File, index: number) => {
  const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return /^(img|dsc|photo|image|screenshot|снимок|\d)/i.test(base) || !base ? `Вещь ${index + 1}` : base.slice(0, 40);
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
    <Sheet title="Новые вещи" onClose={onClose} wide>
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
        onKeyDown={e => e.key === 'Enter' && input.current?.click()}
        role="button"
        tabIndex={0}
      >
        <Upload size={drafts.length ? 18 : 30} />
        <div>
          <p className="od-drop__title">{drafts.length ? 'Ещё фото' : 'Кидай фото сюда'}</p>
          {!drafts.length && <p className="od-muted">Можно сразу пачку. Лучше всего — ты в этой вещи в полный рост, на ровном фоне.</p>}
        </div>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => add(imageFiles(e.target.files))} />
      </div>

      {drafts.length > 1 && (
        <div className="od-bulk">
          <span className="od-label">всем сразу</span>
          {SLOTS.map(s => (
            <button key={s.id} className="od-chip" onClick={() => setAll({ slot: s.id })}>{s.label}</button>
          ))}
        </div>
      )}

      <ul className="od-drafts">
        {drafts.map(d => (
          <li key={d.id} className="od-draft">
            <img src={pictureUrl(d.file)} alt="" />
            <div className="od-draft__fields">
              <input className="od-input" value={d.name} onChange={e => patch(d.id, { name: e.target.value })} aria-label="Название" />
              <div className="od-chips">
                {SLOTS.map(s => (
                  <button key={s.id} className={`od-chip${d.slot === s.id ? ' is-on' : ''}`} onClick={() => patch(d.id, { slot: s.id })}>{s.label}</button>
                ))}
              </div>
              <div className="od-seg" role="radiogroup" aria-label="Что на фото">
                <button role="radio" aria-checked={d.kind === 'worn'} className={d.kind === 'worn' ? 'is-on' : ''} onClick={() => patch(d.id, { kind: 'worn' })}>на мне</button>
                <button role="radio" aria-checked={d.kind === 'flat'} className={d.kind === 'flat' ? 'is-on' : ''} onClick={() => patch(d.id, { kind: 'flat' })}>только вещь</button>
              </div>
            </div>
            <button className="od-mini" onClick={() => setDrafts(x => x.filter(y => y.id !== d.id))} aria-label="Убрать фото">✕</button>
          </li>
        ))}
      </ul>

      <footer className="od-sheet__foot">
        <span className="od-muted">Фото остаются на этом компьютере</span>
        <button className="od-btn" disabled={!drafts.length} onClick={save}>{drafts.length ? `Добавить ${drafts.length}` : 'Добавить'}</button>
      </footer>
    </Sheet>
  );
}

export function CompareSheet({ pair, items, onClose }: { pair: Look[]; items: ClosetItem[]; onClose: () => void }) {
  return (
    <Sheet title="Сравнение" onClose={onClose} wide>
      <div className="od-compare">
        {pair.map((look, i) => (
          <figure key={look.id} className="od-compare__side">
            <span className="od-label">{i === 0 ? 'A' : 'B'}</span>
            <div className="od-compare__pic"><LookCover look={look} items={items} /></div>
            <figcaption>
              <strong className="od-h3">{look.name}</strong>
              <span className="od-muted">{lookParts(look, items).map(p => p.name).join(' · ')}</span>
              <span className="od-label">{look.worn?.length ? `надевал ${look.worn.length} р.` : 'ещё не надевал'}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </Sheet>
  );
}

export function PosterSheet({ poster, onClose }: { poster: Blob; onClose: () => void }) {
  const url = pictureUrl(poster);
  return (
    <Sheet title="Постер образа" onClose={onClose}>
      <img className="od-poster" src={url} alt="Постер образа" />
      <footer className="od-sheet__foot">
        <span className="od-muted">Зажми или нажми правой кнопкой, чтобы сохранить</span>
        {/* Внутри чужой страницы браузер не даёт скачивать файлы, поэтому кнопки там нет. */}
        {window.self === window.top && <a className="od-btn" href={url} download="obraz.png">Скачать</a>}
      </footer>
    </Sheet>
  );
}
