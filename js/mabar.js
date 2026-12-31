// Mabar onmic (Tebak Kata, Adu Hitung), hadiah koin, dan streak api chat. Dimuat paling akhir.
document.head.insertAdjacentHTML('beforeend', `<style>
#mabar{position:fixed;inset:0;z-index:9;max-width:640px;margin:auto;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);padding-bottom:env(safe-area-inset-bottom)}
#mabar[hidden],#mabar [hidden]{display:none!important}
#mabar header{flex:none;padding-top:calc(env(safe-area-inset-top) + 10px)}
#mb-isi{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:14px;text-align:center}
#mb-pemain{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
#mb-pemain span{padding:6px 12px;border-radius:99px;background:var(--soft)}
#mb-soal{font-size:32px;font-weight:800;min-height:80px;display:grid;place-items:center}
#mb-form{display:flex;gap:8px}
#mb-form input{flex:1;min-width:0;font-size:17px}
[data-api]::after{content:" 🔥" attr(data-api);font-size:.85em;font-weight:700;color:#ff7a1a}
</style>`);

{
  /* ---------- Streak api ----------
     Dihitung dan disimpan server (sql/streak-api.sql), jadi aman walau aplikasi dihapus. */
  let api = new Map(), pemilik = null, pesanAkhir = 0, memuat = false;
  const pasang = (node, n) => { if (!node) return; n ? node.dataset.api = n : delete node.dataset.api; };
  function tampilApi() {
    if (pemilik !== me) api = new Map();
    const perNama = new Map([...api].map(([id, a]) => [groups.get(id)?.name || names[id], a.jumlah]));
    $('list').querySelectorAll('.row b').forEach(b => pasang(b, perNama.get(b.textContent)));
    pasang($('peername'), api.get(other)?.jumlah);
  }
  async function muatApi() {
    if (!me || memuat) return;
    memuat = true;
    const akun = me;
    try {
      const { data, error } = await db.rpc('api_saya');
      if (error) console.warn('Jalankan sql/streak-api.sql:', error.message);
      else if (akun === me) { pemilik = akun; api = new Map(data.map(x => [x.lawan, x])); tampilApi(); }
    } finally { memuat = false; }
  }
  async function pulihkan(id) {
    const { data, error } = await db.rpc('api_pulihkan', { id_lawan: id });
    if (error) return toast(error.message);
    toast(`Api dipulihkan. Sisa ${data}x`, false);
    muatApi();
  }
  const daftarLama = renderList;
  renderList = () => {
    daftarLama();
    tampilApi();
    const id = msgs.reduce((n, m) => Math.max(n, m.id), 0);
    if (id !== pesanAkhir || pemilik !== me) { pesanAkhir = id; muatApi(); }
  };
  const bukaLama = open;
  open = id => {
    bukaLama(id);
    tampilApi();
    const a = api.get(id);
    if (a?.hilang && a.pulih) toast('Api putus. Pulihkan lewat menu titik tiga.', false);
  };
  setInterval(muatApi, 60000);

  /* ---------- Ruang mabar ---------- */
  const KATA = 'gajah,pesawat,nasi goreng,sepeda,kulkas,dokter,hujan,pantai,gitar,sekolah,bakso,kucing,payung,jerapah,televisi,guru,durian,kereta,sandal,bulan,semut,bioskop,martabak,helm,cermin,nelayan,kompor,pelangi'.split(',');
  const JUDUL = { kata: 'Tebak Kata', hitung: 'Adu Hitung' };
  const view = el('section');
  view.id = 'mabar';
  view.hidden = true;
  view.innerHTML = `<header><button id="mb-tutup" type="button" aria-label="Kembali">${ikon('back')}</button><b id="mb-judul"></b></header>
<div id="mb-isi">
  <small id="mb-aturan"></small>
  <div id="mb-pemain"></div>
  <button id="mb-mic" type="button"></button>
  <div id="mb-soal" aria-live="polite"></div>
  <div id="mb-info" aria-live="polite"></div>
  <form id="mb-form"><input id="mb-jawab" autocomplete="off" maxlength="40" placeholder="Jawabanmu"><button class="go">Jawab</button></form>
  <button id="mb-mulai" type="button" class="go">Mulai ronde</button>
  <b id="mb-koin"></b>
</div>`;
  document.body.append(view);

  let ruang = null, suara = null; // suara: { mic, peer, panggilan: Map, audio: Map }
  const pemain = () => Object.entries(ruang.channel.presenceState())
    .map(([k, v]) => ({ k, ...v.at(-1) })).sort((a, b) => a.sejak - b.sejak || (a.k < b.k ? -1 : 1));
  const namaDari = k => String(pemain().find(x => x.k === k)?.nama || 'teman').slice(0, 30);
  const tuanRumah = () => pemain()[0]?.k === ruang.saya;
  const siar = (event, payload) => ruang.channel.send({ type: 'broadcast', event, payload });
  const lacak = () => ruang?.channel.track({ sejak: ruang.sejak, nama: myUsername, pid: suara?.peer.id || null });

  function koin(tambah = 0) {
    let k = 1000000;
    try { const s = localStorage.getItem('koin:' + me); if (s !== null && Number.isFinite(+s)) k = +s; } catch {}
    k += tambah;
    if (tambah) {
      try { localStorage.setItem('koin:' + me, k); } catch {}
      Promise.resolve(db.from('skor_game').upsert({ user_id: me, koin: k, diubah: new Date().toISOString() })).catch(() => {});
    }
    $('mb-koin').textContent = k.toLocaleString('id-ID') + ' koin';
  }

  function gambar() {
    if (!ruang) return;
    const p = pemain(), s = ruang.soal;
    $('mb-pemain').replaceChildren(...p.map(x => el('span', '', (x.pid ? '🎙️ ' : '🔇 ') + String(x.nama || 'teman').slice(0, 30))));
    $('mb-mic').textContent = suara ? 'Matikan mic' : 'Onmic (bicara dan dengar)';
    $('mb-mulai').hidden = !!s || !p.length || !tuanRumah();
    $('mb-mulai').disabled = p.length < 2;
    const pemberi = s && ruang.jenis === 'kata' && s.giliran === ruang.saya;
    $('mb-form').hidden = !s || pemberi;
    $('mb-soal').textContent = !s ? (p.length < 2 ? 'Menunggu teman…' : 'Siap mabar')
      : ruang.jenis === 'hitung' ? `${s.a} × ${s.b} + ${s.c}`
      : pemberi ? KATA[s.i] : `${namaDari(s.giliran)} memberi petunjuk`;
  }

  /* ---------- Suara: tiap pasangan yang onmic tersambung langsung ---------- */
  function putarSuara(c) {
    suara.panggilan.set(c.peer, c);
    c.on('stream', aliran => {
      if (!suara) return;
      let a = suara.audio.get(c.peer);
      if (!a) suara.audio.set(c.peer, a = new Audio());
      a.srcObject = aliran;
      a.play().catch(() => {});
    });
    c.on('close', () => suara?.panggilan.delete(c.peer));
  }
  function sambungkan() {
    if (!suara?.peer.id) return;
    for (const x of pemain()) // id lebih besar yang menelepon, supaya tidak dobel
      if (x.pid && x.pid < suara.peer.id && !suara.panggilan.has(x.pid)) {
        const c = suara.peer.call(x.pid, suara.mic);
        if (c) putarSuara(c);
      }
  }
  function micMati() {
    const s = suara;
    suara = null;
    if (!s) return;
    s.mic.getTracks().forEach(t => t.stop());
    s.audio.forEach(a => a.srcObject = null);
    s.peer.destroy();
  }
  let memintaMic = false;
  async function micNyala() {
    if (memintaMic) return;
    memintaMic = true;
    const r = ruang;
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (ruang !== r) return mic.getTracks().forEach(t => t.stop());
      const s = suara = { mic, peer: new Peer({ config: peer.options.config }), panggilan: new Map(), audio: new Map() };
      s.peer.on('open', () => { if (suara === s) { lacak(); sambungkan(); } });
      s.peer.on('call', c => { if (suara === s) { putarSuara(c); c.answer(mic); } });
      s.peer.on('error', () => toast('Suara ke salah satu pemain gagal tersambung.'));
      gambar();
    } catch { toast('Izinkan akses mikrofon.'); }
    finally { memintaMic = false; }
  }

  function keluar() {
    micMati();
    if (ruang) db.removeChannel(ruang.channel);
    ruang = null;
    view.hidden = true;
  }
  function masuk(kode, jenis) {
    keluar();
    const saya = me + ':' + Math.random().toString(36).slice(2);
    const channel = db.channel('mabar:' + kode, { config: { presence: { key: saya }, broadcast: { self: true } } });
    const r = ruang = { channel, saya, jenis, sejak: Date.now(), soal: null, ronde: 0, ikut: false };
    view.hidden = false;
    $('mb-judul').textContent = JUDUL[jenis];
    $('mb-aturan').textContent = jenis === 'kata'
      ? 'Onmic, jelaskan katanya tanpa menyebutnya. Penebak tercepat +500, pemberi petunjuk +300, peserta lain +100 koin.'
      : 'Hitung secepatnya sambil onmic. Tercepat +500, peserta lain yang menjawab +100 koin.';
    $('mb-info').textContent = 'Menghubungkan…';
    koin();
    const terima = (event, fn) => channel.on('broadcast', { event }, ({ payload }) => { if (ruang === r && payload) fn(payload); });
    channel.on('presence', { event: 'sync' }, () => {
      if (ruang !== r) return;
      // pemain baru menerima ronde yang sedang jalan
      if (r.soal && tuanRumah()) siar('soal', r.soal);
      sambungkan();
      gambar();
    });
    terima('soal', s => {
      if (s.ronde <= r.ronde) return;
      r.ronde = s.ronde; r.soal = s; r.ikut = false; r.selesai = false;
      $('mb-info').textContent = '60 detik, mulai!';
      $('mb-jawab').value = '';
      gambar();
    });
    terima('jawab', x => {
      const s = r.soal;
      if (!s || x.ronde !== s.ronde) return;
      const teks = String(x.teks).slice(0, 40);
      $('mb-info').textContent = `${namaDari(x.k)}: ${teks}`;
      if (!tuanRumah() || r.selesai || (jenis === 'kata' && x.k === s.giliran)) return;
      const benar = jenis === 'kata' ? teks.trim().toLowerCase() === KATA[s.i] : Number(teks) === s.a * s.b + s.c;
      if (benar) { r.selesai = true; siar('hasil', { ronde: s.ronde, k: x.k }); }
    });
    terima('hasil', x => {
      const s = r.soal;
      if (!s || x.ronde !== s.ronde) return;
      r.soal = null;
      const dapat = x.k === saya ? 500 : jenis === 'kata' && s.giliran === saya && x.k ? 300 : r.ikut ? 100 : 0;
      if (dapat) { koin(dapat); toast(`Hadiah +${dapat} koin`, false); }
      const jawaban = jenis === 'kata' ? KATA[s.i] : s.a * s.b + s.c;
      gambar();
      $('mb-info').textContent = `${x.k ? namaDari(x.k) + ' menang!' : 'Waktu habis.'} Jawabannya: ${jawaban}`;
    });
    channel.subscribe(status => {
      if (ruang !== r) return;
      if (status === 'SUBSCRIBED') { lacak(); $('mb-info').textContent = ''; }
      if (status === 'CHANNEL_ERROR') $('mb-info').textContent = 'Sambungan terputus. Keluar lalu masuk lagi.';
    });
    gambar();
  }

  const acak = n => Math.floor(Math.random() * n);
  $('mb-mulai').onclick = () => {
    const p = pemain();
    if (p.length < 2) return;
    const ronde = ruang.ronde + 1;
    siar('soal', { ronde, giliran: p[ronde % p.length].k, i: acak(KATA.length), a: 3 + acak(10), b: 3 + acak(10), c: acak(50), batas: Date.now() + 60000 });
  };
  $('mb-form').onsubmit = e => {
    e.preventDefault();
    const teks = $('mb-jawab').value.trim();
    if (!teks || !ruang?.soal) return;
    ruang.ikut = true;
    siar('jawab', { ronde: ruang.soal.ronde, k: ruang.saya, teks });
    $('mb-jawab').value = '';
  };
  $('mb-mic').onclick = () => { if (suara) { micMati(); lacak(); gambar(); } else micNyala(); };
  $('mb-tutup').onclick = keluar;
  $('logout').addEventListener('click', keluar);
  setInterval(() => {
    if (!ruang) return;
    // panggilan biasa masuk: keluar dari ruang supaya mic tidak bentrok
    if (['call', 'gcall'].some(id => $(id) && !$(id).hidden)) return keluar();
    const s = ruang.soal;
    if (s && !ruang.selesai && tuanRumah() && Date.now() > s.batas) { ruang.selesai = true; siar('hasil', { ronde: s.ronde, k: null }); }
  }, 1000);

  for (const [j, nama] of Object.entries(JUDUL))
    obrolBareng.daftar({ awalan: 'obrol-' + j, tombol: 'Gabung mabar ' + nama, buka: kode => masuk(kode, j) });
  window.gameMabar = j => obrolBareng.undang('obrol-' + j, `Ayo mabar ${JUDUL[j]}, onmic!`, kode => masuk(kode, j));
}

