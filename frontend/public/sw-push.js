/* Service Worker dedicado exclusivamente a notificações Web Push do Fila Certa */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let dados = {
    title: 'Fila Certa',
    body: 'Seu pedido teve uma atualização!',
    tag: 'filacerta-alerta',
    url: '/',
    marco: 'AGUARDANDO',
  };

  if (event.data) {
    try {
      dados = { ...dados, ...event.data.json() };
    } catch {
      dados.body = event.data.text() || dados.body;
    }
  }

  const vibracaoPorMarco = {
    CHEGANDO_PERTO: [150],
    PROXIMO: [200, 100, 200],
    NA_CHAPA: [220, 80, 220],
    PRONTO: [350, 120, 350, 120, 450],
  };

  const options = {
    body: dados.body,
    icon: '/icon-192.png',
    badge: '/badge-72.png',
    tag: dados.tag,
    renotify: true,
    requireInteraction: dados.marco === 'PRONTO',
    vibrate: vibracaoPorMarco[dados.marco] || [200, 100, 200],
    data: {
      url: dados.url || '/',
    },
  };

  event.waitUntil(self.registration.showNotification(dados.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(targetUrl) && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
