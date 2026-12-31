// Info kontak/grup lengkap, foto pengirim di grup, tombol silang, dan perapian tampilan.
gaya(`
#mdlg .card,#dlg .card,#cdlg .card{position:relative;padding-top:52px}
.tutupx{position:absolute!important;top:10px;right:10px;width:36px!important;height:36px;min-height:0!important;padding:0!important;border-radius:50%!important;display:grid;place-items:center;justify-content:center!important;background:var(--soft)!important}
.silang{flex:none;width:34px;height:34px;padding:0;border-radius:50%}
.msg.grp{margin-left:38px;position:relative}.msg.grp>.ava{position:absolute;left:-38px;top:0;width:30px;height:30px;font-size:13px;cursor:pointer}
#list .row,#stories .row,#calls .row,#contacts .row{margin:0 6px;border-radius:16px;min-height:68px;border:0}
#home nav button{font-weight:600}
#bar{gap:6px;padding-left:8px;padding-right:8px}#bar>button{width:44px;min-width:44px;height:44px;padding:0;flex:none}
#room header button{background:none;width:42px;height:42px;padding:0;flex:none;border-radius:50%}#room #peername{flex:1;min-width:0}
#profilepage .aksiprofil{display:grid;grid-template-columns:repeat(auto-fit,minmax(68px,1fr));gap:8px;padding:12px}
#profilepage .aksiprofil button{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 4px;border-radius:16px;font-size:12px;background:var(--soft);color:var(--ink)}
#profilepage .aksiprofil svg{color:var(--aksen)}
#profilepage .daftar{display:flex;flex-direction:column;padding:6px 12px;border-top:8px solid var(--soft)}
#profilepage .daftar>small{padding:8px 4px;opacity:.65}
#profilepage .daftar>button,#profilepage .daftar>label{display:flex;align-items:center;justify-content:flex-start;gap:14px;text-align:left;background:none;color:var(--ink);padding:13px 4px;border-radius:12px;width:100%}
#profilepage .daftar .ava{width:40px;height:40px;font-size:16px}#profilepage .daftar span:not(.ava){flex:1}#profilepage .daftar .ava{flex:none}
#profilepage .bahaya{color:#e5484d!important}
`);

/* Foto pengirim di sisi kiri pesan grup */
{
  const lama = bubble;
  bubble = m => {
    if (hidden.has(m.id)) return;
    lama(m);
    const d = $('log').querySelector(`[data-id="${m.id}"]`);
    if (!d || !m.group_id || m.sender === me || m.type === 'system') return;
    const foto = ava(m.sender);
    foto.onclick = e => { e.stopPropagation(); openProfile(m.sender); };
    d.classList.add('grp');
    d.prepend(foto);
  };
}

