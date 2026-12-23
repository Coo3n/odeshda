// Данные фото-гардероба: вещи, сохранённые образы и фото пользователя.
// Отдельная модель от старого 3D-гардероба (types.ts): свои слоты, обувь и аксессуары, общие типы shared/ не меняются.

import type { Shape } from './photo/texture';

export type Slot = 'outerwear' | 'tops' | 'bottoms' | 'shoes' | 'accessories';

export const SLOTS: { id: Slot; label: string; one: string }[] = [
  { id: 'outerwear', label: 'Верхняя одежда', one: 'куртку' },
  { id: 'tops', label: 'Верх', one: 'верх' },
  { id: 'bottoms', label: 'Низ', one: 'низ' },
  { id: 'shoes', label: 'Обувь', one: 'обувь' },
  { id: 'accessories', label: 'Аксессуары', one: 'аксессуар' },
];

export const slotLabel = (slot: Slot) => SLOTS.find(s => s.id === slot)?.label ?? slot;

/** Картинка лежит в браузере как Blob или приходит по адресу (демо-вещи). */
export type Picture = Blob | string;

/** flat — вещь отдельно на ровном фоне. worn — вещь на пользователе: по такому фото видно, как она сидит. */
export type PhotoKind = 'flat' | 'worn';

export interface ClosetItem {
  id: string;
  name: string;
  slot: Slot;
  picture: Picture;
  kind: PhotoKind;
  favorite: boolean;
  createdAt: number;
  demo?: boolean;
  /** Фото, из которого вырезана вещь. */
  original?: Blob;
  /** Выкройка (photo/templates.json) и ткань с фото: вместе это 3D-версия вещи. */
  shape?: Shape;
  texture?: Blob;
  /** Фото уже разбирали. Второй раз при открытии сайта этого делать не нужно. */
  examined?: boolean;
  /** Главные цвета вещи, считаются по фото один раз. */
  colors?: string[];
  /** Дни, когда вещь носили, как Date.now() в полдень этого дня. */
  worn?: number[];
}

export type Selection = Partial<Record<Slot, string>>;

export type Angle = 'front' | 'side' | 'back';

export const ANGLES: { id: Angle; label: string }[] = [
  { id: 'front', label: 'Спереди' },
  { id: 'side', label: 'Сбоку' },
  { id: 'back', label: 'Сзади' },
];

export const OCCASIONS = ['Каждый день', 'Учёба', 'Студия', 'Туса', 'Свидание', 'Спорт', 'Холод'] as const;
export type Occasion = (typeof OCCASIONS)[number];

export interface Look {
  id: string;
  name: string;
  selection: Selection;
  /** Готовые картинки образа на пользователе по ракурсам. */
  renders: Partial<Record<Angle, Blob>>;
  /** Снимок образа на 3D-модели для карточки. */
  cover?: Blob;
  favorite: boolean;
  createdAt: number;
  occasions?: Occasion[];
  worn?: number[];
}

/** Фото пользователя. Их может быть сколько угодно, у каждого свой ракурс. */
export interface MePhoto {
  id: string;
  blob: Blob;
  angle: Angle;
  createdAt: number;
}

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const selectionKey = (selection: Selection) => SLOTS.map(s => selection[s.id] ?? '-').join('|');

/** Сегодняшний день как одно число, чтобы два «надел сегодня» за день не считались дважды. */
export const today = () => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d.getTime();
};

export const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};
