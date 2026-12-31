// Tombol speaker (APK) dan tombol panggilan yang mengecil saat tidak dipakai.
gaya(`
.cbar{gap:8px!important;transition:padding .25s,background .25s}
.cbar button{width:min(56px,12vw)!important;height:min(56px,12vw)!important;flex:none;transition:width .25s,height .25s,opacity .25s}
.cbar .i{transition:width .25s,height .25s}
.sepi .cbar{padding:8px 8px 10px!important;background:#1f2c3466!important}
.sepi .cbar button{width:34px!important;height:34px!important;opacity:.6}
.sepi .cbar .i{width:17px;height:17px}
.sepi .ctop,.sepi .mini{opacity:.35}
`);
{
  const Native = window.Capacitor?.isNativePlatform?.() && Capacitor.Plugins.ObrolCall;
  const layar = [$('call'), $('gcall')];
  const ikonSpeaker = '<svg class="i" viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/></svg>';
  let keras = false, aktif = false, sentuh = Date.now();

  const terapkan = () => Native?.speaker({ on: keras }).catch(() => {});
  const tombol = [['cspk', 'end'], ['gspk', 'gend']].map(([id, sebelum]) => {
    const b = btn('', () => { keras = !keras; tandai(); terapkan(); });
    b.id = id;
    b.innerHTML = ikonSpeaker;
    b.title = 'Speaker';
    b.setAttribute('aria-label', 'Speaker');
    b.hidden = !Native;
    $(sebelum).before(b);
    return b;
  });
  const tandai = () => tombol.forEach(b => b.classList.toggle('on', keras));

  // ketukan pertama pada tombol kecil hanya membesarkan, supaya tidak salah tekan "Tutup"
  let telan = false;
  layar.forEach(l => {
    l.addEventListener('pointerdown', e => {
      sentuh = Date.now();
      telan = l.classList.contains('sepi') && !!e.target.closest('.cbar');
      l.classList.remove('sepi');
    }, true);
    l.addEventListener('click', e => {
      if (telan) { e.stopPropagation(); e.preventDefault(); }
      telan = false;
    }, true);
  });

  setInterval(() => {
    const buka = layar.find(l => !l.hidden);
    const berdering = !$('answer').hidden && !$('call').hidden || !$('gjoin').hidden && !$('gcall').hidden;
    // mengecil hanya setelah tersambung dan 5 detik tidak disentuh
    const tersambung = buka && !berdering && (buka.id === 'gcall' || since);
    layar.forEach(l => l.classList.toggle('sepi', l === buka && !!tersambung && Date.now() - sentuh > 5000));
    const jalan = !!buka && !berdering;
    if (jalan && !aktif) {
      // video mulai dengan loudspeaker, telepon suara dengan earpiece
      keras = !!media()?.getVideoTracks().length;
      sentuh = Date.now();
      tandai();
    }
    if (jalan) terapkan(); // WebView kadang mengubah jalur suara sendiri
    else if (aktif) Native?.speaker({ reset: true }).catch(() => {});
    aktif = jalan;
  }, 1000);
}
