import { Closet } from './studio/closet/Closet';

/**
 * Главный и единственный экран — фото-гардероб. Образ рисуется по фото пользователя, без 3D-моделей.
 * Старая 3D-примерка Supergeil (studio/Studio.tsx) больше не подключена, её код остаётся в репозитории.
 */
export function App() {
  return <Closet />;
}
