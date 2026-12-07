import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';

/**
 * Хранилище медиа.
 *  - firestore (по умолчанию): файл превращается в data-URL и лежит прямо в документе.
 *    Работает на бесплатном Spark. Лимит документа Firestore — 1 МиБ, поэтому всё
 *    жмётся на клиенте (см. compressImage / maxBytes).
 *  - storage: Firebase Storage (нужен тариф Blaze).
 */
export const MEDIA_BACKEND: 'firestore' | 'storage' =
  import.meta.env.VITE_MEDIA_BACKEND === 'storage' ? 'storage' : 'firestore';

/** Безопасный потолок для data-URL внутри одного документа (≈ 1 МиБ минус служебное). */
export const MAX_INLINE_BYTES = 640 * 1024;

export function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function saveMedia(path: string, blob: Blob): Promise<string> {
  if (MEDIA_BACKEND === 'storage') {
    const r = ref(storage, path);
    await uploadBytes(r, blob, { contentType: blob.type });
    return getDownloadURL(r);
  }
  if (blob.size > MAX_INLINE_BYTES) {
    throw new Error('Файл слишком большой для хранения. Попробуй короче или проще.');
  }
  return blobToDataURL(blob);
}
