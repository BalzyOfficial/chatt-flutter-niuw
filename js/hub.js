// Halaman Game: semua game jadi satu, dibuka dari menu titik tiga.
document.head.insertAdjacentHTML('beforeend', `<style>
#hub{position:fixed;inset:0;z-index:8;max-width:640px;margin:auto;overflow-y:auto;color:#fff;background:linear-gradient(160deg,#1b0f3b,#3a1466 45%,#0b2a5b);background-size:100% 100%;padding:calc(env(safe-area-inset-top) + 12px) 14px calc(env(safe-area-inset-bottom) + 24px)}
#hub[hidden]{display:none}
#hub h1{margin:6px 0 2px;font-size:34px;font-weight:900;background:linear-gradient(90deg,#ffd166,#ff5d8f,#7bdff2,#ffd166);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:hub-kilau 4s linear infinite}
#hub .atas{display:flex;justify-content:space-between;align-items:center}
#hub .atas button{background:#fff2;color:#fff;border:0;border-radius:99px;padding:8px 14px}
#hub select{width:100%;margin:12px 0;padding:12px;border-radius:14px;border:2px solid #fff4;background:#1b0f3b;color:#fff;font-size:16px}
#hub .kisi{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#hub .kartu{position:relative;overflow:hidden;min-height:138px;border:0;border-radius:22px;padding:14px;text-align:left;color:#fff;display:flex;flex-direction:column;justify-content:flex-end;gap:2px;box-shadow:0 10px 24px #0006;animation:hub-muncul .5s both cubic-bezier(.2,1.4,.4,1);animation-delay:calc(var(--n) * 70ms)}
#hub .kartu:active{transform:scale(.95)}
#hub .kartu i{position:absolute;right:10px;top:10px;font-style:normal;font-size:50px;filter:drop-shadow(0 6px 6px #0005);animation:hub-apung 2.4s ease-in-out infinite;animation-delay:calc(var(--n) * -350ms)}
#hub .kartu::after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 40%,#fff5 50%,transparent 60%);transform:translateX(-120%);animation:hub-sapu 4.5s infinite;animation-delay:calc(var(--n) * 400ms);pointer-events:none}
#hub .kartu b{font-size:18px;text-shadow:0 2px 4px #0006}
#hub .kartu small{font-size:12px;opacity:.95}
#hub .kartu.lebar{grid-column:1/-1;min-height:160px}
#hub .kartu.lebar i{font-size:84px}
@keyframes hub-muncul{from{opacity:0;transform:translateY(30px) scale(.8)}}
@keyframes hub-apung{50%{transform:translateY(-8px) rotate(8deg)}}
@keyframes hub-sapu{60%,100%{transform:translateX(120%)}}
@keyframes hub-kilau{to{background-position:300% 0}}
@media(prefers-reduced-motion:reduce){#hub *,#hub *::after{animation:none!important}}
</style>`);
{
  const DAFTAR = [
    ['perang', 'Zona Terakhir', 'Perang 3D, sampai 6 orang', '🪂', '#ff7b00,#c9184a'],
    ['suit', 'Suit', 'Batu, gunting, kertas', '✊', '#f72585,#7209b7'],
    ['dadu', 'Dadu', 'Pasang koin, kocok', '🎲', '#4361ee,#4cc9f0'],
    ['empat', 'Empat Sejajar', 'Duel 2 orang', '🔴', '#d00000,#ffba08'],
    ['kotak', 'Kotak-kotak', 'Rebut kotaknya', '🟦', '#007f5f,#80b918'],
    ['ular', 'Ular Tangga', 'Naik tangga, awas ular', '🐍', '#06a77d,#f4a261'],
    ['kata', 'Tebak Kata', 'Mabar, beri petunjuk', '🗣️', '#9d4edd,#ff6d00'],
    ['hitung', 'Adu Hitung', 'Siapa paling cepat', '⚡', '#0077b6,#8338ec']
  ];
  const view = el('section');
  view.id = 'hub';
  view.hidden = true;
  view.innerHTML = `<div class="atas"><button id="hub-tutup" type="button">‹ Kembali</button><button id="hub-peringkat" type="button">🏆 Peringkat</button></div>
<h1>Game Obrol</h1><small id="hub-koin"></small>
<select id="hub-lawan" aria-label="Main dengan siapa"></select>
<div class="kisi"></div>`;
  document.body.append(view);
  const tutup = () => view.hidden = true;

  function main(id) {
    const lawan = $('hub-lawan').value;
    if (!lawan && (id === 'kata' || id === 'hitung')) return toast('Game mabar: pilih teman atau grup dulu di atas.');
    tutup();
    if (lawan && (lawan !== other || $('room').hidden)) open(lawan);
    if (id === 'suit' || id === 'dadu') return lawan ? gameKlasik.tantang(id) : gameKlasik.lawanHP(id);
    if (id === 'kata' || id === 'hitung') return gameMabar(id);
    gameDuel(id, !!lawan);
  }
  DAFTAR.forEach(([id, nama, ket, ikonnya, warna], n) => {
    const k = btn('', () => main(id), 'kartu' + (n ? '' : ' lebar'));
    k.style.cssText = `--n:${n};background:linear-gradient(135deg,${warna})`;
    k.append(el('i', '', ikonnya), el('b', '', nama), el('small', '', ket));
    view.querySelector('.kisi').append(k);
  });

  function buka() {
    const diChat = !$('room').hidden && other ? other : '';
    const ids = [...new Set([diChat, ...[...msgs].reverse().map(partner)])].filter(id => id && id !== me && (groups.get(id)?.name || names[id]));
    $('hub-lawan').replaceChildren(new Option('Main sendiri / undang lewat link', ''),
      ...ids.map(id => new Option('Lawan: ' + (groups.get(id)?.name || names[id]), id)));
    $('hub-lawan').value = diChat && ids.includes(diChat) ? diChat : '';
    let k = null;
    try { k = localStorage.getItem('koin:' + me); } catch {}
    $('hub-koin').textContent = `🪙 ${Number(k ?? 1000000).toLocaleString('id-ID')} koin · semua game bisa onmic`;
    view.scrollTop = 0;
    view.hidden = false;
  }
  $('hub-tutup').onclick = tutup;
  $('hub-peringkat').onclick = () => { tutup(); gameKlasik.peringkat(); };
  $('logout').addEventListener('click', tutup);
  const menuLama = toggleMore;
  toggleMore = () => {
    menuLama();
    moremenu.append(btn('🎮 Game', () => { closeMore(); buka(); }));
  };
}
