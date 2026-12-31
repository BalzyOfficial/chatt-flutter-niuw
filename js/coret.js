// Papan coret bareng: garis disiarkan langsung lewat Realtime, tidak disimpan di server.
document.head.insertAdjacentHTML('beforeend', `<style>
#coretpage{position:fixed;inset:0;z-index:9;max-width:640px;margin:auto;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);padding-bottom:env(safe-area-inset-bottom)}
#coretpage header{flex:none;padding-top:calc(env(safe-area-inset-top) + 10px)}
#coretpage header small{display:block;font-size:12px;font-weight:400;opacity:.8}
#cr-area{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:8px}
#cr-kanvas{background:#fff;border-radius:12px;touch-action:none;box-shadow:0 2px 14px #0003}
#cr-alat{flex:none;display:flex;gap:8px;justify-content:center;flex-wrap:wrap;padding:10px}
#cr-alat .cr-warna{width:38px;height:38px;min-width:38px;padding:0;border-radius:50%;border:3px solid transparent}
#cr-alat .on{border-color:var(--ink)}
body:has(#call:not([hidden])) #coretpage,body:has(#gcall:not([hidden])) #coretpage{display:none}
</style>`);

{
  const WARNA = ['#111b21', '#e53935', '#1e88e5', '#00a884', '#fb8c00', '#8e24aa', '#ffffff'];
  const UKURAN = 1000; // koordinat papan, sama di semua HP
  const view = el('section');
  view.id = 'coretpage';
  view.hidden = true;
  view.innerHTML = `<header><button id="cr-tutup" type="button" aria-label="Kembali">${ikon('back')}</button><b>Papan coret<small id="cr-orang"></small></b></header>
<div id="cr-area"><canvas id="cr-kanvas" width="${UKURAN}" height="${UKURAN}"></canvas></div>
<div id="cr-alat"></div>`;
  document.body.append(view);
  const kanvas = $('cr-kanvas'), ctx = kanvas.getContext('2d');

  let ruang = null;
  let garis = [];          // potongan garis: { w: warna, t: tebal, p: [x,y,x,y,...] }
  let warna = WARNA[0], tebal = 8;
  let coret = null, antre = null; // potongan yang sedang digambar

  const sah = g => g && WARNA.includes(g.w) && g.t > 0 && g.t <= 80 && Array.isArray(g.p) && g.p.length >= 4 && g.p.length <= 400 && g.p.every(Number.isFinite);
  function gambar(g) {
    ctx.strokeStyle = g.w;
    ctx.lineWidth = g.t;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(g.p[0], g.p[1]);
    for (let i = 2; i < g.p.length; i += 2) ctx.lineTo(g.p[i], g.p[i + 1]);
    ctx.stroke();
  }
  const ulang = () => { ctx.clearRect(0, 0, UKURAN, UKURAN); garis.forEach(gambar); };
  const simpan = g => { garis.push(g); if (garis.length > 2000) garis.shift(); };
  const siar = (event, payload = {}) => ruang?.send({ type: 'broadcast', event, payload });
  const kirim = () => {
    if (antre && antre.p.length >= 4) {
      simpan(antre);
      siar('garis', antre);
      antre = { ...antre, p: antre.p.slice(-2) };
    }
  };

  const titik = e => {
    const k = kanvas.getBoundingClientRect();
    return [Math.round((e.clientX - k.left) / k.width * UKURAN), Math.round((e.clientY - k.top) / k.height * UKURAN)];
  };
  kanvas.onpointerdown = e => {
    if (coret !== null) return;
    coret = e.pointerId;
    kanvas.setPointerCapture(coret);
    const [x, y] = titik(e);
    antre = { w: warna, t: warna === '#ffffff' ? tebal * 5 : tebal, p: [x, y, x + 1, y] };
    gambar(antre);
  };
  kanvas.onpointermove = e => {
    if (e.pointerId !== coret) return;
    const [x, y] = titik(e);
    gambar({ ...antre, p: [...antre.p.slice(-2), x, y] });
    antre.p.push(x, y);
    if (antre.p.length >= 24) kirim();
  };
  kanvas.onpointerup = kanvas.onpointercancel = e => {
    if (e.pointerId !== coret) return;
    kirim();
    coret = antre = null;
  };

  const ukur = () => {
    const a = $('cr-area');
    const s = Math.max(0, Math.min(a.clientWidth, a.clientHeight) - 16);
    kanvas.style.width = kanvas.style.height = s + 'px';
  };
  new ResizeObserver(ukur).observe($('cr-area'));

  function tutup() {
    const r = ruang;
    ruang = null;
    if (r) db.removeChannel(r);
    garis = [];
    coret = antre = null;
    ulang();
    view.hidden = true;
  }
  view.tutup = tutup;
  function buka(kode) {
    tutup();
    view.hidden = false;
    const channel = db.channel('coret:' + kode, { config: { presence: { key: me + ':' + Math.random().toString(36).slice(2) } } });
    ruang = channel;
    $('cr-orang').textContent = 'Menghubungkan…';
    const terima = (event, fn) => channel.on('broadcast', { event }, ({ payload }) => { if (ruang === channel) fn(payload || {}); });
    channel.on('presence', { event: 'sync' }, () => { if (ruang === channel) $('cr-orang').textContent = Object.keys(channel.presenceState()).length + ' orang di papan'; });
    terima('garis', g => { if (sah(g)) { simpan(g); gambar(g); } });
    terima('hapus', () => { garis = []; ulang(); });
    // yang baru masuk meminta gambar yang sudah ada
    terima('halo', () => { for (let i = 0; i < garis.length; i += 100) siar('riwayat', { dari: i, garis: garis.slice(i, i + 100) }); });
    let menunggu = true;
    terima('riwayat', r => {
      if (!menunggu || !Array.isArray(r.garis)) return;
      garis.push(...r.garis.filter(sah));
      ulang();
      clearTimeout(channel.jeda);
      channel.jeda = setTimeout(() => { menunggu = false; }, 2000);
    });
    channel.subscribe(async status => {
      if (ruang !== channel || status !== 'SUBSCRIBED') return;
      await channel.track({ user: me });
      siar('halo');
      setTimeout(() => { if (!garis.length) menunggu = false; }, 3000);
    });
  }

  const tombolWarna = WARNA.map(w => {
    const b = btn('', () => {
      warna = w;
      tombolWarna.forEach(x => x.classList.toggle('on', x === b));
    }, 'cr-warna');
    b.style.background = w;
    b.setAttribute('aria-label', w === '#ffffff' ? 'Penghapus' : 'Warna');
    if (w === '#ffffff') { b.textContent = '⌫'; b.style.color = '#111b21'; b.style.borderColor = '#cfd6da'; }
    return b;
  });
  tombolWarna[0].classList.add('on');
  $('cr-alat').append(...tombolWarna,
    btn('Tebal', e => { tebal = tebal === 8 ? 24 : 8; toast(tebal === 8 ? 'Kuas tipis' : 'Kuas tebal', false); }),
    btn('Bersihkan', () => { if (confirm('Bersihkan papan untuk semua orang?')) { garis = []; ulang(); siar('hapus'); } }));
  $('cr-tutup').onclick = tutup;
  $('logout').addEventListener('click', tutup);

  obrolBareng.daftar({ awalan: 'obrol-coret', tombol: 'Buka papan coret', buka });
  const menuLama = toggleMore;
  toggleMore = () => {
    menuLama();
    if (!$('room').hidden && other) moremenu.append(btn('Papan coret bareng', () => { closeMore(); obrolBareng.undang('obrol-coret', 'Ayo corat-coret bareng', buka); }));
  };
}
