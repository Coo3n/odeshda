import { Heart, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { SLOTS, plural, type ClosetItem, type Look, type Picture, type Selection } from './closetTypes';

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

/** Текст, буквы которого по очереди проворачиваются при наведении. */
export function Roll({ text }: { text: string }) {
  return (
    <span className="od-roll" aria-label={text}>
      {[...text].map((ch, i) => (
        <span key={i} aria-hidden="true" style={{ ['--i' as string]: i }} data-ch={ch === ' ' ? '\u00a0' : ch}>
          {ch === ' ' ? '\u00a0' : ch}
        </span>
      ))}
    </span>
  );
}

export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="od-scrim" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <section className={`od-sheet${wide ? ' od-sheet--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="od-sheet__head">
          <h2 className="od-h2">{title}</h2>
          <button className="od-round" onClick={onClose} aria-label="Закрыть">
            <X size={18} />
          </button>
        </header>
        <div className="od-sheet__body">{children}</div>
      </section>
    </div>
  );
}

export const wearText = (item: { worn?: number[] }) => {
  const n = item.worn?.length ?? 0;
  if (!n) return 'ещё не носил';
  const days = Math.round((Date.now() - Math.max(...item.worn!)) / 86_400_000);
  return `${n} ${plural(n, 'раз', 'раза', 'раз')} · ${days <= 0 ? 'сегодня' : `${days} дн. назад`}`;
};

export function ItemCell({ item, worn, onToggle, onFavorite, onRemove, index }: { item: ClosetItem; worn: boolean; onToggle: () => void; onFavorite: () => void; onRemove: () => void; index: number }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <article className={`od-cell${worn ? ' is-worn' : ''}`} style={{ ['--d' as string]: `${Math.min(index, 20) * 25}ms` }}>
      <button className="od-cell__hit" onClick={onToggle} aria-pressed={worn} aria-label={`${worn ? 'Снять' : 'Надеть'}: ${item.name}`}>
        <span className="od-cell__pic">
          <img src={pictureUrl(item.picture)} alt="" loading="lazy" draggable={false} />
        </span>
        <span className="od-cell__name">{item.name}</span>
        <span className="od-cell__meta">{wearText(item)}</span>
      </button>
      <span className="od-cell__tags">
        {worn && <span className="od-tag od-tag--on">надето</span>}
        {item.kind === 'worn' && <span className="od-tag">на мне</span>}
      </span>
      {item.colors && (
        <span className="od-cell__dots" aria-hidden="true">
          {item.colors.map(c => <i key={c} style={{ background: c }} />)}
        </span>
      )}
      <div className="od-cell__tools">
        <button className={`od-mini${item.favorite ? ' is-on' : ''}`} onClick={onFavorite} aria-label="В избранное" aria-pressed={item.favorite}>
          <Heart size={14} fill={item.favorite ? 'currentColor' : 'none'} />
        </button>
        {confirm ? (
          <button className="od-mini od-mini--danger" onClick={onRemove} onBlur={() => setConfirm(false)} autoFocus>
            Удалить?
          </button>
        ) : (
          <button className="od-mini" onClick={() => setConfirm(true)} aria-label="Удалить вещь">
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </article>
  );
}

export function AddCell({ onClick }: { onClick: () => void }) {
  return (
    <button className="od-cell od-cell--add" onClick={onClick}>
      <span className="od-cell__plus"><Plus size={26} /></span>
      <span className="od-cell__name">Добавить вещи</span>
      <span className="od-cell__meta">или перетащи фото</span>
    </button>
  );
}

/** Мгновенная раскладка выбранных вещей. Меняется сразу при выборе. */
export function Board({ items, selection }: { items: ClosetItem[]; selection: Selection }) {
  const chosen = SLOTS.map(s => items.find(i => i.id === selection[s.id])).filter((i): i is ClosetItem => Boolean(i));
  if (!chosen.length) {
    return (
      <div className="od-board od-board--empty">
        <p className="od-h1">ПУСТО</p>
        <p className="od-muted">Выбери вещи — они сразу появятся здесь</p>
      </div>
    );
  }
  const has = (slot: string) => chosen.some(c => c.slot === slot);
  return (
    <div className={`od-board${has('outerwear') ? ' has-outer' : ''}${has('shoes') ? ' has-shoes' : ''}`}>
      {chosen.map(item => (
        <img key={item.id} className={`od-board__item od-board__item--${item.slot}`} src={pictureUrl(item.picture)} alt={item.name} draggable={false} />
      ))}
    </div>
  );
}

export function lookParts(look: Look, items: ClosetItem[]) {
  return SLOTS.map(s => items.find(i => i.id === look.selection[s.id])).filter((i): i is ClosetItem => Boolean(i));
}

export function LookCover({ look, items }: { look: Look; items: ClosetItem[] }) {
  const cover = look.renders.front ?? Object.values(look.renders)[0];
  if (cover) return <img className="od-cover" src={pictureUrl(cover)} alt="" />;
  return (
    <span className="od-cover od-cover--mini">
      {lookParts(look, items).slice(0, 4).map(p => <img key={p.id} src={pictureUrl(p.picture)} alt="" />)}
    </span>
  );
}
