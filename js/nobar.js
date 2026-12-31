// Ruang nonton & musik: YouTube (pemutar resmi) dan musik tanpa iklan (Audius / file di HP).
// Peserta disamakan lewat Realtime broadcast. Kode ruang acak dibagikan sebagai pesan di chat.
document.head.insertAdjacentHTML('beforeend', `<style>
#nobar{position:fixed;inset:0;z-index:9;max-width:640px;margin:auto;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);padding-bottom:env(safe-area-inset-bottom)}
#nobar header{flex:none;padding-top:calc(env(safe-area-inset-top) + 10px)}
#nobar header small{display:block;font-size:12px;font-weight:400;opacity:.8}
#nb-layar{flex:none;width:100%;aspect-ratio:16/9;min-height:200px;max-height:46vh;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;overflow:hidden}
#nb-layar iframe{width:100%;height:100%;border:0}
#nb-layar audio{width:92%}
#nb-layar b{padding:0 14px;overflow-wrap:anywhere}
#nb-isi{flex:1;min-height:0;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
#nb-isi>*{flex:none}
#nb-isi form{display:flex;gap:6px}
#nb-isi .nb-lagu{display:flex;justify-content:flex-start;gap:10px;align-items:center;text-align:left;width:100%;border-radius:12px}
#nb-isi .nb-lagu img{width:44px;height:44px;border-radius:8px;object-fit:cover;flex:none}
#nb-isi .nb-lagu span{min-width:0;overflow-wrap:anywhere}
#nb-isi small{opacity:.65}
#nb-bingkai{position:relative;flex:none;background:#000}
#nb-miring{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:44px;height:44px;padding:0;border-radius:50%;background:#000a;color:#fff;font-size:22px;z-index:2}
#nobar.miring #nb-bingkai{position:fixed;z-index:20;top:0;left:100vw;width:100vh;width:100dvh;height:100vw;transform-origin:0 0;transform:rotate(90deg)}
@media(orientation:landscape){#nobar.miring #nb-bingkai{left:0;width:100vw;height:100vh;height:100dvh;transform:none}}
#nobar.miring #nb-layar{width:100%;height:100%;max-height:none;min-height:0;aspect-ratio:auto}
#nobar.miring #nb-miring{top:auto;bottom:64px;transform:none}
#nobar.kecil #nb-miring{display:none}
.nb-halaman{display:flex;gap:8px;align-items:center;justify-content:space-between}
.nb-halaman button:disabled{opacity:.35}
.nb-baris{display:flex;gap:6px;align-items:center}
#nb-isi .nb-baris>.nb-lagu{flex:1;min-width:0;width:auto}
.nb-baris>button:not(.nb-lagu){flex:none;min-width:48px}
#nb-antre:empty{display:none}
#nb-antre{display:flex;flex-direction:column;gap:8px}
#nb-isi .nb-lagu img.lebar{width:64px}
#nobar.kecil{inset:auto 8px 80px auto;height:auto;margin:0;width:240px;border-radius:14px;overflow:hidden;box-shadow:0 8px 30px #0006;padding:0}
#nobar.kecil header{padding:4px 8px;min-height:44px}
#nobar.kecil header small,#nobar.kecil #nb-isi{display:none}
#nobar.kecil header b{font-size:14px}#nobar.kecil header button{min-width:34px;padding:4px}
#nobar.kecil #nb-layar{min-height:200px;height:200px;aspect-ratio:auto}
#nobar.kecil header{touch-action:none;cursor:move;user-select:none;-webkit-user-select:none}
#nobar.kecil #nb-kembali{transform:rotate(180deg)}
#nb-isi details{display:flex;flex-direction:column}
#nb-isi summary{font-weight:700;padding:8px 0;cursor:pointer}
#nb-isi details>*+*{margin-top:8px}
body:has(#call:not([hidden])) #nobar,body:has(#gcall:not([hidden])) #nobar{display:none}
.nb-gabung{display:block;margin-top:8px}
</style>`);

