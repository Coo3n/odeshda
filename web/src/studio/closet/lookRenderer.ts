// Картинка образа на пользователе.
//
// Настоящую генерацию делает локальный сервер (зона pipeline): FLUX.2 Klein Edit на Mac получает фото пользователя
// и фото вещей и рисует пользователя в этих вещах. Предлагаемый контракт описан в docs/look-render-api.md.
// Пока модели на компьютере нет, интерфейс честно говорит об этом и показывает образ на 3D-модели.

import { type Angle, type Picture, type Slot } from './closetTypes';

export interface LookRequest {
  me: Blob | null;
  angle: Angle;
  items: { slot: Slot; name: string; picture: Picture; kind: 'flat' | 'worn' }[];
}

export interface LookRenderer {
  render(request: LookRequest, onProgress: (share: number) => void, signal: AbortSignal): Promise<Blob>;
}

const API = '/api/demo/look-render';

const toBlob = async (picture: Picture) => (typeof picture === 'string' ? (await fetch(picture)).blob() : picture);

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Отменено', 'AbortError'));
    });
  });

/** Сервер: POST jobs → 202 { jobId }, GET jobs/:id → { status, progress?, imageUrl?, error? }. */
const serverRenderer: LookRenderer = {
  async render(request, onProgress, signal) {
    const form = new FormData();
    form.append('angle', request.angle);
    if (request.me) form.append('me', request.me, 'me.jpg');
    for (const item of request.items) {
      form.append(`item_${item.slot}`, await toBlob(item.picture), `${item.slot}.png`);
      form.append(`kind_${item.slot}`, item.kind);
    }
    const start = await fetch(`${API}/jobs`, { method: 'POST', body: form, signal });
    if (!start.ok) throw new Error('Сервер не принял образ');
    const { jobId } = (await start.json()) as { jobId: string };
    for (;;) {
      await wait(1200, signal);
      const job = (await (await fetch(`${API}/jobs/${encodeURIComponent(jobId)}`, { signal })).json()) as {
        status: string;
        progress?: number;
        imageUrl?: string;
        error?: string;
      };
      if (job.progress !== undefined) onProgress(job.progress);
      if (job.status === 'ready' && job.imageUrl) return (await fetch(job.imageUrl, { signal })).blob();
      if (job.status === 'failed') throw new Error(job.error ?? 'Не получилось собрать образ');
    }
  },
};

let chosen: Promise<LookRenderer | null> | null = null;

/** Спрашивает сервер один раз за сессию, есть ли генерация. Без неё — null. */
export function getRenderer(): Promise<LookRenderer | null> {
  return (chosen ??= fetch(`${API}/availability`)
    .then(r => (r.ok ? (r.json() as Promise<{ available?: boolean }>) : { available: false }))
    .then(a => (a.available ? serverRenderer : null))
    .catch(() => null));
}
