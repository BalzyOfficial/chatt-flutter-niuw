const VAPID = 'BFGpVgo5YLG0V81Un00tnLrIBAYHNM1lJMPUiwmTcGDFjXNf_4Nn43q_GpXG7cRr3nh_CZy4XjAaOkS1OLicm3M';
async function subscribePush() {
  if (!('PushManager' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID });
    const { error } = await db.from('push_subs').upsert({ endpoint: sub.endpoint, owner: me, sub: sub.toJSON() });
    if (error) { await sub.unsubscribe(); toast('Notifikasi belum aktif, tekan tombol izin lagi.'); $('perm').hidden = false; }
    else $('perm').hidden = true;
  } catch { toast('Gagal mengaktifkan notifikasi.'); }
}
const askPerm = $('perm').onclick;
$('perm').onclick = async () => { await askPerm(); await subscribePush(); };

const pushed = new Set(), b4Receive = receive;
receive = async m => {
  await b4Receive(m);
  if (m.sender !== me || pushed.has(m.id) || Date.now() - new Date(m.created_at) > 30000) return;
  pushed.add(m.id);
  db.functions.invoke('push', { body: { id: m.id } });
};

const logout = $('logout').onclick;
$('logout').onclick = async () => {
  const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager.getSubscription();
  if (sub) { await db.from('push_subs').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
  logout();
};

db.auth.getSession().then(async ({ data: { session } }) => {
  if (!session) return;
  me = session.user.id;
  await subscribePush();
  // aplikasi dibuka dari notifikasi panggilan: tampilkan lagi layar berdering
  const { data } = await db.from('messages').select().eq('receiver', me).eq('type', 'call').is('answered_at', null)
    .gt('created_at', new Date(Date.now() - 45000).toISOString()).order('id', { ascending: false }).limit(1);
  if (data?.[0] && !call) { await loadNames([data[0].sender]); if (!call) ring(data[0]); }
});
