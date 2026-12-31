// Perbaikan panggilan macet, penonton status, dan foto bot. Dimuat paling akhir.

/* ---------- Panggilan: sambungan selalu siap sebelum menelepon atau mengangkat ---------- */
// PeerJS yang gagal total (mis. aplikasi dibuka tanpa internet) tidak pulih sendiri: buat ulang
function hidupkanPeer() {
  if (peer.destroyed) {
    const baru = new Peer(peer.options);
    peer.eventNames().forEach(n => peer.listeners(n).forEach(f => baru.on(n, f)));
    peer = baru;
  } else if (peer.disconnected) peer.reconnect();
}
async function peerSiap() {
  const mulai = Date.now();
  while (!peer.open && Date.now() - mulai < 8000) {
    try { hidupkanPeer(); } catch {}
    await new Promise(r => setTimeout(r, 300));
  }
  return peer.open;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) try { hidupkanPeer(); } catch {} });
addEventListener('online', () => { try { hidupkanPeer(); } catch {} });

{
  const mulaiLama = start;
  let memulai = false;
  start = async video => {
    if (call) return mulaiLama(video);
    if (memulai) return;
    memulai = true;
    try {
      const tujuan = other;
      if (!await peerSiap()) return toast('Tidak ada sambungan. Cek internet lalu coba lagi.');
      if (other === tujuan) await mulaiLama(video);
    } finally { memulai = false; }
  };
  $('voice').onclick = () => start(false);
  $('video').onclick = () => start(true);

  const deringLama = ring;
  ring = m => {
    try { hidupkanPeer(); } catch {}
    deringLama(m);
    const angkat = $('answer').onclick, token = call;
    let proses = false;
    $('answer').onclick = async () => {
      if (proses) return;
      proses = true;
      began = Date.now(); // batas 45 detik dihitung ulang sejak diangkat
      try {
        if (!await peerSiap()) return toast('Tidak ada sambungan. Cek internet lalu coba lagi.');
        if (call === token) await angkat();
      } finally { proses = false; }
    };
  };

  // penjaga: status panggilan yang tertinggal membuat tidak bisa menelepon maupun ditelepon
  let hantu = 0;
  setInterval(() => {
    const kosong = call && $('call').hidden && $('gcall').hidden && !$('tamu');
    hantu = kosong ? hantu + 1 : 0;
    if (hantu >= 4) {
      hantu = 0;
      if (room) leave(); else hangup();
      return;
    }
    // diangkat tetapi tidak pernah tersambung
    if (call && !call.native && !room && !$('call').hidden && $('answer').hidden && !since && Date.now() - began > 45000) {
      toast('Gagal tersambung.', false);
      hangup();
    }
  }, 1000);
}

/* ---------- Penonton status ---------- */
{
  const tampilLama = show;
  show = (list, i) => {
    tampilLama(list, i);
    const s = list[i], bawah = $('view').querySelector('.bawah');
    if (!s || !bawah) return;
    if (s.user_id !== me) {
      db.from('story_views').upsert({ story_id: s.id, user_id: me }, { onConflict: 'story_id,user_id', ignoreDuplicates: true }).then(() => {});
      return;
    }
    const tombol = btn('👁️ …', () => daftarPenonton(s));
    tombol.setAttribute('aria-label', 'Penonton');
    bawah.prepend(tombol);
    db.from('story_views').select('user_id').eq('story_id', s.id)
      .then(({ data, error }) => tombol.textContent = error ? '👁️ -' : `👁️ ${data.length} dilihat`);
  };
}
async function daftarPenonton(s) {
  const { data, error } = await db.from('story_views').select('user_id, created_at').eq('story_id', s.id).order('created_at', { ascending: false });
  if (error) return toast('Penonton belum aktif. Jalankan sql/penonton-saluran-bot.sql di Supabase.');
  await loadNames(data.map(x => x.user_id));
  modal(el('b', '', `Dilihat oleh ${data.length}`), ...(data.length ? data.map(x => {
    const d = el('div', 'komen'), teks = el('div');
    teks.append(el('b', '', names[x.user_id] || '?'), el('div', '', when(x.created_at)));
    d.append(ava(x.user_id), teks);
    return d;
  }) : [el('p', '', 'Belum ada yang melihat.')]));
}

/* ---------- Foto profil bot ---------- */
async function botSaya() {
  const { data } = await db.functions.invoke('bot', { body: { aksi: 'daftar' } });
  // foto ObrolBot bawaan, tidak bisa diganti
  const list = (data?.result || []).filter(b => b.username !== 'obrolbot');
  return list;
}
function tombolFotoBot(bot, sesudah) {
  const label = el('label', 'file', `🖼️ Ganti foto @${bot.username}`);
  const input = Object.assign(el('input'), { type: 'file', accept: 'image/*', hidden: true });
  input.onchange = async () => {
    const f = input.files[0];
    const path = f && await put('avatar', await shrink(f, 320));
    if (!path) return;
    const { error } = await db.rpc('set_bot_avatar', { bot: bot.id, path });
    if (error) return toast('Gagal mengganti foto bot: ' + error.message);
    await loadNames([bot.id]);
    if (profs[bot.id]) profs[bot.id].avatar = path;
    toast('Foto bot diganti.', false);
    renderList();
    sesudah?.();
  };
  label.append(input);
  return label;
}
{
  const infoLama = openProfile;
  openProfile = async id => {
    await infoLama(id);
    if (groups.has(id)) return;
    const bot = (await botSaya()).find(b => b.id === id);
    if (!bot || profilePage.hidden) return;
    const d = el('div', 'daftar');
    d.append(el('small', '', 'Pengaturan bot'), tombolFotoBot(bot, () => openProfile(id)));
    profilePage.append(d);
  };
  // tombol di chat ObrolBot
  const tombol = btn('Atur foto bot', async () => {
    const list = await botSaya();
    modal(el('b', '', 'Foto bot'), ...(list.length ? list.map(b => tombolFotoBot(b, () => $('mdlg').close())) : [el('p', '', 'Belum punya bot. Kirim /newbot dulu.')]));
  });
  tombol.hidden = true;
  $('bar').before(tombol);
  const cek = () => tombol.hidden = $('peername').textContent !== 'obrolbot';
  new MutationObserver(cek).observe($('peername'), { childList: true, characterData: true, subtree: true });
  cek();
}
