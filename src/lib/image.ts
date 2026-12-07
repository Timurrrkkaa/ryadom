import { MAX_INLINE_BYTES, MEDIA_BACKEND } from './media';

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((res) => canvas.toBlob(res, type, quality));
}

/** WebP, а если браузер (Safari) его не умеет — JPEG. */
export async function canvasToBlob(canvas: HTMLCanvasElement, quality = 0.82): Promise<Blob> {
  const webp = await toBlob(canvas, 'image/webp', quality);
  if (webp && webp.type === 'image/webp') return webp;
  const jpeg = await toBlob(canvas, 'image/jpeg', quality);
  if (!jpeg) throw new Error('Не удалось сжать изображение');
  return jpeg;
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Не удалось открыть изображение'));
    };
    img.src = url;
  });
}

/**
 * Сжимает картинку до maxSide по длинной стороне.
 * Если медиа хранится внутри Firestore, дополнительно уменьшает качество/размер,
 * пока результат не влезет в лимит документа.
 */
export async function compressImage(file: Blob, maxSide: number, quality = 0.82): Promise<Blob> {
  const img = await loadImage(file);
  let side = maxSide;
  let q = quality;
  for (let i = 0; i < 8; i++) {
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await canvasToBlob(canvas, q);
    if (MEDIA_BACKEND === 'storage' || blob.size <= MAX_INLINE_BYTES) return blob;
    if (q > 0.55) q -= 0.12;
    else side = Math.round(side * 0.8);
  }
  throw new Error('Не удалось уменьшить изображение до нужного размера');
}
