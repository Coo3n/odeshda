import { Check, Columns2, Heart, ImagePlus, Trash2, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ANGLES, OCCASIONS, SLOTS, newId, plural, type Angle, type ClosetItem, type Look, type MePhoto, type Occasion } from './closetTypes';
import { LookCover, lookParts, pictureUrl, wearText } from './ClosetParts';
import { imageFiles } from './ClosetSheets';

export function LooksView({ looks, items, onOpen, onPatch, onRemove, onCompare }: {
  looks: Look[];
  items: ClosetItem[];
  onOpen: (look: Look) => void;
  onPatch: (look: Look) => void;
  onRemove: (look: Look) => void;
  onCompare: (pair: Look[]) => void;
}) {
  const [filter, setFilter] = useState<Occasion | 'all' | 'fav'>('all');
  const [picked, setPicked] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const shown = looks.filter(l => (filter === 'all' ? true : filter === 'fav' ? l.favorite : l.occasions?.includes(filter)));
  const pick = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p.slice(-1), id]));

  return (
    <div className="od-page">
      <nav className="od-cats" aria-label="Повод">
        {(['all', 'fav', ...OCCASIONS] as const).map(o => (
          <button key={o} className={filter === o ? 'is-on' : ''} onClick={() => setFilter(o)}>
            {o === 'all' ? 'Все образы' : o === 'fav' ? 'Избранное' : o}
          </button>
        ))}
      </nav>
      {!looks.length ? (
        <div className="od-empty">
          <p className="od-h1">НЕТ ОБРАЗОВ</p>
          <p className="od-muted">Собери образ в гардеробе и нажми «Сохранить»</p>
          <a className="od-btn" href="#">В гардероб</a>
        </div>
      ) : (
        <div className="od-grid od-grid--looks">
          {shown.map((look, i) => (
            <article key={look.id} className={`od-cell od-look${picked.includes(look.id) ? ' is-worn' : ''}`} style={{ ['--d' as string]: `${i * 30}ms` }}>
              <button className="od-cell__hit" onClick={() => onOpen(look)} aria-label={`Открыть ${look.name}`}>
                <span className="od-cell__pic od-cell__pic--tall"><LookCover look={look} items={items} /></span>
                <span className="od-cell__name">{look.name}</span>
                <span className="od-cell__meta">{lookParts(look, items).map(p => p.name).join(' · ') || 'вещи удалены'}</span>
                <span className="od-cell__meta">{wearText(look)}</span>
              </button>
              <span className="od-cell__tags">
                {look.renders.front && <span className="od-tag od-tag--on">на мне</span>}
                {look.occasions?.map(o => <span key={o} className="od-tag">{o}</span>)}
              </span>
              <div className="od-cell__tools">
                <button className={`od-mini${look.favorite ? ' is-on' : ''}`} onClick={() => onPatch({ ...look, favorite: !look.favorite })} aria-label="В избранное"><Heart size={14} fill={look.favorite ? 'currentColor' : 'none'} /></button>
                <button className={`od-mini${picked.includes(look.id) ? ' is-on' : ''}`} onClick={() => pick(look.id)} aria-label="Выбрать для сравнения"><Columns2 size={14} /></button>
                <button className="od-mini" onClick={() => setEditing(editing === look.id ? null : look.id)} aria-label="Повод">#</button>
                <button className="od-mini" onClick={() => onRemove(look)} aria-label="Удалить образ"><Trash2 size={14} /></button>
              </div>
              {editing === look.id && (
                <div className="od-occ">
                  {OCCASIONS.map(o => {
                    const on = look.occasions?.includes(o);
                    return (
                      <button key={o} className={`od-chip${on ? ' is-on' : ''}`} onClick={() => onPatch({ ...look, occasions: on ? look.occasions!.filter(x => x !== o) : [...(look.occasions ?? []), o] })}>
                        {o}
                      </button>
                    );
                  })}
                  <button className="od-chip" onClick={() => setEditing(null)}><X size={12} /></button>
                </div>
              )}
            </article>
          ))}
          {!shown.length && <p className="od-muted od-grid__note">Здесь пока ничего — отметь повод у образа через «#»</p>}
        </div>
      )}
      {picked.length > 0 && (
        <div className="od-float">
          <span className="od-label">выбрано {picked.length} из 2</span>
          <button className="od-btn od-btn--accent" disabled={picked.length < 2} onClick={() => onCompare(picked.map(id => looks.find(l => l.id === id)!).filter(Boolean))}>
            <Columns2 size={16} /> Сравнить
          </button>
          <button className="od-round" onClick={() => setPicked([])} aria-label="Сбросить"><X size={16} /></button>
        </div>
      )}
    </div>
  );
}

