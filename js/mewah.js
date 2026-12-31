// Tampilan mewah: tema gelap, efek kaca, animasi, bingkai profil, gelembung eksklusif, dan efek layar.
{
  const TEMA = {
    emas: ['Hitam emas', '#0b0b0d', '#0f0f12', '#f4ead2', '#121214', '#3a2f12', '#17171b', '#232328', '#d4af37'],
    ungu: ['Ungu malam', '#120d1f', '#160f27', '#efe9ff', '#24163f', '#3c2470', '#1e1534', '#2d2149', '#a78bfa'],
    biru: ['Biru malam', '#081226', '#0a1730', '#e6eefc', '#10224a', '#153a73', '#101d3a', '#1b2d55', '#60a5fa']
  };
  const BINGKAI = { emas: ['Cincin emas', 500], neon: ['Neon', 1000], pelangi: ['Pelangi', 2500], api: ['Api', 5000] };
  const GELEMBUNG = { senja: ['Senja', 500], laut: ['Laut', 500], galaksi: ['Galaksi', 1500], sultan: ['Sultan', 10000] };
  const variabel = ['bg', 'chat', 'ink', 'bar', 'me', 'card', 'soft', 'aksen'];

  document.head.insertAdjacentHTML('beforeend', `<style>
${Object.entries(TEMA).map(([k, t]) => `body.mw-${k}{${variabel.map((v, i) => `--${v}:${t[i + 1]}`).join(';')};color-scheme:dark;background:var(--bg);color:var(--ink)}`).join('\n')}
body.mw header{background:color-mix(in srgb,var(--bar) 75%,transparent);-webkit-backdrop-filter:blur(18px) saturate(160%);backdrop-filter:blur(18px) saturate(160%);border-bottom:1px solid color-mix(in srgb,var(--aksen) 45%,transparent);box-shadow:0 4px 18px #0006}
body.mw header b{color:var(--aksen);letter-spacing:.3px}
body.mw header button{color:var(--ink)}
body.mw .go{background:linear-gradient(135deg,var(--aksen),color-mix(in srgb,var(--aksen) 65%,#fff));color:#111}
body.mw #saring .chip button.on,body.mw #bar>#rec,body.mw .vn button,body.mw #down b,body.mw .gm-baris button.on,body.mw #nb-tab button.on{background:var(--aksen);color:#111}
body.mw #list .row.belum time{color:var(--aksen)}
body.mw #home>nav button.on .i{background:color-mix(in srgb,var(--aksen) 24%,transparent)}
body.mw #bar textarea:focus{border-color:var(--aksen);box-shadow:none}
body.mw #log{background:radial-gradient(120% 70% at 50% 0,color-mix(in srgb,var(--aksen) 14%,transparent),transparent),var(--chat)}
body.mw #bar,body.mw #home>nav{background:color-mix(in srgb,var(--card) 70%,transparent);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);border-top:1px solid color-mix(in srgb,var(--aksen) 25%,transparent)}
body.mw #moremenu,body.mw dialog .card{background:color-mix(in srgb,var(--card) 82%,transparent);-webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);border:1px solid color-mix(in srgb,var(--aksen) 30%,transparent)}
body.mw .row{border-bottom-color:color-mix(in srgb,var(--aksen) 14%,transparent)}
body.mw .msg:not(.stk){border:1px solid color-mix(in srgb,var(--aksen) 18%,transparent);border-radius:16px}
.i{stroke-width:1.8}
header button{border-radius:50%}
@media(prefers-reduced-motion:no-preference){
body.gerak section:not([hidden]):not(#nobar){animation:mw-halaman .28s ease-out}
body.gerak .msg{animation:mw-pesan .26s cubic-bezier(.2,.9,.3,1.2)}
body.gerak button{transition:transform .12s ease,filter .2s}
body.gerak button:active{transform:scale(.93);filter:brightness(1.15)}
body.gerak dialog[open] .card,body.gerak #moremenu:not([hidden]){animation:mw-pesan .22s ease-out}
}
@keyframes mw-halaman{from{opacity:0;transform:translateX(18px)}}
@keyframes mw-pesan{from{opacity:0;transform:translateY(12px) scale(.96)}}
.ava.bk-emas{box-shadow:0 0 0 2px #fff3,0 0 0 4px #d4af37,0 0 12px #d4af37}
.ava.bk-neon{box-shadow:0 0 0 3px #22d3ee,0 0 14px 3px #22d3ee;animation:mw-denyut 1.6s ease-in-out infinite}
.ava.bk-pelangi{box-shadow:0 0 0 3px #f43f5e,0 0 12px 2px #f43f5e;animation:mw-warna 3s linear infinite}
.ava.bk-api{box-shadow:0 0 0 3px #f97316,0 -4px 14px 3px #ef4444;animation:mw-denyut .7s ease-in-out infinite}
@keyframes mw-denyut{50%{filter:brightness(1.35)}}
@keyframes mw-warna{to{filter:hue-rotate(360deg)}}
.msg.gl-senja:not(.stk),.cth.gl-senja{background:linear-gradient(135deg,#be123c,#c2410c);color:#fff}
.msg.gl-laut:not(.stk),.cth.gl-laut{background:linear-gradient(135deg,#0369a1,#0f766e);color:#fff}
.msg.gl-galaksi:not(.stk),.cth.gl-galaksi{background:linear-gradient(135deg,#312e81,#86198f);color:#fff}
.msg.gl-sultan:not(.stk),.cth.gl-sultan{background:linear-gradient(135deg,#8a6d1d,#f5d77a,#a47e1b);color:#1a1405}
.cth{display:inline-block;width:100%;padding:8px 12px;border-radius:14px}
#mdlg{max-height:85vh;overflow:auto}
#efek{position:fixed;inset:0;z-index:60;pointer-events:none;overflow:hidden}
#efek i{position:absolute;top:-40px;font-style:normal;animation:mw-jatuh linear forwards}
@keyframes mw-jatuh{to{transform:translateY(110vh) rotate(540deg)}}
</style>`);

  /* ---------- Simpanan di HP ---------- */
  const baca = (k, bawaan) => { try { return JSON.parse(localStorage.getItem(k)) ?? bawaan; } catch { return bawaan; } };
  const tulis = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const atur = { tema: 'emas', gerak: true, ...baca('mewah', {}) };
  const terapkan = () => {
    document.body.classList.remove('mw', ...Object.keys(TEMA).map(k => 'mw-' + k));
    if (TEMA[atur.tema]) document.body.classList.add('mw', 'mw-' + atur.tema);
    document.body.classList.toggle('gerak', atur.gerak);
    tulis('mewah', atur);
  };
  terapkan();

  /* ---------- Bingkai dan gelembung ---------- */
  const hias = new Map(); // user_id -> { bingkai, gelembung }
  const milikku = () => ({ punya: [], bingkai: null, gelembung: null, ...baca('hias:' + me, {}) });
  const punyaOrang = id => id === me ? milikku() : hias.get(id);
  function cat() {
    document.querySelectorAll('.ava[data-user]').forEach(a => {
      const b = punyaOrang(a.dataset.user)?.bingkai;
      for (const k of Object.keys(BINGKAI)) a.classList.toggle('bk-' + k, k === b);
    });
  }
  let dijadwal = false;
  new MutationObserver(() => {
    if (dijadwal || !me) return;
    dijadwal = true;
    requestAnimationFrame(() => { dijadwal = false; cat(); });
  }).observe(document.body, { childList: true, subtree: true });

  // orang lain bisa melihat hiasanmu kalau sql/hiasan.sql sudah dijalankan
  let dimuat = 0;
  async function muatHias() {
    if (!me || Date.now() - dimuat < 60000) return;
    dimuat = Date.now();
    try {
      const { data } = await db.from('hiasan').select('user_id,bingkai,gelembung').limit(1000);
      (data || []).forEach(x => hias.set(x.user_id, x));
      cat();
    } catch {}
  }
  const bubbleSebelum = bubble;
  bubble = m => {
    bubbleSebelum(m);
    muatHias();
    const g = punyaOrang(m.sender)?.gelembung;
    if (GELEMBUNG[g]) $('log').querySelector(`[data-id="${m.id}"]`)?.classList.add('gl-' + g);
  };
  setInterval(() => { if (!document.hidden) muatHias(); }, 90000);
  setTimeout(muatHias, 3000);

  /* ---------- Toko (pakai koin game) ---------- */
  const koin = () => { const v = baca('koin:' + me, 1000000); return Number.isFinite(v) ? v : 1000000; };
  function pakai(jenis, id, harga) {
    const h = milikku(), kunci = jenis + ':' + id;
    if (id && !h.punya.includes(kunci)) {
      const sisa = koin() - harga;
      if (sisa < 0) return toast('Koin tidak cukup.');
      tulis('koin:' + me, sisa);
      h.punya.push(kunci);
      Promise.resolve(db.from('skor_game').upsert({ user_id: me, koin: sisa, diubah: new Date().toISOString() })).catch(() => {});
    }
    h[jenis] = id;
    tulis('hias:' + me, h);
    Promise.resolve(db.from('hiasan').upsert({ user_id: me, bingkai: h.bingkai, gelembung: h.gelembung })).catch(() => {});
    cat();
    toko();
  }
  function toko() {
    const h = milikku();
    const barang = (jenis, daftar) => Object.entries(daftar).map(([id, [nama, harga]]) => {
      const dipakai = h[jenis] === id;
      const ket = dipakai ? 'dipakai ✓' : h.punya.includes(jenis + ':' + id) ? 'pakai' : harga.toLocaleString('id-ID') + ' koin';
      const b = btn('', () => pakai(jenis, dipakai ? null : id, harga), dipakai ? 'go' : '');
      b.append(el('span', jenis === 'gelembung' ? 'cth gl-' + id : '', `${nama} · ${ket}`));
      return b;
    });
    modal(el('b', '', 'Toko hiasan'), el('small', '', `Koinmu: ${koin().toLocaleString('id-ID')}. Ketuk yang sedang dipakai untuk melepas.`),
      el('b', '', 'Bingkai profil'), ...barang('bingkai', BINGKAI),
      el('b', '', 'Gelembung chat'), ...barang('gelembung', GELEMBUNG));
  }
  function tampilan() {
    const pilih = (id, nama) => btn(nama + (atur.tema === id ? ' ✓' : ''), () => { atur.tema = id; terapkan(); tampilan(); }, atur.tema === id ? 'go' : '');
    modal(el('b', '', 'Tampilan mewah'),
      ...Object.entries(TEMA).map(([id, t]) => pilih(id, t[0])), pilih('asli', 'Tampilan asli'),
      btn('Animasi: ' + (atur.gerak ? 'nyala' : 'mati'), () => { atur.gerak = !atur.gerak; terapkan(); tampilan(); }),
      btn('Toko bingkai & gelembung', toko));
  }
  const menuLama = toggleMore;
  toggleMore = () => {
    menuLama();
    if ($('room').hidden) moremenu.append(btn('Tampilan mewah & toko', () => { closeMore(); tampilan(); }));
  };

  /* ---------- Efek layar penuh ---------- */
  function efek(isi) {
    if (!atur.gerak || $('efek') || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const layar = el('div');
    layar.id = 'efek';
    for (let n = 0; n < 45; n++) {
      const i = el('i', '', isi[n % isi.length]);
      i.style.cssText = `left:${Math.random() * 100}%;font-size:${16 + Math.random() * 22}px;animation-duration:${1.8 + Math.random() * 1.6}s;animation-delay:${Math.random() * .8}s`;
      layar.append(i);
    }
    document.body.append(layar);
    setTimeout(() => layar.remove(), 4300);
  }
  const PEMICU = [
    [/\b(sayang|love you|i love u|kangen)\b|❤️|😍/i, ['❤️', '💖', '💕']],
    [/\b(selamat|congrats|ulang tahun|hbd)\b|🎉/i, ['🎉', '🎊', '✨', '🥳']],
    [/\b(api|gas+|mantap)\b|🔥/i, ['🔥', '✨']]
  ];
  const terimaSebelum = receive;
  receive = async m => {
    const baru = !msgs.some(x => x.id === m.id);
    await terimaSebelum(m);
    if (baru && m.type === 'text' && other && partner(m) === other && Date.now() - new Date(m.created_at) < 15000) {
      const cocok = PEMICU.find(([pola]) => pola.test(m.body));
      if (cocok) efek(cocok[1]);
    }
  };
  const hasil = $('gm-hasil');
  if (hasil) new MutationObserver(() => { if (hasil.textContent.startsWith('Menang')) efek(['🪙', '🎉', '✨']); }).observe(hasil, { childList: true });
}
