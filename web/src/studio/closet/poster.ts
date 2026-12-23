// Постер образа для сторис: картинка образа или раскладка вещей, крупное название, состав и палитра.

import { SLOTS, type ClosetItem, type Picture } from './closetTypes';

const toBlob = async (picture: Picture) => (typeof picture === 'string' ? (await fetch(picture)).blob() : picture);

async function draw(ctx: CanvasRenderingContext2D, picture: Picture, x: number, y: number, w: number, h: number, cover = false) {
  const bitmap = await createImageBitmap(await toBlob(picture));
  const scale = cover ? Math.max(w / bitmap.width, h / bitmap.height) : Math.min(w / bitmap.width, h / bitmap.height);
  const dw = bitmap.width * scale;
  const dh = bitmap.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(bitmap, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
  bitmap.close();
}

export async function makePoster(opts: { title: string; items: ClosetItem[]; render?: Blob; onMe?: boolean; accent: string }): Promise<Blob> {
  const W = 1080;
  const H = 1920;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#F4F4F2';
  ctx.fillRect(0, 0, W, H);
  const font = (weight: number, size: number) => `${weight} ${size}px "Inter Tight Variable", "Inter Tight", Arial, sans-serif`;
  const mono = (size: number) => `500 ${size}px "JetBrains Mono", Menlo, monospace`;

  // Шапка
  ctx.fillStyle = '#0B0B0B';
  ctx.font = font(800, 44);
  ctx.fillText('.ОДЕЖДА', 64, 104);
  ctx.font = mono(24);
  ctx.textAlign = 'right';
  ctx.fillText(new Date().toLocaleDateString('ru-RU'), W - 64, 100);
  ctx.textAlign = 'left';

  // Картинка
  const top = 160;
  const pic = 1180;
  if (opts.render) {
    await draw(ctx, opts.render, 64, top, W - 128, pic, true);
  } else {
    const cols = opts.items.length > 2 ? 2 : 1;
    const rows = Math.ceil(opts.items.length / cols);
    const cw = (W - 128) / cols;
    const ch = pic / Math.max(rows, 1);
    for (const [i, item] of opts.items.entries()) {
      await draw(ctx, item.picture, 64 + (i % cols) * cw + 20, top + Math.floor(i / cols) * ch + 20, cw - 40, ch - 40);
    }
  }

  // Название большими буквами
  ctx.fillStyle = '#0B0B0B';
  let size = 150;
  const title = opts.title.toUpperCase();
  ctx.font = font(800, size);
  while (ctx.measureText(title).width > W - 128 && size > 60) {
    size -= 6;
    ctx.font = font(800, size);
  }
  ctx.fillText(title, 58, top + pic + size + 30);

  // Состав
  ctx.font = mono(26);
  let y = top + pic + size + 100;
  for (const slot of SLOTS) {
    const item = opts.items.find(i => i.slot === slot.id);
    if (!item) continue;
    ctx.fillStyle = '#8A8A86';
    ctx.fillText(slot.label.toUpperCase(), 64, y);
    ctx.fillStyle = '#0B0B0B';
    ctx.fillText(item.name.toUpperCase(), 420, y);
    y += 44;
  }

  // Палитра и акцентная полоса
  const colors = [...new Set(opts.items.flatMap(i => i.colors?.slice(0, 1) ?? []))].slice(0, 6);
  colors.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(88 + i * 62, H - 96, 24, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = opts.accent;
  ctx.fillRect(W - 300, H - 120, 236, 48);
  ctx.fillStyle = '#0B0B0B';
  ctx.font = mono(22);
  ctx.textAlign = 'center';
  ctx.fillText(opts.onMe ? 'НА МНЕ' : 'ОБРАЗ', W - 182, H - 88);

  return new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('Не удалось сделать постер'))), 'image/png'));
}
