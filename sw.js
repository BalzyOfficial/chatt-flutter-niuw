self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(list => list[0] ? list[0].focus() : clients.openWindow('/')));
});
const visible = async () => (await clients.matchAll({ type: 'window' })).some(c => c.visibilityState === 'visible');
async function notify(d) {
  if (await visible()) return;
  const tag = d.call ? 'call:' + d.tag : d.tag;
  const show = () => self.registration.showNotification(d.title, {
    body: d.body, tag, renotify: true, icon: 'icon-192.png', badge: 'icon-192.png',
    requireInteraction: !!d.call, vibrate: d.call ? [800, 300, 800, 300, 800] : [200, 100, 200]
  });
  await show();
  if (!d.call) return;
  // panggilan: bunyikan ulang sampai notifikasi dibuka/ditutup atau aplikasi terbuka (sekitar 30 detik)
  for (let i = 0; i < 6; i++) {
    await new Promise(r => setTimeout(r, 5000));
    if (await visible() || !(await self.registration.getNotifications({ tag })).length) return;
    await show();
  }
}
self.addEventListener('push', e => e.waitUntil(notify(e.data.json())));
