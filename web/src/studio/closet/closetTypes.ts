// Данные фото-гардероба: вещи, сохранённые образы и фото пользователя.
// Это отдельная модель от 3D-гардероба (types.ts). У неё свои слоты, в том числе обувь и аксессуары,
// поэтому общие типы из shared/ здесь не меняются.

export type Slot = 'outerwear' | 'tops' | 'bottoms' | 'shoes' | 'accessories';

export const SLOTS: { id: Slot; label: string; one: string }[] = [
  { id: 'outerwear', label: 'Верхняя одежда', one: 'Куртка' },
  { id: 'tops', label: 'Верх', one: 'Верх' },
  { id: 'bottoms', label: 'Низ', one: 'Низ' },
  { id: 'shoes', label: 'Обувь', one: 'Обувь' },
  { id: 'accessories', label: 'Аксессуары', one: 'Аксессуар' },
];

export const slotLabel = (slot: Slot) => SLOTS.find(s => s.id === slot)?.label ?? slot;

/** Картинка лежит в браузере как Blob или приходит по адресу (демо-вещи). */
export type Picture = Blob | string;

/**
 * - flat: вещь сфотографирована отдельно, на ровном фоне.
 * - worn: вещь сфотографирована на пользователе. По такому фото генерация понимает, как вещь сидит.
 */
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
}

export type Selection = Partial<Record<Slot, string>>;

export type Angle = 'front' | 'side' | 'back';

export const ANGLES: { id: Angle; label: string }[] = [
  { id: 'front', label: 'Спереди' },
  { id: 'side', label: 'Сбоку' },
  { id: 'back', label: 'Сзади' },
];

export interface Look {
  id: string;
  name: string;
  selection: Selection;
  /** Готовые картинки образа на пользователе по ракурсам. */
  renders: Partial<Record<Angle, Blob>>;
  favorite: boolean;
  createdAt: number;
}

/** Фото пользователя в полный рост для каждого ракурса. */
export type MePhotos = Partial<Record<Angle, Blob>>;

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const selectionKey = (selection: Selection) =>
  SLOTS.map(s => selection[s.id] ?? '-').join('|');