// Empat Sejajar (main.html): 2 pemain, teman tanpa akun/APK cukup membuka tautan.
{
  const view = el('section');
  view.hidden = true;
  view.style.cssText = 'position:fixed;inset:0;z-index:9;max-width:640px;margin:auto;flex-direction:column;background:var(--bg);color:var(--ink)';
  const tutup = btn('Tutup game', () => { view.hidden = true; view.style.display = 'none'; view.querySelector('iframe')?.remove(); });
  tutup.style.marginTop = 'calc(env(safe-area-inset-top) + 8px)';
  view.append(tutup);
  document.body.append(view);
  const kodeBaru = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => (n % 36).toString(36)).join('');
  function buka(kode) {
    view.querySelector('iframe')?.remove();
    const f = el('iframe');
    f.allow = 'microphone; web-share; clipboard-write';
    f.style.cssText = 'flex:1;border:0;width:100%';
    f.src = `${kode.endsWith('-perang') ? 'perang' : 'main'}.html?nama=${encodeURIComponent(myUsername)}#${kode}`;
    view.append(f);
    view.hidden = false;
    view.style.display = 'flex';
  }
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== view.querySelector('iframe')?.contentWindow || !e.data?.empat) return;
    const tambah = e.data.empat === 'menang' ? 500 : 100;
    let k = 1000000;
    try { const s = localStorage.getItem('koin:' + me); if (s !== null && Number.isFinite(+s)) k = +s; localStorage.setItem('koin:' + me, k + tambah); } catch {}
    Promise.resolve(db.from('skor_game').upsert({ user_id: me, koin: k + tambah, diubah: new Date().toISOString() })).catch(() => {});
    toast(`Hadiah +${tambah} koin`, false);
  });
  $('logout').addEventListener('click', tutup.onclick);
  const DUEL = [['empat', 'Empat Sejajar', ''], ['kotak', 'Kotak-kotak', '-kotak'], ['perang', 'Zona Terakhir', '-perang'], ['ular', 'Ular Tangga', '-ular']];
  for (const [j, nama, ekor] of DUEL)
    obrolBareng.daftar({ awalan: 'obrol-' + j, tombol: 'Gabung ' + nama, buka: kode => buka(kode + ekor) });
  window.gameDuel = (j, diChat) => {
    const [, nama, ekor] = DUEL.find(x => x[0] === j), kode = kodeBaru();
    if (diChat) {
      const url = new URL(`${j === 'perang' ? 'perang' : 'main'}.html#${kode}${ekor}`, window.WEB_URL_OBROL || location.href).href;
      send('text', `Lawan aku main ${nama}! ${url}\nobrol-${j}:${kode}`);
    }
    buka(kode + ekor);
  };
}