export function MeView({ photos, onChange }: { photos: MePhoto[]; onChange: (photos: MePhoto[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const add = (files: File[]) => {
    if (!files.length) return;
    const counts = (a: Angle) => photos.filter(p => p.angle === a).length;
    const next = files.map((blob, i) => {
      const angle: Angle = !counts('front') && i === 0 ? 'front' : !counts('side') && i === 1 ? 'side' : !counts('back') && i === 2 ? 'back' : 'front';
      return { id: newId(), blob, angle, createdAt: Date.now() + i };
    });
    onChange([...photos, ...next]);
  };
  const missing = ANGLES.filter(a => !photos.some(p => p.angle === a.id));

  return (
    <div className="od-page od-me">
      <div className="od-me__intro">
        <p className="od-h1">ЭТО Я</p>
        <p className="od-lead">Скидывай свои фото — по ним образ рисуется прямо на тебе. Чем больше фото, тем точнее фигура и лицо. Полный рост, ступни в кадре, руки чуть в стороны, ровный свет.</p>
        <div className="od-me__checks">
          {ANGLES.map(a => (
            <span key={a.id} className={`od-tag${photos.some(p => p.angle === a.id) ? ' od-tag--on' : ''}`}>
              {photos.some(p => p.angle === a.id) && <Check size={11} />} {a.label.toLowerCase()}
            </span>
          ))}
        </div>
        {missing.length > 0 && photos.length > 0 && <p className="od-muted">Добавь ещё: {missing.map(a => a.label.toLowerCase()).join(', ')} — тогда образ можно крутить.</p>}
      </div>
      <div className="od-grid od-grid--me">
        <button
          className={`od-cell od-cell--add od-cell--tall${over ? ' is-over' : ''}`}
          onClick={() => input.current?.click()}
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
        >
          <span className="od-cell__plus"><ImagePlus size={26} /></span>
          <span className="od-cell__name">Добавить фото</span>
          <span className="od-cell__meta">можно сразу несколько</span>
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => add(imageFiles(e.target.files))} />
        </button>
        {photos.map((photo, i) => (
          <article key={photo.id} className="od-cell od-mephoto" style={{ ['--d' as string]: `${i * 30}ms` }}>
            <span className="od-cell__pic od-cell__pic--tall od-cell__pic--photo"><img src={pictureUrl(photo.blob)} alt="" /></span>
            <div className="od-seg od-seg--sm" role="radiogroup" aria-label="Ракурс">
              {ANGLES.map(a => (
                <button key={a.id} role="radio" aria-checked={photo.angle === a.id} className={photo.angle === a.id ? 'is-on' : ''} onClick={() => onChange(photos.map(p => (p.id === photo.id ? { ...p, angle: a.id } : p)))}>
                  {a.label.toLowerCase()}
                </button>
              ))}
            </div>
            <div className="od-cell__tools">
              <button className="od-mini" onClick={() => onChange(photos.filter(p => p.id !== photo.id))} aria-label="Удалить фото"><Trash2 size={14} /></button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function StatsView({ items, looks, onPick }: { items: ClosetItem[]; looks: Look[]; onPick: (item: ClosetItem) => void }) {
  const month = Date.now() - 30 * 86_400_000;
  const wearsMonth = items.reduce((s, i) => s + (i.worn?.filter(d => d > month).length ?? 0), 0);
  const top = useMemo(() => [...items].filter(i => i.worn?.length).sort((a, b) => b.worn!.length - a.worn!.length).slice(0, 5), [items]);
  const never = items.filter(i => !i.worn?.length);
  const max = Math.max(1, ...SLOTS.map(s => items.filter(i => i.slot === s.id).length));
  const colors = [...new Set(items.flatMap(i => i.colors?.slice(0, 1) ?? []))];
  const figures = [
    { n: items.length, l: plural(items.length, 'вещь', 'вещи', 'вещей') },
    { n: looks.length, l: plural(looks.length, 'образ', 'образа', 'образов') },
    { n: wearsMonth, l: 'носок за 30 дней' },
    { n: never.length, l: 'ни разу не надевал' },
  ];
  return (
    <div className="od-page od-stats">
      <div className="od-figures">
        {figures.map(f => (
          <div key={f.l} className="od-figure"><span className="od-figure__n">{f.n}</span><span className="od-label">{f.l}</span></div>
        ))}
      </div>
      <section className="od-stats__block">
        <h2 className="od-h2">ПО КАТЕГОРИЯМ</h2>
        {SLOTS.map(s => {
          const n = items.filter(i => i.slot === s.id).length;
          return (
            <div key={s.id} className="od-bar-row">
              <span>{s.label}</span>
              <span className="od-bar-row__track"><i style={{ width: `${(n / max) * 100}%` }} /></span>
              <span className="od-mono">{n}</span>
            </div>
          );
        })}
      </section>
      <section className="od-stats__block">
        <h2 className="od-h2">ЧАЩЕ ВСЕГО</h2>
        {top.length ? (
          <ol className="od-rank">
            {top.map(i => (
              <li key={i.id}><button onClick={() => onPick(i)}><img src={pictureUrl(i.picture)} alt="" /><span>{i.name}</span><span className="od-mono">{i.worn!.length}×</span></button></li>
            ))}
          </ol>
        ) : (
          <p className="od-muted">Нажимай «Надел сегодня» в гардеробе — здесь появятся любимые вещи</p>
        )}
      </section>
      <section className="od-stats__block">
        <h2 className="od-h2">ДАВНО ЛЕЖИТ</h2>
        <div className="od-strip">
          {never.slice(0, 12).map(i => (
            <button key={i.id} className="od-strip__item" onClick={() => onPick(i)} title={i.name}><img src={pictureUrl(i.picture)} alt={i.name} /></button>
          ))}
          {!never.length && <p className="od-muted">Ты носишь всё. Красавчик.</p>}
        </div>
      </section>
      <section className="od-stats__block">
        <h2 className="od-h2">ПАЛИТРА ГАРДЕРОБА</h2>
        <div className="od-palette">{colors.map(c => <i key={c} style={{ background: c }} title={c} />)}</div>
      </section>
    </div>
  );
}
