// Game suit & dadu lawan HP, dengan koin mainan (tidak bisa dibeli atau diuangkan).
document.head.insertAdjacentHTML('beforeend', `<style>
#gamepage{position:fixed;inset:0;z-index:9;max-width:640px;margin:auto;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);padding-bottom:env(safe-area-inset-bottom)}
#gamepage header{flex:none;padding-top:calc(env(safe-area-inset-top) + 10px)}
#gm-isi{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;align-items:center;gap:16px;text-align:center}
#gm-isi>*{flex:none}
#gm-koin{font-size:30px;font-weight:800}
.gm-baris{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.gm-baris button.on{background:#00a884;color:#fff}
.gm-arena{display:flex;gap:30px;justify-content:center;align-items:flex-start;min-height:150px}
.gm-arena figure{margin:0;width:110px;display:flex;flex-direction:column;align-items:center;gap:14px}
.gm-tangan{font-size:74px;line-height:1.3}
.gm-tangan.putar{animation:gm-putar .35s linear infinite}
@keyframes gm-putar{to{transform:rotateY(360deg) rotate(360deg)}}
.gm-kubus{width:80px;height:80px;margin:10px;position:relative;transform-style:preserve-3d;transition:transform 1.4s cubic-bezier(.2,.8,.3,1)}
.gm-sisi{position:absolute;inset:0;display:grid;grid-template:repeat(3,1fr)/repeat(3,1fr);padding:9px;border-radius:14px;background:#fff;border:2px solid #cfd6da;box-sizing:border-box;backface-visibility:hidden}
.gm-sisi i{width:14px;height:14px;border-radius:50%;background:#111b21;place-self:center}
#gm-hasil{font-size:20px;font-weight:700;min-height:28px}
#gm-main{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
#gm-main button{font-size:17px;padding:12px 18px}
#gm-lawan{font-weight:600}
.gm-nilai{width:100%;max-width:340px;display:flex;justify-content:space-between;gap:10px;padding:8px 12px;border-radius:10px;background:var(--soft)}
#gm-taruhan{display:flex;flex-direction:column;gap:8px;align-items:center}
#gm-taruhan[hidden]{display:none}
#gm-jumlah{width:160px;text-align:center;font-size:18px}
body:has(#call:not([hidden])) #gamepage,body:has(#gcall:not([hidden])) #gamepage{display:none}
</style>`);

// window.obrolBareng: undangan ruang (game, papan) lewat pesan chat
{
  const jenis = []; // { awalan, tombol, buka }
  const kodeBaru = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => (n % 36).toString(36)).join('');
  const bubbleSebelum = bubble;
  bubble = m => {
    bubbleSebelum(m);
    if (m.type !== 'text') return;
    for (const j of jenis) {
      const kode = m.body.match(new RegExp(j.awalan + ':([a-z0-9]{12})'))?.[1];
      const d = kode && $('log').querySelector(`[data-id="${m.id}"]`);
      if (d) d.querySelector(':scope>small:last-of-type')?.before(btn(j.tombol, e => { e?.stopPropagation(); j.buka(kode); }, 'go nb-gabung'));
    }
  };
  window.obrolBareng = {
    daftar: j => jenis.push(j),
    undang(awalan, teks, buka) {
      const kode = kodeBaru();
      send('text', `${teks}\n${awalan}:${kode}`);
      buka(kode);
    }
  };
}

