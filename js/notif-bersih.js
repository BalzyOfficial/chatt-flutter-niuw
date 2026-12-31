// Hapus notifikasi sebuah chat begitu chat itu dibuka atau dibalas.
// tag notifikasi = id chat (id lawan bicara atau id grup), sama dengan yang dikirim fungsi push.
async function hapusNotif(chat = other) {
  if (!chat || document.visibilityState !== 'visible') return;
  if (window.Capacitor?.isNativePlatform?.()) return Capacitor.Plugins.ObrolCall.clearNotif({ tag: chat }).catch(() => {});
  const reg = await navigator.serviceWorker?.getRegistration();
  (await reg?.getNotifications({ tag: chat }))?.forEach(n => n.close());
}
const openNotif = open, sendNotif = send;
open = id => { openNotif(id); hapusNotif(id); };
send = (type, body, to = other, extra) => { hapusNotif(to); return sendNotif(type, body, to, extra); };
document.addEventListener('visibilitychange', () => hapusNotif());
window.Capacitor?.Plugins?.App?.addListener('appStateChange', ({ isActive }) => { if (isActive) setTimeout(hapusNotif, 300); });
