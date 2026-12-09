import { formatKm } from './geo';

export interface CardShot {
  url: string;
  city: string;
  temp: number | null;
}

const W = 900;
const H = 1125;

function load(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Не удалось открыть фото'));
    img.src = url;
  });
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s;
  const dh = img.naturalHeight * s;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function label(ctx: CanvasRenderingContext2D, shot: CardShot, y: number, half: number) {
  const g = ctx.createLinearGradient(0, y + half * 0.55, 0, y + half);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y + half * 0.55, W, half * 0.45);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '600 46px ui-rounded, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(shot.city, 40, y + half - 36);
  if (shot.temp != null) {
    ctx.font = '300 62px ui-rounded, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${shot.temp}°`, W - 40, y + half - 32);
  }
}

/** Рисует открытку: сверху кадр одного, снизу — другого, посередине расстояние между вами. */
export async function renderSplitCard(
  canvas: HTMLCanvasElement,
  top: CardShot,
  bottom: CardShot,
  km: number,
  dateText: string,
): Promise<void> {
  const [a, b] = await Promise.all([load(top.url), load(bottom.url)]);
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const half = H / 2;
  ctx.fillStyle = '#fbf8f4';
  ctx.fillRect(0, 0, W, H);
  drawCover(ctx, a, 0, 0, W, half);
  drawCover(ctx, b, 0, half, W, half);
  label(ctx, top, 0, half);
  label(ctx, bottom, half, half);

  // дата
  ctx.font = '500 28px ui-rounded, -apple-system, "Segoe UI", sans-serif';
  const dw = ctx.measureText(dateText).width + 40;
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.roundRect(32, 32, dw, 52, 26);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.fillText(dateText, 52, 68);

  // расстояние посередине
  const text = `↕  ${formatKm(km)}`;
  ctx.font = '600 38px ui-rounded, -apple-system, "Segoe UI", sans-serif';
  const pw = ctx.measureText(text).width + 64;
  ctx.fillStyle = 'rgba(255,255,255,.94)';
  ctx.shadowColor = 'rgba(0,0,0,.25)';
  ctx.shadowBlur = 24;
  ctx.beginPath();
  ctx.roundRect((W - pw) / 2, half - 36, pw, 72, 36);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#2a2622';
  ctx.textAlign = 'center';
  ctx.fillText(text, W / 2, half + 14);
}
