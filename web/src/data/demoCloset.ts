import type { ClosetItem } from '../studio/closet/closetTypes';

// Встроенные вещи для независимой разработки интерфейса. Картинки — те же вырезки, что у 3D-демо.
const demo = (id: string, name: string, slot: ClosetItem['slot'], order: number): ClosetItem => ({
  id: `demo-${id}`,
  name,
  slot,
  picture: `${import.meta.env.BASE_URL}demo-garments/g-${id}/cutout.png`,
  kind: 'flat',
  favorite: false,
  createdAt: 1_000 - order,
  demo: true,
});

export const DEMO_CLOSET: ClosetItem[] = [
  demo('hoodie', 'Худи с солнцем', 'tops', 0),
  demo('trouser', 'Широкие брюки экрю', 'bottoms', 1),
  demo('leather', 'Косуха', 'outerwear', 2),
  demo('denim', 'Синие джинсы', 'bottoms', 3),
  demo('fitted', 'Чёрная футболка', 'tops', 4),
  demo('oversized', 'Оверсайз футболка', 'tops', 5),
  demo('coat', 'Пальто кэмел', 'outerwear', 6),
  demo('knit', 'Свитер графит', 'tops', 7),
  demo('tank', 'Майка в рубчик', 'tops', 8),
  demo('blazer', 'Чёрный пиджак', 'outerwear', 9),
  demo('shirt', 'Голубая рубашка', 'tops', 10),
  demo('skirt', 'Плиссированная юбка', 'bottoms', 11),
];
