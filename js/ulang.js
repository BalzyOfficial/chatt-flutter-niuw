// Sambung ulang otomatis, kartu panggilan di chat, dan panel admin.
{
  let tugas = null, dariLawan = false;
  const tersambung = () => call?.peerConnection?.connectionState === 'connected';
  const beres = () => { clearInterval(tugas); tugas = null; };

  function sambungUlang(lawan) {
    if (tugas) return;
    const mulai = Date.now();
    let coba = 0;
    tugas = setInterval(() => {
      if (!call || call.peer !== lawan) return beres();
      if (tersambung()) return beres();
      $('status').textContent = 'Menyambung ulang…';
      if (Date.now() - mulai > 60000) { beres(); toast('Panggilan terputus.', false); return hangup(); }
      if (peer.disconnected && !peer.destroyed) return peer.reconnect();
      // hanya satu sisi yang menelepon ulang supaya tidak bertabrakan
      if (peer.id > lawan && Date.now() - coba > 8000) {
        coba = Date.now();
        const lama = call;
        const baru = peer.call(lawan, stream, { metadata: { ulang: true } });
        if (baru) { bind(baru); lama.close(); }
      }
    }, 1000);
  }

  bind = c => {
    call = c;
    c.on('stream', s => {
      $('remote').srcObject = s;
      since ||= Date.now();
      $('call').classList.add('live');
      paint();
    });
    c.on('close', () => { if (call !== c) return; since ? sambungUlang(c.peer) : hangup(); });
    let buruk = 0;
    const t = setInterval(() => {
      if (call !== c || !c.peerConnection) return clearInterval(t);
      buruk = ['disconnected', 'failed'].includes(c.peerConnection.connectionState) ? buruk || Date.now() : 0;
      if (buruk && since && Date.now() - buruk > 6000) sambungUlang(c.peer);
    }, 1000);
  };

  peer.on('call', c => {
    if (!c.metadata?.ulang) return;
    if (!call || call.peer !== c.peer || !stream) return c.close();
    const lama = call;
    c.answer(stream);
    bind(c);
    lama.close();
  });
  peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => peer.disconnected && !peer.destroyed && peer.reconnect(), 2000); });
  // "selesai" membedakan telepon ditutup dengan jaringan putus
  peer.on('connection', s => s.on('data', d => {
    if (d === 'selesai' && call?.peer === s.peer) { dariLawan = true; hangup(); }
  }));
  const lama = hangup;
  hangup = () => {
    beres();
    if (!dariLawan && since && call?.peer && peer.id) {
      const s = peer.connect(call.peer, { metadata: { ring: true } });
      s.on('open', () => { s.send('selesai'); setTimeout(() => s.close(), 800); });
    }
    dariLawan = false;
    lama();
  };
  $('end').addEventListener('click', beres);
  // telepon suara di APK: status dibaca dari VoiceService
  const Call = window.Capacitor?.isNativePlatform?.() && Capacitor.Plugins.ObrolCall;
  if (Call) setInterval(async () => {
    if (!call?.native) return;
    if (JSON.parse((await Call.status()).state).ulang) $('status').textContent = 'Menyambung ulang…';
  }, 700);
}

/* Kartu panggilan di chat */
gaya(`
.kartu{display:flex;align-items:center;gap:10px;min-width:200px;padding:8px 10px;border-radius:12px;background:#8882;cursor:pointer;text-align:left}
.kartu>i{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--aksen);color:#fff}
.kartu.gagal>i{background:#e5484d}.kartu b,.kartu small{display:block;margin:0;text-align:left}.kartu small{opacity:.7;font-size:12px}
`);
{
  const lama = decorate;
  decorate = (m, d) => {
    lama(m, d);
    if (m.type !== 'call' || m.deleted_at) return;
    const span = d.querySelector(':scope>span:not(.who,.ava,.quote)'), tombol = d.querySelector('.cb');
    if (!span) return;
    const video = isVideo(m), gagal = !m.group_id && !m.answered_at;
    const kartu = el('span', 'kartu' + (gagal ? ' gagal' : '')), ik = isiIkon(el('i'), video ? 'video' : 'phone'), teks = el('span');
    const judul = m.group_id ? 'Panggilan grup' : video ? 'Panggilan video' : 'Panggilan suara';
    const ket = m.group_id ? 'Ketuk untuk gabung' : m.sender === me ? (m.answered_at ? '↗ Keluar, dijawab' : '↗ Tidak dijawab') : (m.answered_at ? '↙ Masuk, dijawab' : '↙ Tak terjawab');
    teks.append(el('b', '', judul), el('small', '', ket));
    kartu.append(ik, teks);
    kartu.onclick = e => {
      e.stopPropagation();
      if (m.group_id) return tombol?.click();
      start(video);
    };
    if (tombol) tombol.hidden = true;
    span.replaceChildren(kartu);
  };
}

/* Panel admin: hanya muncul kalau database menyatakan akun ini admin */
async function panelAdmin() {
  const [stat, user] = await Promise.all([db.rpc('admin_stats'), db.rpc('admin_users')]);
  if (stat.error || user.error) return toast('Gagal membuka panel admin.');
  const s = stat.data;
  const cari = Object.assign(el('input'), { placeholder: 'Cari username' }), daftar = el('div');
  const gambar = () => daftar.replaceChildren(...user.data.filter(u => u.username.includes(cari.value.trim().toLowerCase())).slice(0, 100).map(u => {
    const b = el('div', 'member');
    b.append(el('span', '', `@${u.username}${u.banned ? ' (diblokir)' : ''}, ${u.messages} pesan`));
    b.append(btn(u.banned ? 'Buka' : 'Blokir', () => modal(el('b', '', `${u.banned ? 'Buka blokir' : 'Blokir'} @${u.username}?`), btn('Ya', async () => {
      const { error } = await db.rpc('admin_ban', { uid: u.id, ban: !u.banned });
      if (error) return toast(error.message);
      panelAdmin();
    }, 'go'))));
    return b;
  }));
  cari.oninput = gambar;
  gambar();
  modal(el('b', '', 'Panel admin'), el('p', '', `${s.users} pengguna, ${s.groups} grup, ${s.messages} pesan, ${s.stories} status aktif`), cari, daftar);
}
db.auth.getSession().then(async ({ data }) => {
  if (!data.session || (await db.rpc('is_admin')).data !== true) return;
  const menuLama = toggleMore;
  toggleMore = () => { menuLama(); moremenu.append(btn('Panel admin', () => { closeMore(); panelAdmin(); })); };
});