{
  const AWAL = 1000000, BIAYA = 10;
  const TANGAN = [['✊', 'Batu'], ['✋', 'Kertas'], ['✌️', 'Gunting']];
  // letak titik pada kotak 3x3 untuk angka 1..6, dan putaran kubus agar angka itu di depan
  const TITIK = [[5], [3, 7], [3, 5, 7], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];
  const SISI = ['', 'rotateY(90deg)', 'rotateX(90deg)', 'rotateX(-90deg)', 'rotateY(-90deg)', 'rotateY(180deg)'];
  const HADAP = [[0, 0], [0, -90], [-90, 0], [90, 0], [0, 90], [0, 180]];

  const view = el('section');
  view.id = 'gamepage';
  view.hidden = true;
  view.innerHTML = `<header><button id="gm-tutup" type="button" aria-label="Kembali">${ikon('back')}</button><b>Game</b></header>
<div id="gm-isi">
  <div><div id="gm-koin"></div><small>Koin mainan. Suit ${BIAYA} koin per putaran, dadu pasang sendiri. Menang dapat 2x, seri koin kembali.</small></div>
  <div class="gm-baris" id="gm-pilih"></div>
  <div id="gm-lawan"></div>
  <button id="gm-mic" type="button" hidden>Onmic</button>
  <div id="gm-taruhan">
    <label for="gm-jumlah">Pasang koin</label>
    <input id="gm-jumlah" type="number" inputmode="numeric" min="1" step="1" value="10">
    <div class="gm-baris" id="gm-cepat"></div>
  </div>
  <div class="gm-arena" id="gm-arena"></div>
  <div id="gm-hasil" aria-live="polite"></div>
  <div id="gm-main"></div>
</div>`;
  document.body.append(view);

  const acak = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const kunci = () => 'koin:' + me;
  let koin = AWAL, sibuk = false, mode = 'suit', ronde = 0, gulir = 0;
  const muat = () => {
    try {
      const s = localStorage.getItem(kunci());
      koin = s !== null && Number.isFinite(+s) ? +s : AWAL;
    } catch { /* penyimpanan tidak tersedia: koin hanya selama aplikasi terbuka */ }
  };
  const simpan = () => { try { localStorage.setItem(kunci(), koin); } catch {} };
  const tampilKoin = () => { $('gm-koin').textContent = koin.toLocaleString('id-ID') + ' koin'; };

  function kubus() {
    const k = el('div', 'gm-kubus');
    k.append(...TITIK.map((titik, i) => {
      const s = el('div', 'gm-sisi');
      s.style.transform = `${SISI[i]} translateZ(40px)`;
      s.append(...titik.map(p => {
        const d = el('i');
        d.style.gridArea = `${Math.ceil(p / 3)} / ${(p - 1) % 3 + 1}`;
        return d;
      }));
      return s;
    }));
    k.style.transform = 'rotateX(-20deg) rotateY(25deg)';
    return k;
  }
  function figur(nama, isi) {
    const f = el('figure');
    f.append(isi, el('b', '', nama));
    return f;
  }

  // bayar 10, tentukan hasil (1 menang, 0 seri, -1 kalah), simpan dulu baru animasikan
  let dipasang = BIAYA; // taruhan putaran yang sedang jalan
  // taruhan pilihan sendiri hanya untuk dadu; null = tidak sah
  const taruhan = () => {
    if (mode !== 'dadu') return BIAYA;
    const n = Number($('gm-jumlah').value);
    return Number.isInteger(n) && n >= 1 && n <= koin ? n : null;
  };
  const tolakTaruhan = () => toast(koin < 1 ? 'Koin habis. Tekan "Isi ulang koin".' : `Pasang 1 sampai ${koin.toLocaleString('id-ID')} koin.`);
  function bayar(nilai, jumlah = BIAYA) {
    dipasang = jumlah;
    koin = Math.max(0, koin + nilai * jumlah);
    simpan();
    catatSkor();
  }
  // peringkat butuh sql/skor-game.sql; kalau belum dijalankan, game tetap jalan
  const catatSkor = () => { if (me) Promise.resolve(db.from('skor_game').upsert({ user_id: me, koin, diubah: new Date().toISOString() })).catch(() => {}); };
  const umumkan = nilai => {
    sibuk = false;
    tampilKoin();
    $('gm-hasil').textContent = nilai > 0 ? `Menang! +${dipasang.toLocaleString('id-ID')} koin` : nilai < 0 ? `Kalah. -${dipasang.toLocaleString('id-ID')} koin` : 'Seri, koin kembali';
    [...$('gm-main').children].forEach(b => b.disabled = false);
  };
  function mulai() {
    if (sibuk) return false;
    if (taruhan() === null || (mode !== 'dadu' && koin < BIAYA)) { tolakTaruhan(); return false; }
    sibuk = true;
    ronde++;
    $('gm-hasil').textContent = 'Memutar…';
    [...$('gm-main').children].forEach(b => b.disabled = true);
    return true;
  }

  function animasiSuit(aku, lawan, nilai) {
    const tangan = [...$('gm-arena').querySelectorAll('.gm-tangan')];
    tangan.forEach(t => t.classList.add('putar'));
    let i = 0;
    const ganti = setInterval(() => { i++; tangan.forEach((t, n) => t.textContent = TANGAN[(i + n) % 3][0]); }, 90);
    const r = ronde;
    setTimeout(() => {
      clearInterval(ganti);
      if (r !== ronde) return;
      tangan.forEach(t => t.classList.remove('putar'));
      tangan[0].textContent = TANGAN[aku][0];
      tangan[1].textContent = TANGAN[lawan][0];
      umumkan(nilai);
    }, 1400);
  }
  function animasiDadu(angka, nilai) {
    gulir++;
    $('gm-arena').querySelectorAll('.gm-kubus').forEach((k, n) => {
      const [x, y] = HADAP[angka[n]];
      const putaran = gulir * (n ? 1080 : 720);
      k.style.transform = `rotateX(${x + putaran}deg) rotateY(${y + putaran}deg)`;
    });
    const r = ronde;
    setTimeout(() => { if (r === ronde) umumkan(nilai); }, 1500);
  }
  const nilaiSuit = (a, b) => [0, 1, -1][(a - b + 3) % 3]; // batu 0, kertas 1, gunting 2

  function suit(pilihan) {
    if (duel) return kirimPilihan(pilihan);
    if (!mulai()) return;
    const lawan = acak(3);
    const nilai = nilaiSuit(pilihan, lawan);
    bayar(nilai);
    animasiSuit(pilihan, lawan, nilai);
  }
  function dadu() {
    if (duel) return kirimPilihan(crypto.getRandomValues(new Uint32Array(1))[0]);
    const jumlah = taruhan();
    if (!mulai()) return;
    const angka = [acak(6), acak(6)];
    const nilai = Math.sign(angka[0] - angka[1]);
    bayar(nilai, jumlah);
    animasiDadu(angka, nilai);
  }

  /* ---------- Lawan teman ----------
     Tiap pemain mengirim sidik (hash) pilihannya dulu, baru membukanya setelah dua sidik masuk,
     jadi tidak ada yang bisa memilih sesudah melihat pilihan lawan. */
  let duel = null; // { channel, saya, ronde, lawan, komit: {}, buka: {}, milik }
  const sidik = async teks => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(teks)))]
    .map(x => x.toString(16).padStart(2, '0')).join('');
  const siar = (event, payload) => duel?.channel.send({ type: 'broadcast', event, payload: { ...payload, dari: duel.saya } });

  const pemain = () => Object.entries(duel.channel.presenceState())
    .map(([k, v]) => ({ k, ...v.at(-1) })).sort((a, b) => a.sejak - b.sejak || (a.k < b.k ? -1 : 1)).slice(0, 2);
  function aturLawan() {
    if (!duel) return;
    const dua = pemain();
    const main = dua.some(x => x.k === duel.saya);
    const lawan = main ? dua.find(x => x.k !== duel.saya) : null;
    if (!main && suara) micMati();
    if ((lawan?.k || null) !== duel.lawan) {
      duel.lawan = lawan?.k || null;
      siapRonde();
    }
    $('gm-lawan').textContent = !main ? 'Ruang penuh: sudah ada dua pemain.'
      : lawan ? `Lawan: ${String(lawan.nama || 'teman').slice(0, 30)}` : 'Menunggu teman bergabung…';
    $('gm-arena').querySelector('figure:last-child b').textContent = 'Lawan';
    tombolDuel();
  }
  const tombolDuel = () => [...$('gm-main').children].forEach(b => b.disabled = !duel?.lawan || !!duel.milik);
  function siapRonde() {
    duel.komit = {};
    duel.pasang = {};
    duel.buka = {};
    duel.milik = null;
    sibuk = false;
    $('gm-hasil').textContent = duel.lawan ? (mode === 'suit' ? 'Pilih tanganmu' : 'Tekan Kocok dadu') : '';
  }
  async function kirimPilihan(nilai) {
    const d = duel;
    if (!d?.lawan || d.milik) return;
    const jumlah = taruhan();
    if (jumlah === null || koin < jumlah) return tolakTaruhan();
    d.pasang[d.saya] = jumlah;
    d.milik = { nilai, garam: crypto.getRandomValues(new Uint32Array(4)).join('-') };
    tombolDuel();
    $('gm-hasil').textContent = 'Menunggu lawan…';
    const h = await sidik(`${d.milik.nilai}|${d.milik.garam}`);
    if (duel !== d || !d.milik) return;
    d.komit[d.saya] = h;
    siar('komit', { ronde: d.ronde, h, pasang: jumlah });
    cobaBuka();
  }
  function cobaBuka() {
    const d = duel;
    if (!d?.milik || !d.komit[d.saya] || !d.komit[d.lawan] || d.buka[d.saya]) return;
    d.buka[d.saya] = d.milik;
    siar('buka', { ronde: d.ronde, ...d.milik });
    selesai();
  }
  async function selesai() {
    const d = duel;
    const aku = d?.buka[d.saya], dia = d?.buka[d.lawan];
    const jumlah = d && Math.min(d.pasang[d.saya], d.pasang[d.lawan]);
    if (!aku || !dia || d.memeriksa) return;
    d.memeriksa = true;
    const cocok = await sidik(`${dia.nilai}|${dia.garam}`) === d.komit[d.lawan];
    let angka;
    if (mode === 'dadu') {
      // kedua HP menghitung angka yang sama dari gabungan dua angka acak
      const [p, q] = [d.saya, d.lawan].sort();
      const h = await sidik(`${d.buka[p].nilai}|${d.buka[q].nilai}|${d.buka[p].garam}|${d.buka[q].garam}`);
      angka = [parseInt(h.slice(0, 8), 16) % 6, parseInt(h.slice(8, 16), 16) % 6];
      if (d.saya !== p) angka.reverse();
    }
    d.memeriksa = false;
    if (duel !== d || d.buka[d.saya] !== aku) return;
    d.ronde++;
    siapRonde();
    if (!cocok || !Number.isInteger(dia.nilai) || (mode === 'suit' && !TANGAN[dia.nilai])) { $('gm-hasil').textContent = 'Pilihan lawan tidak sah, putaran batal.'; return tombolDuel(); }
    const nilai = mode === 'suit' ? nilaiSuit(aku.nilai, dia.nilai) : Math.sign(angka[0] - angka[1]);
    bayar(nilai, jumlah);
    sibuk = true;
    ronde++;
    $('gm-hasil').textContent = 'Memutar…';
    [...$('gm-main').children].forEach(b => b.disabled = true);
    mode === 'suit' ? animasiSuit(aku.nilai, dia.nilai, nilai) : animasiDadu(angka, nilai);
  }

  /* ---------- Onmic: suara langsung antara dua pemain duel ---------- */
  document.head.append(el('style', '', '#gm-mic[hidden]{display:none!important}'));
  let suara = null, memintaMic = false;
  const lacakDuel = () => duel?.channel.track({ sejak: duel.sejak, nama: myUsername, pid: suara?.peer.id || null });
  function putarSuara(c) {
    if (!c || !suara) return;
    const s = suara, a = new Audio();
    s.panggilan.set(c.peer, a);
    c.on('stream', aliran => { a.srcObject = aliran; a.play().catch(() => {}); });
    c.on('close', () => { a.srcObject = null; s.panggilan.delete(c.peer); });
  }
  function sambungSuara() {
    if (!duel || !suara?.peer.id) return;
    const lawan = pemain().find(x => x.k === duel.lawan);
    // id lebih besar yang menelepon, supaya tidak dobel
    if (lawan?.pid && lawan.pid < suara.peer.id && !suara.panggilan.has(lawan.pid)) putarSuara(suara.peer.call(lawan.pid, suara.mic));
  }
  function micMati() {
    const s = suara;
    suara = null;
    $('gm-mic').textContent = 'Onmic';
    if (!s) return;
    s.mic.getTracks().forEach(t => t.stop());
    s.panggilan.forEach(a => a.srcObject = null);
    s.peer.destroy();
  }
  async function micNyala() {
    if (memintaMic || !duel) return;
    memintaMic = true;
    const d = duel;
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (duel !== d) return mic.getTracks().forEach(t => t.stop());
      const s = suara = { mic, peer: new Peer({ config: peer.options.config }), panggilan: new Map() };
      s.peer.on('open', () => { if (suara === s) { lacakDuel(); sambungSuara(); } });
      s.peer.on('call', c => { if (suara === s) { putarSuara(c); c.answer(mic); } });
      s.peer.on('error', () => toast('Suara gagal tersambung.'));
      $('gm-mic').textContent = 'Matikan mic';
    } catch { toast('Izinkan akses mikrofon.'); }
    finally { memintaMic = false; }
  }
  $('gm-mic').onclick = () => { if (suara) { micMati(); lacakDuel(); } else micNyala(); };
  // panggilan biasa masuk: mic game dimatikan supaya tidak bentrok
  setInterval(() => { if (suara && ['call', 'gcall'].some(id => $(id) && !$(id).hidden)) { micMati(); lacakDuel(); } }, 1000);

  function keluarDuel() {
    micMati();
    $('gm-mic').hidden = true;
    const d = duel;
    duel = null;
    if (d) db.removeChannel(d.channel);
    $('gm-lawan').textContent = '';
    $('gm-pilih').hidden = false;
  }
  function masukDuel(kode, m) {
    keluarDuel();
    muat();
    tampilKoin();
    view.hidden = false;
    pilihMode(m);
    $('gm-pilih').hidden = true;
    const saya = me + ':' + Math.random().toString(36).slice(2);
    const channel = db.channel('main:' + kode, { config: { presence: { key: saya } } });
    const d = duel = { channel, saya, sejak: Date.now(), ronde: 1, lawan: null, komit: {}, pasang: {}, buka: {}, milik: null };
    $('gm-lawan').textContent = 'Menghubungkan…';
    $('gm-mic').hidden = false;
    tombolDuel();
    // pesan hanya diterima dari lawan yang sedang bermain
    const dari = (event, fn) => channel.on('broadcast', { event }, ({ payload }) => { if (duel === d && payload && payload.dari === d.lawan) fn(payload); });
    channel.on('presence', { event: 'sync' }, () => { if (duel === d) { aturLawan(); sambungSuara(); siar('ronde', { ronde: d.ronde }); } });
    dari('ronde', x => { if (Number.isInteger(x.ronde) && x.ronde > d.ronde) { d.ronde = x.ronde; siapRonde(); tombolDuel(); } });
    dari('komit', x => { if (x.ronde === d.ronde && typeof x.h === 'string' && Number.isInteger(x.pasang) && x.pasang >= 1) { d.komit[d.lawan] = x.h; d.pasang[d.lawan] = x.pasang; if (!d.milik) $('gm-hasil').textContent = mode === 'dadu' ? `Lawan pasang ${x.pasang.toLocaleString('id-ID')} koin, giliranmu` : 'Lawan sudah memilih, giliranmu'; cobaBuka(); } });
    dari('buka', x => { if (x.ronde === d.ronde && d.komit[d.lawan]) { d.buka[d.lawan] = { nilai: x.nilai, garam: String(x.garam) }; selesai(); } });
    channel.subscribe(async status => {
      if (duel !== d) return;
      if (status === 'CHANNEL_ERROR') { $('gm-lawan').textContent = 'Sambungan terputus'; return; }
      if (status === 'SUBSCRIBED') await lacakDuel();
    });
  }
  for (const [m, nama] of [['suit', 'suit'], ['dadu', 'dadu']])
    obrolBareng.daftar({ awalan: 'obrol-' + m, tombol: 'Terima tantangan ' + nama, buka: kode => masukDuel(kode, m) });

  /* ---------- Peringkat ---------- */
  async function peringkat() {
    const grup = !$('room').hidden && groups.get(other);
    let q = db.from('skor_game').select('user_id,koin');
    if (grup) q = q.in('user_id', grup.members.map(x => x.user_id));
    const { data, error } = await q.order('koin', { ascending: false }).limit(20);
    if (error) return toast('Peringkat belum aktif. Jalankan sql/skor-game.sql di Supabase.');
    if (!data.length) return toast('Belum ada skor. Main dulu satu putaran.', false);
    const { data: orang } = await db.from('profiles').select('id,username').in('id', data.map(x => x.user_id));
    const nama = new Map((orang || []).map(x => [x.id, x.username]));
    modal(el('b', '', grup ? 'Peringkat grup ' + grup.name : 'Peringkat koin'), ...data.map((x, i) => {
      const d = el('div', 'gm-nilai');
      d.append(el('span', '', `${i + 1}. ${nama.get(x.user_id) || 'pengguna'}`), el('b', '', Number(x.koin).toLocaleString('id-ID')));
      return d;
    }));
  }

  function pilihMode(m) {
    mode = m;
    ronde++;
    gulir = 0;
    sibuk = false;
    [...$('gm-pilih').children].forEach(b => b.classList.toggle('on', b.dataset.mode === m));
    $('gm-taruhan').hidden = m !== 'dadu';
    const isi = () => m === 'suit' ? el('div', 'gm-tangan', '✊') : kubus();
    $('gm-arena').replaceChildren(figur('Kamu', isi()), figur('HP', isi()));
    $('gm-hasil').textContent = m === 'suit' ? 'Pilih tanganmu' : 'Angka lebih besar menang';
    $('gm-main').replaceChildren(...(m === 'suit'
      ? TANGAN.map(([emoji, nama], i) => btn(`${emoji} ${nama}`, () => suit(i)))
      : [btn('Kocok dadu', dadu, 'go')]));
  }

  $('gm-pilih').append(...[['suit', 'Suit'], ['dadu', 'Dadu']].map(([m, nama]) => {
    const b = btn(nama, () => pilihMode(m));
    b.dataset.mode = m;
    return b;
  }));
  $('gm-cepat').append(...[10, 100, 1000, 10000].map(n => btn(n.toLocaleString('id-ID'), () => { $('gm-jumlah').value = n; })),
    btn('Semua', () => { $('gm-jumlah').value = koin; }));
  $('gm-isi').append(btn('Peringkat', peringkat));
  const isiUlang = btn('Isi ulang koin', () => {
    if (sibuk) return;
    koin = AWAL;
    simpan();
    tampilKoin();
  });
  $('gm-isi').append(isiUlang);
  $('gm-tutup').onclick = () => { keluarDuel(); view.hidden = true; };
  view.tutup = $('gm-tutup').onclick;
  $('logout').addEventListener('click', view.tutup);

  // dipakai halaman Game (js/hub.js)
  window.gameKlasik = {
    peringkat,
    lawanHP(m) { keluarDuel(); muat(); tampilKoin(); pilihMode(m); view.hidden = false; },
    tantang(m) { obrolBareng.undang('obrol-' + m, `Aku tantang kamu main ${m}!`, kode => masukDuel(kode, m)); }
  };
}
