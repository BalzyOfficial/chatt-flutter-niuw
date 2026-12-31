// Hanya berjalan di dalam APK (Capacitor): notifikasi FCM, simpan/bagikan file, tombol kembali
if (window.Capacitor?.isNativePlatform?.()) {
  const { PushNotifications: Push, Filesystem, Share, App } = Capacitor.Plugins;
  let endpoint;
  Push.addListener('registration', async ({ value }) => {
    const { data: { session } } = await db.auth.getSession();
    if (!session) return;
    endpoint = 'fcm:' + value;
    const { error } = await db.from('push_subs').upsert({ endpoint, owner: session.user.id, sub: { fcm: value, v: 2 } });
    if (error) toast('Notifikasi belum aktif.'); else $('perm').hidden = true;
  });
  Push.addListener('registrationError', () => toast('Gagal mendaftarkan notifikasi.'));
  async function enablePush(ask) {
    let { receive: state } = await Push.checkPermissions();
    if (ask && state !== 'granted') ({ receive: state } = await Push.requestPermissions());
    if (state === 'granted') await Push.register();
    return state === 'granted';
  }
  $('perm').onclick = async () => {
    const notif = await enablePush(true);
    try { (await navigator.mediaDevices.getUserMedia({ audio: true, video: true })).getTracks().forEach(t => t.stop()); }
    catch { return toast('Izin kamera atau mikrofon ditolak.'); }
    toast(notif ? 'Semua izin aktif.' : 'Izin notifikasi ditolak.', !notif);
  };
  db.auth.getSession().then(({ data }) => { if (data.session) enablePush(false); });
  $('logout').onclick = async () => {
    if (endpoint) await db.from('push_subs').delete().eq('endpoint', endpoint);
    await db.auth.signOut();
    location.reload();
  };

  // unduhan (kontak .vcf, dokumen): simpan lalu buka menu bagikan Android
  async function saveFile(url, name, direct = true) {
    try {
      const blob = await (await fetch(url)).blob();
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
      if (direct) {
        try {
          const { folder } = await Capacitor.Plugins.ObrolCall.save({ data, name, mime: blob.type, kind: 'file' });
          return toast('Tersimpan di ' + folder, false);
        } catch {} // Android lama: lewat menu bagikan
      }
      const file = await Filesystem.writeFile({ path: name.replace(/[^\w.\- ]/g, '_') || 'file', data, directory: 'CACHE' });
      await Share.share({ title: name, files: [file.uri] });
    } catch (e) { if (!/cancel/i.test(e.message)) toast('Gagal menyimpan file.'); }
  }
  window.saveFile_ = (url, name) => saveFile(url, name, false);
  const anchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { return this.download ? void saveFile(this.href, this.download) : anchorClick.call(this); };
  document.addEventListener('click', e => {
    const a = e.target.closest('a[download]');
    if (a) { e.preventDefault(); saveFile(a.href, a.download || 'file'); }
  });

  // dibuka lagi dari notifikasi panggilan: tampilkan layar berdering
  App.addListener('appStateChange', async ({ isActive }) => {
    if (!isActive || !me || call) return;
    const { data } = await db.from('messages').select().eq('receiver', me).eq('type', 'call').is('answered_at', null)
      .gt('created_at', new Date(Date.now() - 45000).toISOString()).order('id', { ascending: false }).limit(1);
    if (data?.[0] && !call) { await loadNames([data[0].sender]); if (!call) ring(data[0]); }
  });
  App.addListener('backButton', () => {
    const top = document.querySelector('dialog[open]');
    if (top) return top.close();
    const layer = ['full', 'cam', 'view', 'gamepage', 'coretpage', 'nobar', 'profilepage', 'saluranpage', 'halaman', 'settingspage'].map($).find(n => n && !n.hidden && !n.classList.contains('kecil'));
    if (layer) { if (layer.id === 'full' || layer.id === 'cam') layer.querySelector('button').click(); else if (layer.id === 'nobar') layer.classList.contains('miring') ? layer.miring(false) : layer.kecilkan(true); else if (layer.tutup) layer.tutup(); else layer.hidden = true; return; }
    if (!$('room').hidden) return $('back').click();
    App.minimizeApp();
  });

  // panggilan berlangsung: notifikasi tetap + panggilan jalan terus saat aplikasi di latar belakang
  let inCall = false;
  setInterval(() => {
    const m = room?.stream || stream;
    if (!!m === inCall) return;
    inCall = !!m;
    Capacitor.Plugins.ObrolCall.set({ active: inCall, video: !!m?.getVideoTracks().length }).catch(() => toast('Notifikasi panggilan gagal.'));
  }, 1000);
}
