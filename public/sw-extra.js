// Подключается в сгенерированный service worker (workbox importScripts).
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }
  const icon = self.registration.scope + 'icon-192.png';
  event.waitUntil(
    self.registration.showNotification(data.title || 'Рядом', {
      body: data.body || '',
      tag: data.tag || 'ryadom',
      icon: icon,
      badge: icon,
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow(self.registration.scope);
    }),
  );
});
