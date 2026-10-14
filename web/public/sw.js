// Service worker: Web Push -ilmoitukset (vuoro / muistutus). Payload (JSON): {title, body, deepLink, tableId, kind}.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = typeof data.title === 'string' && data.title ? data.title : 'Korttipelit';
  const tableId = typeof data.tableId === 'string' ? data.tableId : '';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === 'string' ? data.body : '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: tableId ? `table-${tableId}-${data.kind || 'turn'}` : 'korttipeli',
      data: { tableId },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const tableId = event.notification.data && event.notification.data.tableId;
  const hash = tableId ? `#/table/${encodeURIComponent(tableId)}` : '';
  event.waitUntil(
    (async () => {
      const root = new URL('./', self.registration.scope).href;
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = all.find((c) => c.url.startsWith(root));
      if (existing) {
        // Avaa pöytä jo auki olevassa välilehdessä (hashchange) ja nosta se esiin.
        if (hash) await existing.navigate(root + hash).catch(() => existing);
        await existing.focus();
        return;
      }
      await self.clients.openWindow(root + hash);
    })(),
  );
});
