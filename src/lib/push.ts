import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

const PUSH_URL = import.meta.env.VITE_PUSH_URL as string | undefined;
const VAPID_PUBLIC = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

/** Push настроен, если задан адрес Worker и публичный VAPID-ключ. */
export const pushConfigured = !!PUSH_URL && !!VAPID_PUBLIC;

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function toKey(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Подписывает устройство на push и сохраняет подписку в профиле (если она изменилась). */
export async function syncPush(uid: string, current?: string): Promise<boolean> {
  if (!pushConfigured || !pushSupported() || Notification.permission !== 'granted') return false;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: toKey(VAPID_PUBLIC!) as BufferSource,
    });
  }
  const json = JSON.stringify(sub.toJSON());
  if (json !== current) await updateDoc(doc(db, 'users', uid), { pushSub: json });
  return true;
}

const lastSent: Record<string, number> = {};

/** Просит Worker прислать партнёру push. Ошибки молча игнорируются — действие уже сохранено. */
export async function notifyPartner(partnerId: string | null | undefined, body: string, tag: string, minGapMs = 0) {
  if (!pushConfigured || !partnerId) return;
  const now = Date.now();
  if (minGapMs && now - (lastSent[tag] ?? 0) < minGapMs) return;
  lastSent[tag] = now;
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch(PUSH_URL!, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ partnerId, title: 'Рядом', body, tag }),
      keepalive: true,
    });
  } catch {
    /* ignore */
  }
}

/** Пошаговая проверка push на этом устройстве: показывает, на каком шаге всё ломается. */
export async function diagnosePush(uid: string): Promise<string[]> {
  const out: string[] = [];
  out.push(`Разрешение: ${'Notification' in window ? Notification.permission : 'не поддерживается'}`);
  out.push(`Push настроен в сборке: ${pushConfigured ? 'да' : 'НЕТ (нет адреса Worker или ключа)'}`);
  if (!pushConfigured || !pushSupported()) {
    out.push(`Push в этом браузере: ${pushSupported() ? 'да' : 'НЕТ (на iPhone открой приложение с экрана «Домой»)'}`);
    return out;
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    out.push(`Service worker: ${reg ? 'есть' : 'НЕТ'}`);
    const ok = await syncPush(uid);
    out.push(`Подписка устройства сохранена: ${ok ? 'да' : 'НЕТ (разреши уведомления)'}`);
  } catch (e) {
    out.push(`Ошибка подписки: ${(e as Error).message}`);
    return out;
  }
  try {
    const token = await auth.currentUser?.getIdToken();
    const r = await fetch(PUSH_URL!, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ partnerId: uid, title: 'Рядом', body: '🔔 Проверка уведомлений', tag: 'test' }),
    });
    out.push(`Ответ Worker: ${r.status} ${(await r.text()).slice(0, 400)}`);
  } catch (e) {
    out.push(`Worker недоступен: ${(e as Error).message}`);
  }
  out.push('Если уведомление не пришло — сверни приложение сразу после проверки и подожди 10 секунд.');
  return out;
}