/* Halaman info kontak dan grup */
openProfile = async id => {
  await loadNames([id]);
  const g = groups.get(id);
  if (g) await loadNames(g.members.map(m => m.user_id));
  const admin = g?.members.find(x => x.user_id === me)?.admin;
  let blokir = false;
  if (!g) blokir = !!(await db.from('blocks').select().eq('blocked', id)).data?.length;

  const top = el('header'), back = isiIkon(btn('', closeProfile), 'back');
  back.setAttribute('aria-label', 'Kembali');
  back.style.cssText = 'background:none;color:white;padding:0 10px';
  top.append(back, el('b', '', g ? 'Info grup' : 'Info kontak'));
  const hero = el('div', 'profilehero');
  hero.append(ava(id), el('b', '', names[id] || 'Pengguna'), el('span', '', g ? `Grup, ${g.members.length} anggota` : profs[id]?.bio || 'Belum ada info'));

  const chat = () => { closeProfile(); if (other !== id || $('room').hidden) open(id); };
  const deretan = el('div', 'aksiprofil');
  const bulat = (ik, teks, fn) => deretan.append(isiIkon(btn('', fn), ik, teks));
  bulat('chat', 'Chat', chat);
  bulat('phone', 'Suara', () => { chat(); $('voice').click(); });
  bulat('video', 'Video', () => { chat(); $('video').click(); });
  bulat('search', 'Cari', () => { closeProfile(); search(id); });

  const bagian = judul => { const d = el('div', 'daftar'); if (judul) d.append(el('small', '', judul)); return d; };
  const item = (kotak, teks, fn, kelas) => kotak.append(btn(teks, fn, kelas));
  const ubah = async (nama, args) => {
    const { error } = await db.rpc(nama, { gid: id, ...args });
    if (error) return toast(error.message);
    $('mdlg').close();
    await loadGroups();
    if (groups.has(id)) openProfile(id); else closeProfile();
  };
  const yakin = (tanya, fn) => modal(el('b', '', tanya), btn('Ya', fn, 'go'));
  const isian = (judul, nilai, fn) => {
    const i = Object.assign(el('input'), { value: nilai, maxLength: 50, autocapitalize: 'none' });
    modal(el('b', '', judul), i, btn('Simpan', () => i.value.trim() ? fn(i.value.trim()) : toast('Masih kosong.'), 'go'));
  };

  const umum = bagian();
  item(umum, isMuted(id) ? '🔔 Bunyikan notifikasi' : '🔕 Bisukan notifikasi', () => { closeProfile(); muteMenu(id); });
  item(umum, '📤 Ekspor chat', () => ekspor(id));
  const kotak = [umum];

  if (g) {
    if (admin) {
      item(umum, '✏️ Ganti nama grup', () => isian('Nama grup', g.name, v => ubah('update_group', { gname: v })));
      const label = el('label', 'file', '🖼️ Ganti foto grup'), f = Object.assign(el('input'), { type: 'file', accept: 'image/*', hidden: true });
      f.onchange = async () => {
        const path = f.files[0] && await put('avatar', await shrink(f.files[0], 320));
        if (path) ubah('update_group', { gavatar: path });
      };
      label.append(f);
      umum.append(label);
    }
    const anggota = bagian(`${g.members.length} anggota`);
    if (admin) item(anggota, '➕ Tambah anggota', () => isian('Username anggota baru', '', v => ubah('add_member', { uname: v.toLowerCase() })));
    g.members.forEach(m => {
      const uid = m.user_id, b = btn('', () => {
        if (uid === me) return;
        const pilihan = [['Kirim pesan', () => { closeProfile(); open(uid); }], ['Lihat info', () => openProfile(uid)]];
        if (admin && !m.admin) pilihan.push(['Jadikan admin', () => ubah('make_admin', { uid })], ['Keluarkan', () => yakin(`Keluarkan ${names[uid]}?`, () => ubah('remove_member', { uid }))]);
        menu(pilihan);
      });
      b.append(ava(uid), el('span', '', uid === me ? 'Kamu' : names[uid] || 'Pengguna'), el('small', '', m.admin ? 'Admin' : ''));
      anggota.append(b);
    });
    const keluar = bagian();
    item(keluar, '🚪 Keluar dari grup', () => yakin(`Keluar dari grup ${g.name}?`, () => ubah('remove_member', { uid: me })), 'bahaya');
    kotak.push(anggota, keluar);
  } else {
    const bahaya = bagian();
    item(bahaya, blokir ? '✅ Buka blokir' : '🚫 Blokir', () => yakin(`${blokir ? 'Buka blokir' : 'Blokir'} ${names[id]}?`, async () => {
      const { error } = blokir ? await db.from('blocks').delete().eq('blocker', me).eq('blocked', id) : await db.from('blocks').insert({ blocked: id });
      $('mdlg').close();
      if (error) return toast(error.message);
      openProfile(id);
    }), 'bahaya');
    kotak.push(bahaya);
  }
  profilePage.replaceChildren(top, hero, deretan, ...kotak);
  profilePage.hidden = false;
};
groupInfo = id => openProfile(id);
$('peername').onclick = () => openProfile(other);