{
  const API = 'https://api.audius.co/v1';
  const APP = 'app_name=Obrol';
  const KODE = /obrol-nobar:([a-z0-9]{12})/;

  const view = el('section');
  view.id = 'nobar';
  view.hidden = true;
  view.innerHTML = `<header><button id="nb-kembali" type="button" aria-label="Kecilkan">${ikon('down')}</button><b>Nonton & musik<small id="nb-orang"></small></b><button id="nb-keluar" type="button" aria-label="Keluar ruang">${ikon('close')}</button></header>
<div id="nb-bingkai"><div id="nb-layar"></div><button id="nb-miring" type="button" hidden aria-label="Layar penuh miring">⛶</button></div>
<div id="nb-tabchat"><button id="nb-tchat" type="button" class="on">💬 Chat</button><button id="nb-tlagu" type="button">🎧 Putar</button></div>
<div id="nb-obrol"><div id="nb-pesan" aria-live="polite"></div>
  <div id="nb-emoji"></div>
  <form id="nb-tulis"><input id="nb-teks" maxlength="300" autocomplete="off" placeholder="Kirim pesan ke ruang ini"><button class="go">Kirim</button></form>
</div>
<div id="nb-isi" hidden>
  <div id="nb-mode" role="group" aria-label="Mode"><button id="nb-mmusik" type="button">🎵 Musik</button><button id="nb-mvideo" type="button">🎬 Video</button></div>
  <form id="nb-yt"><input id="nb-link" type="search" placeholder="" autocapitalize="none" autocomplete="off"><button class="go">Cari</button></form>
  <div id="nb-ythasil"></div>
  <div id="nb-antre"></div>
  <div id="nb-khusus-musik">
  <details><summary>Musik tanpa iklan (Audius)</summary>
    <form id="nb-cari"><input id="nb-q" type="search" placeholder="Cari di Audius" autocomplete="off"><button class="go">Cari</button></form>
    <div id="nb-hasil"></div>
  </details>
  <label class="file">Putar file musik dari HP (hanya terdengar di HP ini)<input id="nb-file" type="file" accept="audio/*" hidden></label>
  </div>
  <small>Musik dan video YouTube diputar lewat pemutar resmi YouTube, jadi iklan YouTube bisa muncul. Audius dan file HP tanpa iklan.</small>
</div>`;
  document.body.append(view);
  // tombol seragam: tinggi, sudut, dan susunan yang sama
  document.head.append(el('style', '', `
#nb-isi button,#nb-isi .file,#nb-isi input{min-height:44px;border-radius:12px;margin:0}
#nb-isi .file{display:flex;justify-content:center;text-align:center}
#nb-mode{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:16px;background:var(--soft)}
#nb-isi #nb-mode button{background:transparent;color:inherit;font-weight:700;opacity:.65}
#nb-isi #nb-mode button.on{background:var(--aksen,#00a884);color:#111;opacity:1}
#nb-isi form button{flex:none;min-width:80px}
#nb-khusus-musik,#nb-ythasil,#nb-antre{display:flex;flex-direction:column;gap:10px}
#nb-khusus-musik[hidden],#nb-ythasil:empty,#nb-antre:empty{display:none}
#nb-isi details{display:block;border:1px solid #8884;border-radius:14px;padding:0 10px}
#nb-isi details[open]{padding-bottom:10px}
#nb-isi details>*+*,#nb-isi details>div>*+*{margin-top:8px}
#nb-isi details details{margin-top:8px}
#nb-isi .nb-baris>button:not(.nb-lagu){width:44px;min-width:44px;padding:0}
#nb-isi .nb-halaman{display:grid;grid-template-columns:1fr auto 1fr;gap:8px}
.nb-dua{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.nb-penuh{width:100%}`));
  const layar = $('nb-layar');

  let ruang = null;      // { kode, channel }
  let media = null;      // { jenis: 'yt' | 'audio' | 'file', id, judul }
  let pemutar = null;    // { play, pause, seek, time, playing }
  let main = false;      // status putar bersama
  let posisi = 0, sejak = 0; // posisi bersama terakhir
  let tunggu = null;     // sedang menyamakan pemutar: jangan disiarkan balik
  let daftar = [];       // hasil pencarian, untuk lanjut otomatis
  let versi = 0;

  const sekarang = () => main ? posisi + (Date.now() - sejak) / 1000 : posisi;
  const catat = (p, t) => { main = p; posisi = t; sejak = Date.now(); };
  const kosong = () => {
    versi++;
    pemutar?.hancur?.();
    pemutar = media = tunggu = null;
    pernahMain = false;
    catat(false, 0);
    layar.replaceChildren(el('span', '', 'Belum ada yang diputar'));
  };
  const siar = (event, payload = {}) => ruang?.channel.send({ type: 'broadcast', event, payload });
  const keadaan = () => ({ media, main, t: sekarang() });
  // file HP tidak bisa dikirim ke peserta lain
  const bagikan = () => { if (media && media.jenis !== 'file') siar('keadaan', keadaan()); };

  /* ---------- Perubahan dari pemutar di HP ini ---------- */
  let pernahMain = false; // pemutar di HP ini sudah pernah benar-benar jalan?
  function lokal(p) {
    if (!pemutar) return;
    const t = pemutar.time();
    if (!pernahMain) {
      // HP yang baru masuk sering terjeda sendiri (autoplay diblokir): jangan sampai menjeda yang lain
      if (!p) return;
      pernahMain = true;
      if (main) { // baru mulai: kejar posisi ruang, jangan memundurkan yang lain
        tunggu = null;
        if (Math.abs(t - sekarang()) > 2) pemutar.seek(sekarang());
        return;
      }
    }
    if (tunggu) {
      if (p !== tunggu.main) return;
      const target = sekarang();
      tunggu = null;
      if (Math.abs(t - target) > 2) pemutar.seek(target); // tertinggal karena memuat
      return;
    }
    if (document.hidden) return; // jeda karena aplikasi ditinggal jangan ikut menjeda yang lain
    if (p === main && Math.abs(t - sekarang()) < 2) return;
    catat(p, t);
    bagikan();
  }

  function samakan(p, t) {
    catat(p, t);
    if (!pemutar) return;
    if (pemutar.playing() === p) {
      tunggu = null;
      if (Math.abs(pemutar.time() - t) > 2) pemutar.seek(t);
      return;
    }
    const tanda = tunggu = { main: p };
    setTimeout(() => { if (tunggu === tanda) tunggu = null; }, 8000);
    pemutar.seek(t);
    p ? pemutar.play() : pemutar.pause();
  }

  /* ---------- YouTube ---------- */
  let apiYT;
  const muatYT = () => apiYT ||= new Promise((ok, no) => {
    if (window.YT?.Player) return ok();
    window.onYouTubeIframeAPIReady = () => ok();
    const s = Object.assign(el('script'), { src: 'https://www.youtube.com/iframe_api' });
    s.onerror = () => { apiYT = null; s.remove(); no(); };
    document.head.append(s);
  });
  function idYT(teks) {
    try {
      const u = new URL(teks.trim());
      const host = u.hostname.replace(/^(www|m|music)\./, '');
      const id = host === 'youtu.be' ? u.pathname.slice(1)
        : host === 'youtube.com' ? u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1] : '';
      return /^[\w-]{11}$/.test(id || '') ? id : null;
    } catch { return null; }
  }
  async function pasangYT(v) {
    const kotak = el('div');
    layar.replaceChildren(kotak);
    try { await muatYT(); } catch { return toast('YouTube gagal dimuat. Cek internet.'); }
    if (v !== versi) return;
    let siap = false;
    const p = new YT.Player(kotak, {
      videoId: media.id,
      playerVars: { playsinline: 1, rel: 0, fs: 0 }, // layar penuh memakai tombol ⛶ sendiri
      events: {
        onReady: () => {
          if (v !== versi) return;
          siap = true;
          pemutar = {
            play: () => p.playVideo(), pause: () => p.pauseVideo(), seek: t => p.seekTo(t, true),
            time: () => p.getCurrentTime() || 0, playing: () => p.getPlayerState() === 1,
            hancur: () => p.destroy()
          };
          samakan(main, sekarang());
        },
        onStateChange: e => {
          if (!siap || v !== versi) return;
          if (e.data === 1 || e.data === 2) lokal(e.data === 1);
          if (e.data === 0) lanjut();
        },
        onError: () => { if (v === versi) { toast('Video ini tidak bisa diputar di luar YouTube.'); lanjut(); } }
      }
    });
  }

  /* ---------- Audio ---------- */
  function pasangAudio(v) {
    const a = Object.assign(el('audio'), { controls: true, preload: 'auto' });
    a.src = media.jenis === 'file' ? media.id : `${API}/tracks/${encodeURIComponent(media.id)}/stream?${APP}`;
    layar.replaceChildren(el('b', '', media.judul), a);
    pemutar = {
      play: () => a.play().catch(() => toast('Ketuk tombol putar untuk mulai.', false)),
      pause: () => a.pause(), seek: t => { a.currentTime = t; },
      time: () => a.currentTime, playing: () => !a.paused,
      hancur: () => { a.pause(); a.removeAttribute('src'); a.load(); }
    };
    a.onloadedmetadata = () => { if (v === versi) samakan(main, sekarang()); };
    a.onplay = () => { if (v === versi) lokal(true); };
    a.onpause = () => { if (v === versi && !a.ended) lokal(false); };
    a.onseeked = () => { if (v === versi && !tunggu) lokal(!a.paused); };
    a.onended = () => { if (v === versi) lanjut(); };
    a.onerror = () => { if (v === versi) toast('Lagu tidak bisa diputar.'); };
  }

  // diputar 90 derajat lewat CSS: layar penuh bawaan tidak didukung WebView Capacitor
  function miring(ya) {
    view.classList.toggle('miring', ya);
    const b = $('nb-miring');
    b.textContent = ya ? '✕' : '⛶';
    b.setAttribute('aria-label', ya ? 'Keluar layar penuh' : 'Layar penuh miring');
  }
  view.miring = miring;
  function pasang(baru, p, t) {
    kosong();
    media = baru;
    $('nb-miring').hidden = media.jenis !== 'yt';
    if (media.jenis !== 'yt') miring(false);
    catat(p, t);
    const v = versi;
    media.jenis === 'yt' ? pasangYT(v) : pasangAudio(v);
  }
  // lanjut ke lagu berikutnya; hanya HP yang memilih daftarnya yang punya isi `daftar`
  function lanjut() {
    if (antrean.length) return mainkan(urut()[0]);
    const i = daftar.findIndex(x => x.id === media?.id);
    if (i >= 0 && daftar[i + 1]) mainkan(daftar[i + 1]);
  }
  /* ---------- Antrean bersama dengan voting ---------- */
  let antrean = []; // { jenis, id, judul, suara: [user] }
  const sah = m => m && ['yt', 'audio'].includes(m.jenis) && /^[\w-]{1,20}$/.test(m.id) && typeof m.judul === 'string';
  // suara terbanyak dulu; seri: yang lebih dulu masuk (sort stabil)
  const urut = () => [...antrean].sort((a, b) => b.suara.length - a.suara.length);
  function terapkan(op) {
    const x = antrean.find(a => a.id === op.item?.id);
    if (op.op === 'tambah' && !x && sah(op.item) && antrean.length < 50)
      antrean.push({ jenis: op.item.jenis, id: op.item.id, judul: op.item.judul.slice(0, 200), suara: [op.user] });
    else if (op.op === 'suara' && x) x.suara = x.suara.includes(op.user) ? x.suara.filter(u => u !== op.user) : [...x.suara, op.user];
    else if (op.op === 'buang' && x) antrean = antrean.filter(a => a !== x);
    gambarAntrean();
  }
  function ubahAntrean(op, item) {
    const pesan = { op, item: { jenis: item.jenis, id: item.id, judul: item.judul }, user: me };
    terapkan(pesan);
    siar('antre', pesan);
  }
  function gambarAntrean() {
    if (!antrean.length) return $('nb-antre').replaceChildren();
    $('nb-antre').replaceChildren(el('b', '', 'Antrean (suara terbanyak diputar duluan)'), ...urut().map(x => {
      const d = el('div', 'nb-baris');
      const lagu = btn('', () => { daftar = []; mainkan(x); }, 'nb-lagu');
      lagu.append(el('span', '', x.judul));
      const s = btn('▲ ' + x.suara.length, () => ubahAntrean('suara', x), x.suara.includes(me) ? 'go' : '');
      s.setAttribute('aria-label', 'Beri suara');
      const h = btn('✕', () => ubahAntrean('buang', x));
      h.setAttribute('aria-label', 'Hapus dari antrean');
      d.append(lagu, s, h);
      return d;
    }));
  }

  // satu baris lagu/video; diketuk langsung ter-embed
  function baris(list, i, gambar, lebar) {
    const b = btn('', () => { daftar = list; mainkan(list[i]); $('nb-layar').scrollIntoView(); }, 'nb-lagu');
    if (gambar) b.append(Object.assign(el('img', lebar ? 'lebar' : ''), { src: gambar, alt: '', loading: 'lazy' }));
    b.append(el('span', '', list[i].judul));
    const d = el('div', 'nb-baris');
    const t = btn('+', () => { ubahAntrean('tambah', list[i]); toast('Masuk antrean.', false); });
    t.setAttribute('aria-label', 'Tambah ke antrean');
    d.append(b, t);
    return d;
  }
  view.baris = baris; // dipakai js/playlist.js
  const gambarYT = id => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  const polos = teks => new DOMParser().parseFromString(teks, 'text/html').documentElement.textContent;
  const PER_HALAMAN = 10;
  let cari = null; // { q, list, token, halaman, sibuk, catatan }
  // satu panggilan API mengambil 50 video sekaligus supaya hemat kuota
  // lagu dari YouTube Music lewat supabase/functions/yt-musik
  async function ambilMusik(c) {
    const { data, error } = await db.functions.invoke('yt-musik', { body: { q: c.q, token: c.token, jenis: c.jenis } });
    // fungsi versi lama tidak mengenal mode video dan akan mengirim lagu: anggap gagal
    if (error || !Array.isArray(data?.lagu) || (c.jenis === 'video' && data.jenis !== 'video')) throw new Error('musik');
    const ada = new Set(c.list.map(x => x.id));
    for (const x of data.lagu) {
      if (ada.has(x.id)) continue;
      ada.add(x.id);
      c.list.push({ jenis: 'yt', id: x.id, judul: `${x.judul} - ${x.ket}`.slice(0, 200) });
    }
    c.token = data.token || null;
  }
  async function ambil(c) {
    if (c.musik) return ambilMusik(c);
    const isian = { part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: 50, q: c.q, key: window.YT_API_KEY };
    if (c.token) isian.pageToken = c.token;
    const res = await fetch('https://www.googleapis.com/youtube/v3/search?' + new URLSearchParams(isian));
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    const ada = new Set(c.list.map(x => x.id));
    for (const x of data.items || []) {
      const id = x.id?.videoId;
      if (!id || ada.has(id)) continue;
      ada.add(id);
      c.list.push({ jenis: 'yt', id, judul: polos(`${x.snippet.title} - ${x.snippet.channelTitle}`).slice(0, 200) });
    }
    c.token = data.nextPageToken || null;
  }
  const pesanGagal = e => e.message === '403' ? 'Kuota pencarian hari ini habis atau kunci API ditolak.' : 'Pencarian YouTube gagal. Cek internet.';
  function gambarHasil() {
    const kotak = $('nb-ythasil');
    if (!cari) return kotak.replaceChildren();
    const c = cari, total = Math.max(1, Math.ceil(c.list.length / PER_HALAMAN));
    const lama = kotak.querySelector('details');
    const d = el('details');
    d.open = lama ? lama.open : true;
    d.append(el('summary', '', `Hasil "${c.q}" (${c.list.length}${c.token ? '+' : ''} ${c.jenis === 'video' ? 'video · YouTube' : c.musik ? 'lagu · YouTube Music' : 'lagu'})`));
    const awal = c.halaman * PER_HALAMAN;
    d.append(...c.list.slice(awal, awal + PER_HALAMAN).map((x, i) => baris(c.list, awal + i, gambarYT(x.id), true)));
    if (c.catatan) d.append(el('small', '', c.catatan));
    const nav = el('div', 'nb-halaman');
    const sebelum = btn('‹ Sebelumnya', () => { c.halaman--; gambarHasil(); $('nb-ythasil').scrollIntoView(); });
    const lanjutkan = btn('Berikutnya ›', () => halamanBerikut(c));
    sebelum.disabled = c.halaman === 0;
    lanjutkan.disabled = c.sibuk || (c.halaman >= total - 1 && !c.token);
    nav.append(sebelum, el('span', '', `${c.halaman + 1} / ${total}${c.token ? '+' : ''}`), lanjutkan);
    d.append(nav, btn('Tutup hasil', () => { cari = null; gambarHasil(); }, 'nb-penuh'));
    kotak.replaceChildren(d);
  }
  async function halamanBerikut(c) {
    if ((c.halaman + 1) * PER_HALAMAN >= c.list.length) {
      if (!c.token) return;
      c.sibuk = true;
      gambarHasil();
      try { await ambil(c); c.catatan = ''; } catch (e) { c.catatan = pesanGagal(e); }
      c.sibuk = false;
      if (cari !== c) return;
    }
    if ((c.halaman + 1) * PER_HALAMAN < c.list.length) c.halaman++;
    gambarHasil();
    $('nb-ythasil').scrollIntoView();
  }
  let mode = 'musik'; // 'musik' = YouTube Music, 'video' = YouTube
  function pilihMode(m) {
    if (mode !== m) { cari = null; gambarHasil(); }
    mode = m;
    $('nb-mmusik').classList.toggle('on', m === 'musik');
    $('nb-mvideo').classList.toggle('on', m === 'video');
    $('nb-khusus-musik').hidden = m !== 'musik';
    $('nb-link').placeholder = m === 'musik' ? 'Cari lagu atau tempel link' : 'Cari video atau tempel link';
  }
  $('nb-mmusik').onclick = () => pilihMode('musik');
  $('nb-mvideo').onclick = () => pilihMode('video');
  pilihMode('musik');
  async function cariYT(q) {
    const jenis = mode, sumber = jenis === 'musik' ? 'YouTube Music' : 'YouTube';
    const c = cari = { q, jenis, list: [], token: null, halaman: 0, sibuk: true, musik: true, catatan: `Mencari di ${sumber}…` };
    $('nb-ythasil').replaceChildren();
    gambarHasil();
    try {
      await ambilMusik(c);
      c.catatan = c.list.length ? '' : 'Tidak ditemukan.';
    } catch {
      // cadangan: pencarian video YouTube bila ada kunci API
      c.musik = false;
      c.list = [];
      c.catatan = jenis === 'musik' ? 'YouTube Music belum bisa dihubungi. Coba lagi.' : 'Pencarian video belum bisa dihubungi.';
      if (window.YT_API_KEY) {
        try { await ambil(c); c.catatan = ''; }
        catch (e) { c.catatan = pesanGagal(e); }
      }
    }
    c.sibuk = false;
    if (cari === c) gambarHasil();
  }

  function mainkan(baru) {
    antrean = antrean.filter(a => a.id !== baru.id);
    gambarAntrean();
    pasang({ jenis: baru.jenis, id: baru.id, judul: baru.judul }, true, 0);
    bagikan();
  }

  /* ---------- Ruang ---------- */
  const hitung = () => {
    const n = ruang && Object.keys(ruang.channel.presenceState()).length;
    $('nb-orang').textContent = n ? `${n} orang di ruang` : 'Menghubungkan…';
  };
  /* ---------- Chat ruang (gaya Discord), tidak disimpan ---------- */
  document.head.append(el('style', '', `
#nb-obrol{flex:1;min-height:0;display:flex;flex-direction:column;background:#313338;color:#dbdee1;margin-top:8px}
#nb-pesan{flex:1;overflow:auto;padding:10px}
.nb-p{display:flex;gap:10px;margin-top:12px;overflow-wrap:anywhere}.nb-p>i{flex:none;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-weight:800;color:#fff}
.nb-p>div{min-width:0}.nb-p time{font-size:11px;opacity:.55;margin-left:6px}.nb-p.lanjut{margin-top:2px;padding-left:48px}
.nb-s{font-size:13px;opacity:.6;margin-top:12px}
#nb-emoji{display:flex;gap:4px;padding:4px 10px;flex:none}#nb-emoji button{flex:1;background:#2b2d31;border:0;padding:4px 0;font-size:18px}
#nb-tulis{display:flex;gap:6px;padding:6px 10px 10px;flex:none}#nb-tulis input{flex:1;min-width:0;background:#383a40;color:#fff;border:0;border-radius:10px;padding:10px 12px}
#nb-obrol[hidden],#nb-isi[hidden],#nobar.kecil #nb-obrol,#nobar.kecil #nb-tabchat{display:none!important}`));
  let riwayat = [];
  function tambahPesan(x) {
    if (!x || typeof x.teks !== 'string') return;
    const nama = String(x.nama || 'teman').slice(0, 30), teks = x.teks.slice(0, 300), waktu = Number(x.waktu) || Date.now();
    const lalu = riwayat.at(-1), log = $('nb-pesan'), bawah = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    riwayat.push({ nama, teks, waktu, sistem: !!x.sistem });
    let d;
    if (x.sistem) d = el('div', 'nb-s', '→ ' + teks);
    else if (lalu && !lalu.sistem && lalu.nama === nama && waktu - lalu.waktu < 300000) d = el('div', 'nb-p lanjut', teks);
    else {
      const warna = `hsl(${[...nama].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) % 360} 70% 62%)`;
      const ikonnya = el('i', '', nama[0].toUpperCase()), isi = el('div'), judul = el('b', '', nama);
      ikonnya.style.background = judul.style.color = warna;
      isi.append(judul, el('time', '', new Date(waktu).toLocaleTimeString('id', { hour: '2-digit', minute: '2-digit' })), el('div', '', teks));
      d = el('div', 'nb-p');
      d.append(ikonnya, isi);
    }
    log.append(d);
    if (bawah) log.scrollTop = log.scrollHeight;
  }
  function kirimPesan(teks, sistem) {
    if (!ruang || !teks) return;
    const x = { nama: myUsername, teks, sistem, waktu: Date.now() };
    siar('pesan', x);
    tambahPesan(x);
  }
  const bersihkanChat = () => { riwayat = []; $('nb-pesan').replaceChildren(); };
  const tabChat = chat => {
    $('nb-obrol').hidden = !chat; $('nb-isi').hidden = chat;
    $('nb-tchat').classList.toggle('on', chat); $('nb-tlagu').classList.toggle('on', !chat);
  };
  $('nb-tchat').onclick = () => tabChat(true);
  $('nb-tlagu').onclick = () => tabChat(false);
  $('nb-tulis').onsubmit = e => { e.preventDefault(); kirimPesan($('nb-teks').value.trim()); $('nb-teks').value = ''; $('nb-pesan').scrollTop = $('nb-pesan').scrollHeight; };
  $('nb-emoji').append(...['😂', '😍', '🔥', '👏', '😭', '💀'].map(e => btn(e, () => kirimPesan(e))));

  function keluar() {
    bersihkanChat();
    miring(false);
    $('nb-miring').hidden = true;
    const r = ruang;
    ruang = null;
    if (r) db.removeChannel(r.channel);
    kosong();
    daftar = [];
    antrean = [];
    gambarAntrean();
    kecilkan(false);
    $('nb-hasil').replaceChildren();
    cari = null;
    gambarHasil();
    view.hidden = true;
  }
  function masuk(kode) {
    view.kecilkan(false);
    view.hidden = false;
    if (ruang?.kode === kode) return;
    keluar();
    view.hidden = false;
    const saya = me + ':' + Math.random().toString(36).slice(2), sejak = Date.now();
    const channel = db.channel('nobar:' + kode, { config: { presence: { key: saya } } });
    ruang = { kode, channel, saya };
    hitung();
    channel
      .on('presence', { event: 'sync' }, () => { if (ruang?.channel === channel) hitung(); })
      .on('broadcast', { event: 'pesan' }, ({ payload }) => { if (ruang?.channel === channel) tambahPesan(payload); })
      .on('broadcast', { event: 'riwayat' }, ({ payload }) => {
        // yang baru masuk menerima obrolan sebelumnya
        if (ruang?.channel !== channel || (payload?.untuk && payload.untuk !== saya) || riwayat.some(x => !x.sistem) || !Array.isArray(payload?.isi)) return;
        bersihkanChat();
        payload.isi.slice(-30).forEach(tambahPesan);
      })
      .on('broadcast', { event: 'halo' }, ({ payload }) => {
        if (ruang?.channel !== channel) return;
        // cukup satu peserta (yang paling lama di ruang) yang menjawab, dan hanya untuk yang baru masuk
        const untuk = payload?.dari;
        const tertua = Object.entries(channel.presenceState()).filter(([k]) => k !== untuk)
          .map(([k, v]) => [k, v.at(-1)?.sejak || 0]).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))[0];
        if (tertua && tertua[0] !== saya) return;
        if (riwayat.length) siar('riwayat', { isi: riwayat.slice(-30), untuk });
        if (media && media.jenis !== 'file') siar('keadaan', { ...keadaan(), untuk });
        if (antrean.length) siar('antrean', { antrean });
      })
      .on('broadcast', { event: 'antre' }, ({ payload }) => { if (ruang?.channel === channel && payload) terapkan(payload); })
      .on('broadcast', { event: 'antrean' }, ({ payload }) => {
        if (ruang?.channel !== channel || antrean.length || !Array.isArray(payload?.antrean)) return;
        antrean = payload.antrean.filter(x => sah(x) && Array.isArray(x.suara)).slice(0, 50);
        gambarAntrean();
      })
      .on('broadcast', { event: 'keadaan' }, ({ payload: k }) => {
        if (ruang?.channel !== channel || (k?.untuk && k.untuk !== saya)) return;
        const m = k?.media;
        // data dari peserta lain: terima hanya bentuk yang dikenal
        if (!m || !['yt', 'audio'].includes(m.jenis) || !/^[\w-]{1,20}$/.test(m.id) || !Number.isFinite(k.t)) return;
        if (antrean.some(a => a.id === m.id)) { antrean = antrean.filter(a => a.id !== m.id); gambarAntrean(); }
        if (media?.jenis === m.jenis && media.id === m.id) return pemutar ? samakan(!!k.main, k.t) : catat(!!k.main, k.t);
        pasang({ jenis: m.jenis, id: m.id, judul: String(m.judul || '').slice(0, 200) }, !!k.main, k.t);
      })
      .subscribe(async status => {
        if (ruang?.channel !== channel) return;
        if (status === 'CHANNEL_ERROR') { $('nb-orang').textContent = 'Sambungan terputus'; return; }
        if (status !== 'SUBSCRIBED') return;
        await channel.track({ user: me, sejak });
        siar('halo', { dari: saya });
        kirimPesan(`${myUsername} bergabung`, true);
      });
  }
  const kodeBaru = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => (n % 36).toString(36)).join('');

  /* ---------- Jendela mini: geser ---------- */
  let tempat = null; // posisi terakhir jendela mini
  const jepit = (x, y) => {
    tempat = { x: Math.max(4, Math.min(x, innerWidth - view.offsetWidth - 4)), y: Math.max(4, Math.min(y, innerHeight - view.offsetHeight - 4)) };
    Object.assign(view.style, { left: tempat.x + 'px', top: tempat.y + 'px', right: 'auto', bottom: 'auto' });
  };
  function kecilkan(ya) {
    if (!ya) { view.classList.remove('kecil'); view.removeAttribute('style'); return; }
    view.classList.add('kecil');
    if (tempat) jepit(tempat.x, tempat.y);
  }
  view.kecilkan = kecilkan;
  const kepala = view.querySelector('header');
  let seret = null;
  kepala.onpointerdown = e => {
    if (!view.classList.contains('kecil') || e.target.closest('button')) return;
    const k = view.getBoundingClientRect();
    seret = { dx: e.clientX - k.left, dy: e.clientY - k.top };
    kepala.setPointerCapture(e.pointerId);
  };
  kepala.onpointermove = e => { if (seret) jepit(e.clientX - seret.dx, e.clientY - seret.dy); };
  kepala.onpointerup = kepala.onpointercancel = () => { seret = null; };
  addEventListener('resize', () => { if (tempat && view.classList.contains('kecil') && !view.hidden) jepit(tempat.x, tempat.y); });

  $('nb-miring').onclick = () => miring(!view.classList.contains('miring'));
  $('nb-kembali').onclick = () => kecilkan(!view.classList.contains('kecil'));
  $('nb-keluar').onclick = keluar;
  $('nb-yt').onsubmit = e => {
    e.preventDefault();
    const q = $('nb-link').value.trim();
    if (!q) return;
    const id = idYT(q); // link tetap bisa ditempel
    if (!id) return cariYT(q);
    $('nb-link').value = '';
    daftar = [];
    mainkan({ jenis: 'yt', id, judul: 'YouTube' });
  };
  $('nb-cari').onsubmit = async e => {
    e.preventDefault();
    const q = $('nb-q').value.trim();
    if (!q) return;
    $('nb-hasil').replaceChildren(el('small', '', 'Mencari…'));
    try {
      const res = await fetch(`${API}/tracks/search?query=${encodeURIComponent(q)}&${APP}`);
      if (!res.ok) throw new Error(res.status);
      const { data } = await res.json();
      const lagu = (data || []).filter(x => x.is_streamable !== false).slice(0, 20);
      const list = lagu.map(x => ({ jenis: 'audio', id: x.id, judul: `${x.title} - ${x.user?.name || ''}`.slice(0, 200) }));
      $('nb-hasil').replaceChildren(...list.map((x, i) => baris(list, i, lagu[i].artwork?.['150x150'])));
      if (!lagu.length) $('nb-hasil').replaceChildren(el('small', '', 'Lagu tidak ditemukan.'));
    } catch { $('nb-hasil').replaceChildren(el('small', '', 'Pencarian gagal. Cek internet lalu coba lagi.')); }
  };
  let urlFile;
  $('nb-file').onchange = e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (urlFile) URL.revokeObjectURL(urlFile);
    urlFile = URL.createObjectURL(f);
    daftar = [];
    pasang({ jenis: 'file', id: urlFile, judul: f.name }, true, 0);
  };

  // kembali ke aplikasi: minta posisi terbaru
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ruang) siar('halo', { dari: ruang.saya }); });
  // ada panggilan: jeda hanya di HP ini
  new MutationObserver(() => {
    if ((!$('call').hidden || !$('gcall').hidden) && pemutar?.playing()) { tunggu = { main: false }; pemutar.pause(); }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });

  /* ---------- Tombol ---------- */
  const tombol = (id, fn) => {
    const b = isiIkon(btn('', fn), 'play');
    b.id = id;
    b.setAttribute('aria-label', 'Nonton dan musik');
    b.title = 'Nonton & musik';
    return b;
  };
  $('more').before(tombol('nb-beranda', () => { if (!me) return; masuk(ruang?.kode || kodeBaru()); }));
  $('roommore').before(tombol('nb-chat', () => modal(
    el('b', '', 'Nonton & musik bareng'),
    el('small', '', 'Undangan dikirim ke chat ini. Siapa pun yang punya kodenya bisa bergabung.'),
    btn('Kirim undangan dan buka ruang', () => {
      $('mdlg').close();
      const kode = ruang?.kode || kodeBaru();
      send('text', 'Ayo nonton & dengar musik bareng\nobrol-nobar:' + kode);
      masuk(kode);
    }, 'go'))));

  const bubbleSebelum = bubble;
  bubble = m => {
    bubbleSebelum(m);
    const kode = m.type === 'text' && m.body.match(KODE)?.[1];
    const d = kode && $('log').querySelector(`[data-id="${m.id}"]`);
    if (d) d.querySelector(':scope>small:last-of-type')?.before(btn('Gabung ruang', e => { e?.stopPropagation(); masuk(kode); }, 'go nb-gabung'));
  };
  const menuLama = toggleMore;
  toggleMore = () => {
    menuLama();
    moremenu.append(btn('🎵 YouTube Music', () => {
      closeMore();
      if (!me) return;
      masuk(ruang?.kode || kodeBaru());
      tabChat(false);
      pilihMode('musik');
      view.gambarPlaylist?.();
      $('nb-link').focus();
    }));
  };
  $('logout').addEventListener('click', keluar);
  kosong();
}
