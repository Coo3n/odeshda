import { Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SLOTS, newId, type ClosetItem, type Look, type Slot } from './closetTypes';
import type { Piece } from './photo';
import { SHAPES } from './photo/shapes';
import type { Shape } from './photo/texture';
import { LookCover, Sheet, lookParts, pictureUrl } from './ClosetParts';

interface Draft {
  id: string;
  file: File;
  name: string;
  slot: Slot;
  status: 'reading' | 'ready' | 'missed';
  piece?: Piece;
  shape?: Shape;
}

const EXTRA: { slot: Slot; label: string }[] = [
  { slot: 'shoes', label: 'обувь' },
  { slot: 'accessories', label: 'аксессуар' },
];

const nameOf = (file: File, shape?: Shape) => {
  const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const label = SHAPES.find(s => s.id === shape)?.label ?? 'вещь';
  // Имена вроде IMG_1234 ни о чём не говорят, лучше назвать по типу вещи.
  const title = /\d{3,}|^(img|dsc|photo|image|screenshot|снимок|фото)/i.test(base) || !base ? label : base.slice(0, 40);
  return title[0].toUpperCase() + title.slice(1);
};

export const imageFiles = (list: FileList | File[] | null) => Array.from(list ?? []).filter(f => f.type.startsWith('image/'));

export function AddItemsSheet({ initial, defaultSlot, onClose, onAdd }: { initial: File[]; defaultSlot: Slot; onClose: () => void; onAdd: (items: ClosetItem[]) => void }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [over, setOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const queue = useRef(Promise.resolve());
  const started = useRef(false);

  const add = (files: File[]) => {
    for (const file of files) {
      const id = newId();
      const own = defaultSlot === 'shoes' || defaultSlot === 'accessories';
      setDrafts(d => [...d, { id, file, name: nameOf(file), slot: defaultSlot, status: own ? 'ready' : 'reading' }]);
      if (own) continue;
      // Фото разбираются по одному: так браузеру хватает памяти на большую пачку.
      queue.current = queue.current.then(async () => {
        const pieces = await import('./photo').then(m => m.readPhoto(file, defaultSlot)).catch(error => {
          console.warn('Не удалось разобрать фото', error);
          return [];
        });
        setDrafts(d => d.flatMap(x => {
          if (x.id !== id) return [x];
          if (!pieces.length) return [{ ...x, status: 'missed' as const }];
          return pieces.map((piece, i) => ({
            ...x, id: i ? `${id}-${i}` : id, status: 'ready' as const, piece, shape: piece.shape, slot: piece.slot,
            name: nameOf(file, piece.shape) === nameOf(file) && pieces.length > 1 ? `${nameOf(file)} ${i + 1}` : nameOf(file, piece.shape),
          }));
        }));
      });
    }
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    add(initial);
    // Фото из перетаскивания приходят один раз, при открытии окна.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const patch = (id: string, change: Partial<Draft>) => setDrafts(d => d.map(x => (x.id === id ? { ...x, ...change } : x)));
  const reading = drafts.some(d => d.status === 'reading');

  const save = async () => {
    setSaving(true);
    const now = Date.now();
    const items = await Promise.all(drafts.map(async (d, i): Promise<ClosetItem> => {
      const texture = d.piece && d.shape ? await d.piece.texture(d.shape).catch(() => undefined) : undefined;
      return {
        id: d.id, name: d.name.trim() || `Вещь ${i + 1}`, slot: d.slot, kind: d.piece?.kind ?? 'worn',
        picture: d.shape && d.piece ? d.piece.cutout : d.file, original: d.file, shape: texture && d.shape, texture, examined: true,
        favorite: false, createdAt: now + i,
      };
    }));
    onAdd(items);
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
          {!drafts.length && <p className="od-muted">Человек в полный рост или одна вещь на ровном фоне. Верх и низ вырежу сам и сделаю 3D.</p>}
        </div>
        <input ref={input} type="file" accept="image/*" multiple hidden onClick={e => e.stopPropagation()} onChange={e => {
          add(imageFiles(e.target.files));
          e.target.value = '';
        }} />
      </div>

      <ul className="od-drafts">
        {drafts.map(d => (
          <li key={d.id} className={`od-draft${d.status === 'reading' ? ' is-reading' : ''}`}>
            <img className={d.shape ? 'is-cut' : ''} src={pictureUrl(d.shape && d.piece ? d.piece.cutout : d.file)} alt="" />
            {d.status === 'reading' ? (
              <p className="od-draft__wait">Вырезаю вещи из фото…</p>
            ) : (
              <div className="od-draft__fields">
                <input className="od-input" value={d.name} onChange={e => patch(d.id, { name: e.target.value })} aria-label="Название" />
                {d.status === 'missed' && <p className="od-muted">Не смог отделить вещь от фона. Добавлю фото как есть, без 3D. Лучше сними на ровном фоне.</p>}
                <div className="od-chips">
                  {d.piece
                    ? SHAPES.filter(s => (s.slot === 'bottoms') === (d.piece!.slot === 'bottoms')).map(s => (
                        <button key={s.id} className={`od-chip${d.shape === s.id ? ' is-on' : ''}`} onClick={() => patch(d.id, { shape: s.id, slot: s.slot })}>{s.label}</button>
                      ))
                    : SLOTS.slice(0, 3).map(s => (
                        <button key={s.id} className={`od-chip${d.slot === s.id ? ' is-on' : ''}`} onClick={() => patch(d.id, { slot: s.id })}>{s.label.toLowerCase()}</button>
                      ))}
                  {EXTRA.map(s => (
                    <button key={s.slot} className={`od-chip${d.slot === s.slot ? ' is-on' : ''}`} onClick={() => patch(d.id, { slot: s.slot, shape: undefined })}>{s.label}</button>
                  ))}
                </div>
              </div>
            )}
            <button className="od-mini" onClick={() => setDrafts(x => x.filter(y => y.id !== d.id))} aria-label="Убрать">✕</button>
          </li>
        ))}
      </ul>

      <footer className="od-sheet__foot">
        <span className="od-muted">Фото остаются на этом компьютере</span>
        <button className="od-btn" disabled={!drafts.length || reading || saving} onClick={() => void save()}>
          {reading ? 'Вырезаю…' : saving ? 'Шью 3D…' : drafts.length ? `Добавить ${drafts.length}` : 'Добавить'}
        </button>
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
