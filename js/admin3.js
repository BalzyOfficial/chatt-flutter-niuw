// Mode perbaikan, wajib update, dan blokir sementara.
gaya(`#tutup{position:fixed;inset:0;z-index:99;background:var(--bg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:28px;text-align:center}
body:has(#call:not([hidden])) #tutup{display:none}`);
{
  let admin = false, tanda = '';
  const apk = window.Capacitor?.isNativePlatform?.();
  const versiRilis = async () => Number((await (await fetch(`${SUPABASE_URL}/storage/v1/object/public/update/version.json?t=${Date.now()}`, { cache: 'no-store' })).json()).versionCode);

  function layar(judul, isi, ...tombol) {
    if ($('tutup')?.dataset.judul === judul) return;
    $('tutup')?.remove();
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    const d = el('div');
    d.id = 'tutup';
    d.dataset.judul = judul;
    d.append(el('b', '', judul), el('p', '', isi), ...tombol);
    document.body.append(d);
  }
  async function cek() {
    const { data: c } = await db.from('app_config').select().single();
    if (!c) return; // tidak ada internet atau SQL belum dijalankan
    if (apk && c.min_version && Number((await Capacitor.Plugins.App.getInfo()).build) < c.min_version) {
      const go = btn('Perbarui sekarang', async () => {
        go.disabled = true;
        go.textContent = 'Mengunduh…';
        try {
          const { status } = await Capacitor.Plugins.ObrolCall.update({ url: `${SUPABASE_URL}/storage/v1/object/public/update/obrol.apk?v=${c.min_version}` });
          go.textContent = status === 'izin' ? 'Izinkan pemasangan, lalu ketuk lagi' : 'Ketuk "Perbarui" di layar pasang';
        } catch { go.textContent = 'Gagal, coba lagi'; }
        go.disabled = false;
      }, 'go');
      return layar('Wajib diperbarui', 'Versi ini sudah tidak didukung.', go);
    }
    if (c.maintenance && !admin) return layar('Sedang perbaikan', c.message || 'Coba lagi sebentar lagi.');
    $('tutup')?.remove();
    // beri tahu pengguna yang sedang diblokir
    const { data: ban } = await db.rpc('my_ban');
    const kunci_ = ban ? String(ban.until) + ban.reason : '';
    if (ban && kunci_ !== tanda) modal(el('b', '', 'Akunmu diblokir'), el('p', '', `${ban.until ? 'Sampai ' + new Date(ban.until).toLocaleString('id-ID') : 'Tanpa batas waktu'}${ban.reason ? '. Alasan: ' + ban.reason : ''}`));
    tanda = kunci_;
  }

  async function aturAplikasi() {
    const { data: c, error } = await db.from('app_config').select().single();
    if (error) return toast('Belum aktif: jalankan sql/admin-3.sql.');
    const pesan = Object.assign(el('input'), { value: c.message, placeholder: 'Pesan saat perbaikan', maxLength: 300 });
    const minimal = Object.assign(el('input'), { type: 'number', min: 0, value: c.min_version });
    const simpan = async on => {
      const v = Number(minimal.value) || 0;
      // angka di atas versi yang dirilis akan mengunci semua orang
      if (v !== c.min_version && v > await versiRilis().catch(() => 0)) return toast('Versi minimal melebihi versi yang sudah dirilis.');
      const r = await db.rpc('admin_config', { on_maintenance: on, note: pesan.value.trim(), min_v: v });
      if (r.error) return toast(r.error.message);
      $('mdlg').close();
      toast('Pengaturan disimpan.', false);
    };
    modal(el('b', '', 'Atur aplikasi'), el('p', '', c.maintenance ? 'Mode perbaikan: AKTIF' : 'Mode perbaikan: mati'), pesan,
      el('small', '', 'Versi minimal (0 = tidak wajib)'), minimal,
      btn('Simpan', () => simpan(c.maintenance), 'go'),
      btn(c.maintenance ? 'Matikan mode perbaikan' : 'Nyalakan mode perbaikan', () => simpan(!c.maintenance)));
  }

  async function blokirSementara() {
    const { data, error } = await db.rpc('admin_users');
    if (error) return toast(error.message);
    menu(data.filter(u => u.id !== me).map(u => ['@' + u.username + (u.banned ? ' (diblokir)' : ''), () => {
      const alasan = Object.assign(el('input'), { placeholder: 'Alasan (dilihat pengguna)', maxLength: 200 });
      const pilih = (teks, hours) => btn(teks, async () => {
        const r = await db.rpc('admin_suspend', { uid: u.id, hours, why: alasan.value.trim() });
        if (r.error) return toast(r.error.message);
        $('mdlg').close();
        toast(`@${u.username} diblokir.`, false);
      });
      const buka = btn('Buka blokir', async () => {
        const r = await db.rpc('admin_ban', { uid: u.id, ban: false });
        $('mdlg').close();
        toast(r.error ? r.error.message : 'Blokir dibuka.', !!r.error);
      });
      modal(el('b', '', 'Blokir @' + u.username), alasan, pilih('1 hari', 24), pilih('7 hari', 168), pilih('30 hari', 720), pilih('Permanen', null), ...(u.banned ? [buka] : []));
    }]));
  }

  db.auth.getSession().then(async ({ data }) => {
    if (!data.session) return;
    admin = (await db.rpc('is_admin')).data === true;
    if (admin) {
      const lama = toggleMore;
      toggleMore = () => {
        lama();
        const item = (n, f) => btn(n, () => { closeMore(); f(); });
        moremenu.append(item('Atur aplikasi', aturAplikasi), item('Blokir sementara', blokirSementara));
      };
    }
    cek();
    setInterval(cek, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) cek(); });
  });
}
