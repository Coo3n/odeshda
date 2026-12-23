// Хранение фото-гардероба в IndexedDB этого браузера. Фото никуда не отправляются.
// Временное решение UI до локального хранилища на сервере (PL-2). Интерфейс простой, его легко заменить на API.

import { DEMO_CLOSET } from '../../data/demoCloset';
import { newId, type Angle, type ClosetItem, type Look, type MePhoto } from './closetTypes';

const DB_NAME = 'odeshda-closet';
const VERSION = 1;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('items', { keyPath: 'id' });
      db.createObjectStore('looks', { keyPath: 'id' });
      db.createObjectStore('meta');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;
const db = () => (dbPromise ??= open());

// Если браузер не даёт IndexedDB (инкогнито, встроенный просмотр), гардероб живёт в памяти до перезагрузки.
const memory: Record<string, Map<IDBValidKey, unknown>> = { items: new Map(), looks: new Map(), meta: new Map() };
let inMemory = false;
export const isTemporary = () => inMemory;

function runInMemory<T>(store: string, act: (s: IDBObjectStore) => IDBRequest<T>): T {
  const m = memory[store];
  const fake = {
    get: (k: IDBValidKey) => ({ result: m.get(k) }),
    getAll: () => ({ result: [...m.values()] }),
    put: (v: { id?: string }, k?: IDBValidKey) => (m.set(k ?? v.id!, v), { result: k }),
    delete: (k: IDBValidKey) => (m.delete(k), { result: undefined }),
  };
  return (act(fake as unknown as IDBObjectStore) as unknown as { result: T }).result;
}

function run<T>(store: string, mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  if (inMemory) return Promise.resolve(runInMemory(store, act));
  return db().catch(error => {
    inMemory = true;
    throw error;
  }).then(
    d =>
      new Promise<T>((resolve, reject) => {
        const request = act(d.transaction(store, mode).objectStore(store));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }),
  ).catch(() => {
    inMemory = true;
    return runInMemory(store, act);
  });
}

export async function loadItems(): Promise<ClosetItem[]> {
  const seeded = await run<unknown>('meta', 'readonly', s => s.get('seeded'));
  if (!seeded) {
    for (const item of DEMO_CLOSET) await saveItem(item);
    await run('meta', 'readwrite', s => s.put(true, 'seeded'));
  }
  const items = await run<ClosetItem[]>('items', 'readonly', s => s.getAll());
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export const saveItem = (item: ClosetItem) => run('items', 'readwrite', s => s.put(item));
export const removeItem = (id: string) => run('items', 'readwrite', s => s.delete(id));

export async function loadLooks(): Promise<Look[]> {
  const looks = await run<Look[]>('looks', 'readonly', s => s.getAll());
  return looks.sort((a, b) => b.createdAt - a.createdAt);
}
export const saveLook = (look: Look) => run('looks', 'readwrite', s => s.put(look));
export const removeLook = (id: string) => run('looks', 'readwrite', s => s.delete(id));

/** Фото пользователя. Старый формат (по одному на ракурс) переводится в список. */
export async function loadMe(): Promise<MePhoto[]> {
  const list = await run<MePhoto[] | undefined>('meta', 'readonly', s => s.get('photos'));
  if (list) return list;
  const old = await run<Partial<Record<Angle, Blob>> | undefined>('meta', 'readonly', s => s.get('me'));
  return Object.entries(old ?? {}).map(([angle, blob], i) => ({ id: newId(), blob: blob!, angle: angle as Angle, createdAt: i }));
}
export const saveMe = (photos: MePhoto[]) => run('meta', 'readwrite', s => s.put(photos, 'photos'));

/** Возвращает демо-вещи, если пользователь их удалил. */
export async function restoreDemo() {
  for (const item of DEMO_CLOSET) await saveItem(item);
}
