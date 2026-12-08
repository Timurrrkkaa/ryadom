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
