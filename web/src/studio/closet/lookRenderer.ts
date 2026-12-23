// Картинка образа на пользователе.
//
// Настоящую генерацию делает локальный сервер (зона pipeline): FLUX.2 Klein Edit на Mac получает фото пользователя
// и фото вещей и рисует пользователя в этих вещах. Предлагаемый контракт описан в docs/look-render-api.md.
// Пока сервер его не поддерживает, интерфейс собирает черновик-коллаж прямо в браузере, чтобы экран работал целиком.

import { SLOTS, type Angle, type Picture, type Slot } from './closetTypes';

export interface LookRequest {
  me: Blob | null;
  angle: Angle;
  items: { slot: Slot; name: string; picture: Picture; kind: 'flat' | 'worn' }[];
}

export interface LookRenderer {
  /** true — настоящая генерация. false — черновик-коллаж. */
  real: boolean;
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
  real: true,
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

// Где лежит каждая вещь на черновике: доля ширины и высоты холста.
const BOARD: Record<Slot, { x: number; y: number; w: number; h: number; z: number }> = {
  outerwear: { x: 0.04, y: 0.05, w: 0.52, h: 0.42, z: 0 },
  tops: { x: 0.36, y: 0.12, w: 0.46, h: 0.36, z: 1 },
  bottoms: { x: 0.18, y: 0.46, w: 0.44, h: 0.42, z: 2 },
  shoes: { x: 0.6, y: 0.7, w: 0.34, h: 0.22, z: 3 },
  accessories: { x: 0.66, y: 0.5, w: 0.26, h: 0.2, z: 4 },
};

async function drawBitmap(ctx: CanvasRenderingContext2D, picture: Picture, box: { x: number; y: number; w: number; h: number }) {
  const bitmap = await createImageBitmap(await toBlob(picture));
  const scale = Math.min(box.w / bitmap.width, box.h / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
  bitmap.close();
}

/** Черновик: фото пользователя слева и вещи справа, или раскладка вещей, если фото нет. */
const draftRenderer: LookRenderer = {
  real: false,
  async render(request, onProgress, signal) {
    for (let step = 1; step <= 6; step++) {
      await wait(140, signal);
      onProgress(step / 7);
    }
    const W = 900;
    const H = 1200;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.shadowColor = 'rgba(20,16,10,.22)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;

    const ordered = [...request.items].sort((a, b) => BOARD[a.slot].z - BOARD[b.slot].z);
    if (request.me) {
      await drawBitmap(ctx, request.me, { x: 30, y: 40, w: W * 0.58, h: H - 80 });
      const column = { x: W * 0.64, w: W * 0.32 };
      const cell = (H - 80) / Math.max(ordered.length, 3);
      for (const [i, item] of ordered.entries()) {
        await drawBitmap(ctx, item.picture, { x: column.x, y: 40 + i * cell + 8, w: column.w, h: cell - 16 });
      }
    } else {
      for (const item of ordered) {
        const b = BOARD[item.slot];
        await drawBitmap(ctx, item.picture, { x: b.x * W, y: b.y * H, w: b.w * W, h: b.h * H });
      }
    }
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = 'rgba(18,18,18,.55)';
    ctx.font = '600 22px Menlo, ui-monospace, monospace';
    ctx.fillText('ЧЕРНОВИК · ' + SLOTS.filter(s => request.items.some(i => i.slot === s.id)).length + ' ВЕЩ.', 36, 44);
    onProgress(1);
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Не удалось нарисовать черновик'))), 'image/png'),
    );
  },
};

let chosen: Promise<LookRenderer> | null = null;

/** Спрашивает сервер один раз за сессию, есть ли генерация. Без неё — черновик. */
export function getRenderer(): Promise<LookRenderer> {
  return (chosen ??= fetch(`${API}/availability`)
    .then(r => (r.ok ? (r.json() as Promise<{ available?: boolean }>) : { available: false }))
    .then(a => (a.available ? serverRenderer : draftRenderer))
    .catch(() => draftRenderer));
}
