export const notifySupported = () => typeof window !== 'undefined' && 'Notification' in window;

export function notifyPermission(): NotificationPermission | 'unsupported' {
  return notifySupported() ? Notification.permission : 'unsupported';
}

export async function requestNotify(): Promise<NotificationPermission | 'unsupported'> {
  if (!notifySupported()) return 'unsupported';
  return Notification.requestPermission();
}

/** Системное уведомление (когда приложение свёрнуто). Нужно разрешение пользователя. */
export async function systemNotify(title: string, body: string, tag: string) {
  if (notifyPermission() !== 'granted') return;
  const base = import.meta.env.BASE_URL;
  const opts = { body, tag, icon: `${base}icon-192.png`, badge: `${base}icon-192.png` };
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (reg) {
      await reg.showNotification(title, opts);
      return;
    }
  } catch {
    /* падаем на обычное уведомление */
  }
  try {
    new Notification(title, opts);
  } catch {
    /* ignore */
  }
}
