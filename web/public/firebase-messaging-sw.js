/* Firebase Cloud Messaging arka plan bildirimleri: gelen mesajı gösterir, tıklanınca ilgili günü açar. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const path = (data.FCM_MSG && data.FCM_MSG.data && data.FCM_MSG.data.url) || data.url || '/';
  const base = self.registration.scope.replace(/fcm\/$/, '');
  const url = new URL(path.replace(/^\//, ''), base).href;
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    // Bu çalışan /fcm/ kapsamında olduğu için açık pencereyi yönetmez; pencereye mesajla adres gönderilir
    const win = list.find((c) => c.url.startsWith(base) && 'focus' in c);
    if (win) { win.postMessage({ type: 'open-url', path }); return win.focus(); }
    return clients.openWindow(url);
  }));
});
self.addEventListener('push', (event) => {
  let msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch (e) { msg = {}; }
  const n = msg.notification || {};
  const data = msg.data || {};
  event.waitUntil(self.registration.showNotification(n.title || 'Yıkama Takip', {
    body: n.body || '', icon: '../icons/icon-192.png', badge: '../icons/icon-192.png', data: { url: data.url || '/' },
  }));
});
