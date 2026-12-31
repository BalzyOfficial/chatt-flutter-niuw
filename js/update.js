// Cek versi baru APK. Pemasangan tetap harus disetujui pengguna (aturan Android).
if (window.Capacitor?.isNativePlatform?.()) {
  const base = SUPABASE_URL + '/storage/v1/object/public/update/';
  let asked = 0;
  async function checkUpdate() {
    if (call || Date.now() - asked < 3600000 || document.querySelector('dialog[open]')) return;
    try {
      const res = await fetch(base + 'version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return;
      const latest = Number((await res.json()).versionCode);
      if (!(latest > Number((await Capacitor.Plugins.App.getInfo()).build))) return;
      asked = Date.now();
      offerUpdate(base + 'obrol.apk?v=' + latest);
    } catch {} // tidak ada internet: coba lagi nanti
  }
  // unduh di dalam aplikasi lalu langsung ke layar pasang
  const Native = Capacitor.Plugins.ObrolCall;
  let percent;
  Native.addListener('updateProgress', e => { if (percent) percent.textContent = `Mengunduh… ${e.percent}%`; });
  function offerUpdate(url) {
    percent = el('p', '', 'Diunduh dan dipasang langsung dari aplikasi.');
    const go = btn('Perbarui sekarang', async () => {
      go.disabled = true;
      percent.textContent = 'Mengunduh…';
      try {
        const { status } = await Native.update({ url });
        percent.textContent = status === 'izin'
          ? 'Aktifkan "Izinkan dari sumber ini", kembali ke Obrol, lalu ketuk Perbarui lagi.'
          : 'Ketuk "Perbarui" di layar pasang.';
      } catch { percent.textContent = 'Gagal mengunduh. Cek internet lalu coba lagi.'; }
      go.disabled = false;
    }, 'go');
    modal(el('b', '', 'Versi baru tersedia'), percent, go);
  }
  setTimeout(checkUpdate, 3000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
}
