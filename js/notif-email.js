// Memberi tahu server soal login perangkat baru dan percobaan daftar dengan email yang sudah ada.
// Kalau fungsi notif-email belum dipasang, semuanya diam saja.
{
  const panggil = body => db.functions.invoke('notif-email', { body }).catch(() => {});

  // Supabase membalas pendaftaran email yang sudah ada dengan identities kosong
  const daftarAsli = db.auth.signUp.bind(db.auth);
  db.auth.signUp = async data => {
    const hasil = await daftarAsli(data);
    const sudahAda = hasil.data?.user?.identities?.length === 0 || /already registered/i.test(hasil.error?.message || '');
    if (sudahAda) await panggil({ aksi: 'daftar', email: data.email });
    return hasil;
  };

  db.auth.getSession().then(({ data: { session } }) => {
    if (!session) return;
    try {
      let id = localStorage.getItem('perangkat');
      if (!id) localStorage.setItem('perangkat', id = crypto.randomUUID());
      const kunci = 'perangkat-dikenal:' + session.user.id;
      if (localStorage.getItem(kunci)) return;
      const ua = navigator.userAgent, model = ua.match(/Android [\d.]+; ([^;)]+)/)?.[1];
      const nama = (window.Capacitor?.isNativePlatform?.() ? 'Aplikasi Android' : 'Browser') + (model ? ` (${model.replace(/ Build.*/, '')})` : '');
      db.functions.invoke('notif-email', { body: { aksi: 'masuk', perangkat: id, nama } })
        .then(({ error }) => { if (!error) localStorage.setItem(kunci, '1'); }).catch(() => {});
    } catch {} // penyimpanan diblokir: lewati
  });
}
