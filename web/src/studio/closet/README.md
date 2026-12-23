# Фото-гардероб

Главный экран Odeshda. Пользователь фотографирует вещи (лучше на себе), собирает образ по слотам и получает картинку образа на себе..

- `Closet.tsx` — экран: слоты слева, сцена в центре, шкаф справа, лента образов снизу.
- `closetStore.ts` — хранение в IndexedDB браузера. Временно, до PL-2. Фото не покидают компьютер.
- `lookRenderer.ts` — генерация образа. Без модели FLUX на компьютере интерфейс показывает образ на 3D-модели (`ModelStage.tsx`).
- `photo/` — вырезает вещи из фото и готовит ткань для 3D. Всё в браузере: MediaPipe находит человека, верх и низ разделяются по цвету, кожа убирается. Ткань ложится на одну из восьми выкроек в `public/garment-templates` (пересобрать: `python scripts/build_photo_templates.py`).
- `../../data/demoCloset.ts` — 12 встроенных вещей.

## Что нужно от pipeline: локальная генерация образа

Предлагаемый контракт, всё на localhost, модель FLUX.2 Klein Edit через MFLUX (уже есть в `flux_edits.py`).

- `GET /api/demo/look-render/availability` → `{ "available": true }`, когда модель установлена. Иначе 404 или `false`, и UI показывает только 3D-модель.
- `POST /api/demo/look-render/jobs`, multipart:
  - `angle` — `front` | `side` | `back`
  - `me` — фото пользователя в полный рост для этого ракурса (может не быть)
  - `item_<slot>` и `kind_<slot>` — фото вещи и `worn` (вещь на пользователе) или `flat` (вещь отдельно). Слоты: `outerwear`, `tops`, `bottoms`, `shoes`, `accessories`.
  - Ответ `202 { "jobId": "..." }`.
- `GET /api/demo/look-render/jobs/:jobId` → `{ status: "queued" | "running" | "ready" | "failed", progress?: 0..1, imageUrl?, error? }`.

Тексты ошибок сервер отдаёт по-русски, UI показывает их как есть.
