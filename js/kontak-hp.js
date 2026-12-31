// Cari teman dari kontak HP, undang yang belum pakai Obrol, atau chat mereka di WhatsApp.
gaya(`
.kontakhp{display:flex;gap:6px;padding:8px 12px}.kontakhp button{flex:1;font-size:13px;border-radius:14px}
#mdlg .orang{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)}
#mdlg .orang>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
#mdlg .orang small{display:block;opacity:.65}
#mdlg .orang a,#mdlg .orang button{flex:none;font-size:13px;padding:7px 11px;border-radius:12px;background:var(--soft);color:var(--ink);text-decoration:none}
`);

// 0812… / +62 812… / 812… menjadi 62812…
function rapikanNomor(n) {
  const plus = String(n).trim().startsWith('+');
  let d = String(n).replace(/\D/g, '');
  if (!plus) {
    if (d.startsWith('00')) d = d.slice(2);
    else if (d.startsWith('0')) d = '62' + d.slice(1);
    else if (d.startsWith('8')) d = '62' + d;
  }
  return d.length >= 8 && d.length <= 15 ? d : '';
}

async function nomorSaya() {
  const { data, error } = await db.from('phones').select().eq('user_id', me).maybeSingle();
  if (error) return toast('Fitur nomor HP belum diaktifkan di server.');
  const input = Object.assign(el('input'), { type: 'tel', placeholder: '08xxxxxxxxxx', value: data ? '+' + data.phone : '', maxLength: 20 });
  const simpan = btn('Simpan', async () => {
    const phone = rapikanNomor(input.value);
    if (!phone) return toast('Nomor tidak valid.');
    const r = await db.from('phones').upsert({ user_id: me, phone });
    if (r.error) return toast(r.error.message);
    $('mdlg').close();
    toast('Nomor disimpan.', false);
  }, 'go');
  const hapus = data ? [btn('Hapus nomor saya', async () => {
    const r = await db.from('phones').delete().eq('user_id', me);
    if (r.error) return toast(r.error.message);
    $('mdlg').close();
    toast('Nomor dihapus.', false);
  })] : [];
  modal(el('b', '', 'Nomor saya'), el('p', '', 'Teman yang menyimpan nomor ini di kontak HP bisa menemukan akunmu.'), input, simpan, ...hapus);
}

function cariDariKontak() {
  const native = window.Capacitor?.isNativePlatform?.();
  if (!native) return modal(el('b', '', 'Kontak HP'), el('p', '', 'Membaca kontak hanya bisa dari aplikasi Android.'));
  modal(el('b', '', 'Cari teman dari kontak'),
    el('p', '', 'Nomor di kontak HP dikirim ke server Obrol untuk dicocokkan. Nama kontak tidak dikirim dan nomornya tidak disimpan.'),
    btn('Lanjutkan', cocokkan, 'go'));
}

async function cocokkan() {
  modal(el('b', '', 'Kontak HP'), el('p', '', 'Membaca kontak…'));
  let kontak;
  try { ({ contacts: kontak } = await Capacitor.Plugins.ObrolCall.contacts()); }
  catch { return modal(el('b', '', 'Kontak HP'), el('p', '', 'Kontak tidak bisa dibaca. Izinkan akses Kontak di pengaturan Android.')); }
  const nama = new Map();
  kontak.forEach(k => { const n = rapikanNomor(k.phone); if (n && !nama.has(n)) nama.set(n, k.name || '+' + n); });
  const semua = [...nama.keys()].slice(0, 2000);
  if (!semua.length) return modal(el('b', '', 'Kontak HP'), el('p', '', 'Tidak ada nomor di kontak.'));
  const { data, error } = await db.rpc('find_contacts', { numbers: semua });
  if (error) return modal(el('b', '', 'Kontak HP'), el('p', '', 'Belum bisa mencocokkan: ' + error.message));
  await loadNames(data.map(x => x.user_id));
  const ada = new Set(data.map(x => x.phone));
  const orang = (judul, ket, ...aksi) => {
    const baris = el('div', 'orang'), teks = el('span', '', judul);
    teks.append(el('small', '', ket));
    baris.append(teks, ...aksi);
    return baris;
  };
  const tautan = (teks, href) => Object.assign(el('a', '', teks), { href, target: '_blank', rel: 'noopener' });
  const pakai = data.map(x => orang(nama.get(x.phone), `@${names[x.user_id] || '?'} · nomor belum diverifikasi`,
    btn('Chat', () => { $('mdlg').close(); open(x.user_id); })));
  const undangan = `Yuk chat di Obrol: ${window.WEB_URL_OBROL || ''}`;
  const belum = semua.filter(n => !ada.has(n)).sort((a, b) => nama.get(a).localeCompare(nama.get(b))).slice(0, 200)
    .map(n => orang(nama.get(n), '+' + n, tautan('WhatsApp', `https://wa.me/${n}`), tautan('Undang', `https://wa.me/${n}?text=${encodeURIComponent(undangan)}`)));
  modal(el('b', '', `Di Obrol (${pakai.length})`), ...(pakai.length ? pakai : [el('p', '', 'Belum ada kontakmu yang menyimpan nomornya di Obrol.')]),
    el('b', '', 'Undang teman'), ...belum);
}

{
  const lama = renderContacts;
  renderContacts = () => {
    lama();
    const bar = el('div', 'kontakhp');
    bar.append(btn('Cari dari kontak HP', cariDariKontak, 'go'), btn('Nomor saya', nomorSaya));
    $('contacts').querySelector('.kontakhp')?.remove();
    $('contacts').prepend(bar);
  };
  if (me) renderContacts();
}
