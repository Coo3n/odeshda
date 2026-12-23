import { Heart, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { SLOTS, type ClosetItem, type Look, type Picture, type Selection, type Slot } from './closetTypes';

// Один адрес на Blob, пока он жив. Адреса демо-вещей отдаются как есть.
const urls = new WeakMap<Blob, string>();
export function pictureUrl(picture: Picture | undefined | null): string | undefined {
  if (!picture) return undefined;
  if (typeof picture === 'string') return picture;
  let url = urls.get(picture);
  if (!url) {
    url = URL.createObjectURL(picture);
    urls.set(picture, url);
  }
  return url;
}

export function Sheet({ title, kicker, onClose, children, wide }: { title: string; kicker?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="od-scrim" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <section className={`od-sheet${wide ? ' od-sheet--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="od-sheet__head">
          <div>
            {kicker && <p className="od-kicker">{kicker}</p>}
            <h2 className="od-sheet__title">{title}</h2>
          </div>
          <button className="od-icon" onClick={onClose} aria-label="Закрыть">
            <X size={18} />
          </button>
        </header>
        <div className="od-sheet__body">{children}</div>
      </section>
    </div>
  );
}

export function SlotRail({ items, selection, active, onPick }: { items: ClosetItem[]; selection: Selection; active: Slot; onPick: (slot: Slot) => void }) {
  return (
    <nav className="od-rail" aria-label="Категории">
      {SLOTS.map((slot, i) => {
        const worn = items.find(item => item.id === selection[slot.id]);
        const count = items.filter(item => item.slot === slot.id).length;
        return (
          <button key={slot.id} className={`od-rail__slot${active === slot.id ? ' is-active' : ''}`} onClick={() => onPick(slot.id)} aria-pressed={active === slot.id}>
            <span className="od-rail__num">{String(i + 1).padStart(2, '0')}</span>
            <span className="od-rail__thumb">{worn ? <img src={pictureUrl(worn.picture)} alt="" /> : <span className="od-rail__empty" />}</span>
            <span className="od-rail__text">
              <span className="od-rail__label">{slot.label}</span>
              <span className="od-rail__worn">{worn ? worn.name : count ? `${count} в шкафу` : 'пусто'}</span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}

export function ItemCard({ item, worn, onToggle, onFavorite, onRemove }: { item: ClosetItem; worn: boolean; onToggle: () => void; onFavorite: () => void; onRemove: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <article className={`od-card${worn ? ' is-worn' : ''}`}>
      <button className="od-card__hit" onClick={onToggle} aria-pressed={worn} aria-label={`${worn ? 'Снять' : 'Надеть'}: ${item.name}`}>
        <span className="od-card__pic">
          <img src={pictureUrl(item.picture)} alt="" loading="lazy" draggable={false} />
        </span>
        <span className="od-card__name">{item.name}</span>
        <span className="od-card__meta">{item.kind === 'worn' ? 'фото на мне' : 'фото вещи'}</span>
      </button>
      {worn && <span className="od-card__badge">надето</span>}
      <div className="od-card__tools">
        <button className={`od-chipbtn${item.favorite ? ' is-on' : ''}`} onClick={onFavorite} aria-label="В избранное" aria-pressed={item.favorite}>
          <Heart size={14} fill={item.favorite ? 'currentColor' : 'none'} />
        </button>
        {confirm ? (
          <button className="od-chipbtn od-chipbtn--danger" onClick={onRemove} onBlur={() => setConfirm(false)} autoFocus>
            Удалить?
          </button>
        ) : (
          <button className="od-chipbtn" onClick={() => setConfirm(true)} aria-label="Удалить вещь">
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </article>
  );
}

export function AddCard({ onClick }: { onClick: () => void }) {
  return (
    <button className="od-card od-card--add" onClick={onClick}>
      <Plus size={22} />
      <span>Добавить вещи</span>
      <span className="od-card__meta">или перетащите фото</span>
    </button>
  );
}

/** Мгновенная раскладка выбранных вещей. Меняется сразу при выборе, без генерации. */
export function Board({ items, selection }: { items: ClosetItem[]; selection: Selection }) {
  const chosen = SLOTS.map(s => items.find(i => i.id === selection[s.id])).filter((i): i is ClosetItem => Boolean(i));
  if (!chosen.length) {
    return (
      <div className="od-board od-board--empty">
        <p className="od-display">Пустой образ</p>
        <p className="od-muted">Выберите вещи справа — они появятся здесь сразу</p>
      </div>
    );
  }
  return (
    <div className="od-board">
      {chosen.map(item => (
        <img key={item.id} className={`od-board__item od-board__item--${item.slot}`} src={pictureUrl(item.picture)} alt={item.name} draggable={false} />
      ))}
    </div>
  );
}

export function LookThumb({ look, items, active, picked, onOpen, onFavorite, onRemove, onPick }: { look: Look; items: ClosetItem[]; active: boolean; picked: boolean; onOpen: () => void; onFavorite: () => void; onRemove: () => void; onPick?: () => void }) {
  const cover = look.renders.front ?? Object.values(look.renders)[0];
  const parts = SLOTS.map(s => items.find(i => i.id === look.selection[s.id])).filter(Boolean) as ClosetItem[];
  return (
    <article className={`od-look${active ? ' is-active' : ''}${picked ? ' is-picked' : ''}`}>
      <button className="od-look__hit" onClick={onPick ?? onOpen} aria-label={`Образ ${look.name}`}>
        {cover ? (
          <img className="od-look__cover" src={pictureUrl(cover)} alt="" />
        ) : (
          <span className="od-look__mini">
            {parts.slice(0, 4).map(p => (
              <img key={p.id} src={pictureUrl(p.picture)} alt="" />
            ))}
          </span>
        )}
        <span className="od-look__name">{look.name}</span>
      </button>
      {!onPick && (
        <div className="od-look__tools">
          <button className={`od-chipbtn${look.favorite ? ' is-on' : ''}`} onClick={onFavorite} aria-label="В избранное" aria-pressed={look.favorite}>
            <Heart size={12} fill={look.favorite ? 'currentColor' : 'none'} />
          </button>
          <button className="od-chipbtn" onClick={onRemove} aria-label="Удалить образ">
            <X size={12} />
          </button>
        </div>
      )}
    </article>
  );
}
