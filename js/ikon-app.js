// Ganti ikon aplikasi (hanya di APK yang memuat IkonPlugin)
{
  const PILIHAN = [['ungu', 'Ungu (asli)', '#5B46D6'], ['hijau', 'Hijau', '#00A884'], ['gelap', 'Gelap', '#111B21'], ['jingga', 'Jingga', '#F4511E']];
  const plugin = window.Capacitor?.isNativePlatform?.() && Capacitor.Plugins.Ikon;
  async function pilih() {
    let aktif;
    try { aktif = (await plugin.get()).nama; } catch { return toast('APK ini belum mendukung ganti ikon.'); }
    modal(el('b', '', 'Ganti ikon aplikasi'), el('small', '', 'Ikon di layar utama berubah setelah beberapa detik. Di sebagian HP aplikasi ikut tertutup.'),
      ...PILIHAN.map(([nama, label, warna]) => {
        const b = btn(label + (nama === aktif ? ' ✓' : ''), async () => {
          $('mdlg').close();
          try { await plugin.set({ nama }); toast('Ikon diganti.', false); }
          catch { toast('Gagal mengganti ikon.'); }
        });
        b.style.borderLeft = '14px solid ' + warna;
        return b;
      }));
  }
  if (plugin) {
    const menuLama = toggleMore;
    toggleMore = () => {
      menuLama();
      if ($('room').hidden) moremenu.append(btn('Ganti ikon aplikasi', () => { closeMore(); pilih(); }));
    };
  }
}
