// Tambahan admin: pengumuman, laporan pengguna, statistik harian, hapus status.
async function pengumuman(users) {
  const teks = Object.assign(el('textarea'), { placeholder: 'Isi pengumuman…', maxLength: 1000 });
  const tombol = btn('Kirim ke semua', async () => {
    const isi = teks.value.trim(), tujuan = users.filter(u => u.id !== me && !u.banned);
    if (!isi) return toast('Tulis pengumumannya dulu.');
    tombol.disabled = true;
    for (const u of tujuan) await send('text', '📢 *Pengumuman*\n' + isi, u.id);
    $('mdlg').close();
    toast(`Pengumuman diproses untuk ${tujuan.length} pengguna.`, false);
  }, 'go');
  modal(el('b', '', 'Pengumuman'), teks, tombol);
}

async function menuAdmin() {
  const [u, hari, lapor] = await Promise.all([db.rpc('admin_users'), db.rpc('admin_today'), db.from('reports').select().order('id', { ascending: false }).limit(50)]);
  if (u.error) return toast('Gagal membuka menu admin.');
  const users = u.data, nama = id => users.find(x => x.id === id)?.username || '?';
  const baris = (teks, tombol, fn) => {
    const d = el('div', 'member');
    d.append(el('span', '', teks), btn(tombol, fn));
    return d;
  };
  const isi = [el('b', '', 'Alat admin')];
  if (hari.data) isi.push(el('p', '', `24 jam terakhir: ${hari.data.messages} pesan dari ${hari.data.senders} pengguna`));
  isi.push(btn('📢 Kirim pengumuman', () => pengumuman(users), 'go'),
    btn('🧹 Hapus status pengguna', () => menu(users.map(x => ['@' + x.username, () => modal(el('b', '', `Hapus semua status @${x.username}?`), btn('Ya', async () => {
      const { error } = await db.rpc('admin_clear_stories', { uid: x.id });
      $('mdlg').close();
      toast(error ? 'Gagal menghapus.' : 'Status dihapus.', !!error);
    }, 'go'))]))));
  if (lapor.error) isi.push(el('p', '', 'Laporan belum aktif (SQL belum dijalankan).'));
  else isi.push(el('b', '', `Laporan (${lapor.data.length})`), ...lapor.data.map(r => baris(`@${nama(r.reporter)} melaporkan @${nama(r.target)}: ${r.reason}`, 'Selesai', async () => {
    await db.from('reports').delete().eq('id', r.id);
    menuAdmin();
  })));
  modal(...isi);
}

db.auth.getSession().then(async ({ data }) => {
  if (!data.session || (await db.rpc('is_admin')).data !== true) return;
  const lama = toggleMore;
  toggleMore = () => { lama(); moremenu.append(btn('Alat admin', () => { closeMore(); menuAdmin(); })); };
});

/* Tombol Laporkan di info kontak */
{
  const lama = openProfile;
  openProfile = async id => {
    await lama(id);
    if (groups.has(id) || id === me) return;
    const kotak = el('div', 'daftar');
    kotak.append(btn('⚠️ Laporkan', () => {
      const alasan = Object.assign(el('textarea'), { placeholder: 'Alasan laporan', maxLength: 500 });
      modal(el('b', '', `Laporkan ${names[id] || ''}`), alasan, btn('Kirim laporan', async () => {
        if (alasan.value.trim().length < 3) return toast('Tulis alasannya.');
        const { error } = await db.from('reports').insert({ target: id, reason: alasan.value.trim() });
        $('mdlg').close();
        toast(error ? 'Laporan belum bisa dikirim.' : 'Laporan terkirim.', !!error);
      }, 'go'));
    }, 'bahaya'));
    profilePage.append(kotak);
  };
}
