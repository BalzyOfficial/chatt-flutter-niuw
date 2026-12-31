// Emoji, tautan undangan panggilan, tombol status, dan tampilan yang lebih hidup.
const gaya = css => document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);
gaya(`
:root{--aksen:#00a884}
.go{background:var(--aksen)}
button,.file{transition:transform .12s,filter .12s}button:active,.file:active{transform:scale(.94);filter:brightness(.92)}
.row:active{background:var(--soft)}
.msg{border-radius:14px;border-top-left-radius:3px}.msg.me{border-radius:14px;border-top-right-radius:3px}.msg.stk{border-radius:14px}
.msg.baru{animation:masuk .22s ease-out}@keyframes masuk{from{opacity:0;transform:translateY(10px) scale(.96)}}
.msg.jumbo>span:not(.who,.quote){font-size:42px;line-height:1.25}
#bar textarea{border-radius:22px}#bar>button.go,#bar>#rec{border-radius:50%}
#new{border-radius:18px}
#mdlg{margin:auto auto 0;width:min(100%,640px);max-width:100%}
#mdlg[open]{animation:naik .22s ease-out}@keyframes naik{from{transform:translateY(60px);opacity:0}}
#mdlg .card{border-radius:26px 26px 0 0;padding:18px 16px calc(16px + env(safe-area-inset-bottom));gap:8px}
.aksi{width:100%;justify-content:flex-start!important;text-align:left;gap:14px;padding:10px;border-radius:16px!important;background:none;flex:none}
.aksi>i{flex:none;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;color:#fff;background:var(--w,var(--aksen));font-style:normal;font-size:21px}
.aksi span{min-width:0}.aksi b,.aksi small{display:block}.aksi small{opacity:.65;font-size:13px}
.pilihfile{display:flex!important;flex-direction:column;min-height:130px;border:2px dashed var(--aksen);border-radius:18px!important;overflow:hidden}
.pilihfile img,.pilihfile video{max-width:100%;max-height:220px;border-radius:12px}
#mdlg textarea{width:100%;min-height:110px;font:inherit;font-size:18px;border:0;border-radius:18px;padding:14px;background:var(--soft);color:var(--ink);resize:none}
.tambah{position:fixed;z-index:2;right:max(16px,calc(50vw - 304px));bottom:calc(84px + env(safe-area-inset-bottom));width:58px;height:58px;padding:0;border-radius:18px;box-shadow:0 5px 16px #0004}.tambah .i{width:28px;height:28px}
#stickers{max-height:230px;align-content:flex-start;padding-top:0}
#tab{position:sticky;top:0;z-index:1;width:100%;display:flex;background:var(--bg);padding:6px 0;gap:6px}
#stickers #tab button{flex:1;font-size:14px;min-height:34px;padding:4px;background:var(--soft)}#stickers #tab button.on{background:var(--aksen);color:#fff}
#egrid{width:100%;display:grid;grid-template-columns:repeat(auto-fill,minmax(42px,1fr))}
#stickers #egrid button{font-size:27px;min-width:0;min-height:44px;padding:0}
#stickers.emo>:not(#tab,#egrid){display:none!important}#stickers:not(.emo)>#egrid{display:none}
#tamu{width:100%;height:100%;max-width:640px;max-height:100%;border:0;padding:0;background:#0b141a}#tamu iframe{width:100%;height:100%;border:0}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`);
{
  const lama = applyLook;
  applyLook = () => { lama(); document.documentElement.style.setProperty('--aksen', (COLORS[look.color] || COLORS.hijau)[1]); };
  applyLook();
}
const aksi = (ikonnya, warna, judul, ket, fn) => {
  const b = btn('', fn, 'aksi'), i = el('i', '', ikonnya), s = el('span');
  i.style.setProperty('--w', warna);
  s.append(el('b', '', judul), el('small', '', ket));
  b.append(i, s);
  return b;
};

/* Keyboard tetap terbuka setelah kirim: tombol kirim tidak boleh mengambil fokus */
['pointerdown', 'mousedown'].forEach(n => kirim.addEventListener(n, e => e.preventDefault()));

/* Emoji */
{
  const panel = $('stickers'), tab = el('div'), grid = el('div'), input = $('text');
  tab.id = 'tab';
  grid.id = 'egrid';
  const daftar = '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 🤑 🤗 🤭 🤫 🤔 🤐 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 😴 😷 🤒 🤢 🤮 🥵 🥶 😵 🤯 🥳 😎 🤓 😕 😟 🙁 😮 😲 😳 🥺 😨 😰 😢 😭 😱 😖 😩 😫 🥱 😤 😡 😠 🤬 😈 💀 💩 🤡 👻 👽 🤖 🙈 🙉 🙊 👍 👎 👊 ✊ 🤛 🤜 👏 🙌 🤲 🤝 🙏 👋 🤚 ✋ 👌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 💪 👀 🧠 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💕 💞 💓 💖 💘 💯 💢 💥 💫 💦 💨 💬 💤 🔥 ✨ 🌟 ⭐ 🌈 ☀️ 🌙 ⚡ 🌧️ 🎉 🎊 🎁 🎂 🏆 ⚽ 🎮 🎧 🎵 📷 📱 💻 💰 💸 ✅ ❌ ❓ ❗ ☕ 🍵 🍔 🍟 🍕 🍜 🍚 🍗 🍰 🍫 🍉 🍓 🍌 🌹 🌸 🐱 🐶 🐼 🐵 🐔 🚗 🏍️ ✈️ 🏠 🕌 🌙'.split(' ');
  [...new Set(daftar)].forEach(e => {
    const b = btn(e, () => {
      input.setRangeText(e, input.selectionStart, input.selectionEnd, 'end');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    b.addEventListener('pointerdown', ev => ev.preventDefault());
    grid.append(b);
  });
  const mode = emo => {
    panel.classList.toggle('emo', emo);
    [...tab.children].forEach((b, i) => b.classList.toggle('on', (i === 0) === emo));
  };
  tab.append(btn('Emoji', () => mode(true)), btn('Stiker', () => mode(false)));
  panel.prepend(tab, grid);
  mode(true);
  $('stk').setAttribute('aria-label', 'Emoji dan stiker');
  $('stk').addEventListener('click', () => { if (!panel.hidden) input.blur(); });
  input.addEventListener('focus', () => panel.hidden = true);
}

/* Gelembung: animasi pesan baru dan emoji besar */
{
  const lama = bubble;
  bubble = m => {
    if (hidden.has(m.id)) return;
    lama(m);
    const d = $('log').querySelector(`[data-id="${m.id}"]`);
    if (!d) return;
    if (Date.now() - new Date(m.created_at) < 4000) d.classList.add('baru');
    if (m.type === 'text' && !m.deleted_at && /^(?=.*\p{Extended_Pictographic})[^\p{L}\p{N}]{1,12}$/u.test(m.body)) d.classList.add('jumbo');
  };
}

/* Tautan undangan panggilan (bisa dibuka tanpa aplikasi dan tanpa akun) */
function bukaTamu(kode) {
  if (call) return toast('Kamu sedang dalam panggilan.');
  const d = el('dialog'), f = el('iframe'), token = call = {};
  d.id = 'tamu';
  f.allow = 'camera; microphone; display-capture; autoplay; clipboard-write; web-share';
  const nama = $('myname').textContent.split('@')[1] || '';
  f.src = `gabung.html?nama=${encodeURIComponent(nama)}#${kode}`;
  const pesan = e => { if (e.source === f.contentWindow && e.data === 'tutup') d.close(); };
  addEventListener('message', pesan);
  d.onclose = () => { window.Capacitor?.Plugins?.ObrolCall?.set({ active: false }).catch(() => {}); removeEventListener('message', pesan); if (call === token) call = null; d.remove(); };
  d.append(f);
  document.body.append(d);
  d.showModal();
}
function buatTautan() {
  const dasar = window.WEB_URL_OBROL || (window.Capacitor?.isNativePlatform?.() ? '' : new URL('.', location.href).href);
  if (!dasar) return toast('Isi WEB_URL_OBROL di config.js dengan alamat web Obrol.');
  const buat = video => {
    const kode = (video ? 'v.' : 's.') + Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join('');
    const url = new URL('gabung.html#' + kode, dasar.replace(/\/?$/, '/')).href;
    const teks = `Gabung ${video ? 'video call' : 'panggilan suara'} Obrol: ${url}`;
    const tutup = fn => () => { $('mdlg').close(); fn(); };
    const salin = () => navigator.clipboard.writeText(url).then(() => toast('Tautan disalin.', false), () => toast('Gagal menyalin.'));
    const bagikan = () => {
      const share = window.Capacitor?.Plugins?.Share;
      if (share) return share.share({ text: teks }).catch(() => {});
      return navigator.share ? navigator.share({ text: teks }).catch(() => {}) : salin();
    };
    const tujuan = !$('room').hidden && other;
    modal(el('b', '', 'Tautan siap'), el('small', '', url),
      aksi(video ? '🎥' : '📞', '#00a884', 'Gabung sekarang', 'Masuk dan tunggu temanmu', tutup(() => bukaTamu(kode))),
      aksi('📤', '#2a9ddb', 'Bagikan', 'Lewat WhatsApp, SMS, dan lainnya', bagikan),
      aksi('📋', '#8a63d2', 'Salin tautan', 'Tempel di mana saja', salin),
      ...(tujuan ? [aksi('💬', '#d9487a', 'Kirim ke chat ini', names[tujuan] || '', tutup(() => send('text', teks, tujuan)))] : []));
  };
  modal(el('b', '', 'Buat tautan panggilan'),
    aksi('🎥', '#00a884', 'Video call', 'Maksimal 6 orang', () => buat(true)),
    aksi('📞', '#2a9ddb', 'Panggilan suara', 'Maksimal 6 orang', () => buat(false)));
}
const barisTautan = () => aksi('🔗', 'var(--aksen)', 'Buat tautan panggilan', 'Teman bisa gabung tanpa aplikasi', buatTautan);
{
  const lama = renderCalls;
  renderCalls = () => { lama(); $('calls').prepend(barisTautan()); };
  renderCalls();
  const menuLama = toggleMore;
  toggleMore = () => { menuLama(); moremenu.append(btn('Buat tautan panggilan', () => { closeMore(); buatTautan(); })); };
}
// tautan undangan yang diketuk di chat dibuka di dalam aplikasi
$('log').addEventListener('click', e => {
  const kode = e.target.closest('a.url')?.href.match(/gabung\.html#([sv]\.[a-f0-9]{24})$/)?.[1];
  if (kode) { e.preventDefault(); bukaTamu(kode); }
});

/* Status: baris "Status saya" dan lembar pilihan berwarna */
const pilihStatus = () => modal(el('b', '', 'Buat status'),
  aksi('📷', '#00a884', 'Foto', 'Dari kamera atau galeri', () => createStory('photo')),
  aksi('🎬', '#d9487a', 'Video', 'Maksimal 25 MB', () => createStory('video')),
  aksi('✏️', '#8a63d2', 'Teks', 'Tulis yang kamu pikirkan', () => createStory('text')),
  aksi('🔗', '#2a9ddb', 'Tautan', 'Bagikan alamat web', () => createStory('link')));
createStory = kind => {
  const media = kind === 'photo' || kind === 'video';
  const cap = Object.assign(el('textarea'), { placeholder: kind === 'text' ? 'Tulis status kamu…' : 'Keterangan (opsional)', maxLength: 700 });
  const url = Object.assign(el('input'), { type: 'url', placeholder: 'https://contoh.com' });
  const file = Object.assign(el('input'), { type: 'file', accept: kind === 'video' ? 'video/*' : 'image/*', hidden: true });
  const kotak = el('label', 'file pilihfile'), isi = el('span', '', kind === 'video' ? '🎬 Pilih video' : '🖼️ Pilih foto');
  kotak.append(isi, file);
  let pratinjau;
  file.onchange = () => {
    const f = file.files[0];
    if (!f) return;
    if (pratinjau) URL.revokeObjectURL(pratinjau.src);
    pratinjau?.remove();
    pratinjau = Object.assign(el(kind === 'video' ? 'video' : 'img'), { src: URL.createObjectURL(f), muted: true });
    kotak.append(pratinjau);
    isi.textContent = 'Ganti';
  };
  const kirimStatus = btn('Bagikan status', async () => {
    const f = file.files[0];
    let text = cap.value.trim(), path = null;
    if (media && !f) return toast('Pilih media terlebih dahulu.');
    if (media && f.size > 25 * 1024 * 1024) return toast('Ukuran maksimal 25 MB.');
    if (kind === 'link') {
      if (!/^https?:\/\/\S+$/i.test(url.value.trim())) return toast('Tautan tidak valid.');
      text = url.value.trim() + (text ? '\n' + text : '');
    } else if (!media && !text) return toast('Tulis status terlebih dahulu.');
    kirimStatus.disabled = true;
    kirimStatus.textContent = 'Mengirim…';
    if (media) path = await put('story', f);
    if (!media || path) {
      const { error } = await db.from('stories').insert({ path, type: kind === 'photo' ? 'image' : kind, caption: text });
      if (!error) { $('mdlg').close(); toast('Status dibagikan.', false); return loadStories(); }
      if (path) await db.storage.from('media').remove([path]);
      toast('Status belum bisa disimpan: ' + error.message);
    }
    kirimStatus.disabled = false;
    kirimStatus.textContent = 'Bagikan status';
  }, 'go');
  modal(el('b', '', 'Status baru'), ...(media ? [kotak] : kind === 'link' ? [url] : []), cap, kirimStatus);
};
{
  const lama = loadStories;
  loadStories = async () => {
    await lama();
    const { data } = await db.from('stories').select().eq('user_id', me).gt('created_at', new Date(Date.now() - 864e5).toISOString()).order('id');
    const box = $('stories'), list = data || [];
    $('cap')?.remove();
    box.querySelectorAll(`.storyplus, .saya, .tambah, .row[data-chat="${me}"]`).forEach(n => n.remove());
    box.querySelectorAll('.sec').forEach(n => { if (!n.nextElementSibling?.matches('.row')) n.remove(); });
    // satu baris "Status saya": lihat kalau sudah ada, buat kalau belum
    const saya = aksi('', '', 'Status saya', list.length ? `${list.length} status, ${when(list.at(-1).created_at)}` : 'Ketuk untuk menambahkan',
      () => list.length ? show(list, 0) : pilihStatus());
    const foto = ava(me);
    if (list.length) foto.classList.add('status');
    saya.classList.add('saya');
    saya.firstChild.replaceWith(foto);
    const tambah = isiIkon(btn('', pilihStatus, 'tambah go'), 'plus');
    tambah.setAttribute('aria-label', 'Tambah status');
    box.prepend(saya);
    box.append(tambah);
  };
}

/* Bagikan layar saat video call (hanya browser yang mendukung getDisplayMedia) */
gaya(`#call.voice #cshare{display:none}
#call video.layar,#gcall video.layar{transform:none!important;object-fit:contain!important;background:#000}`);
// layar berbentuk melebar ditampilkan utuh, tidak dipotong
document.addEventListener('resize', e => {
  const v = e.target;
  if (v.tagName === 'VIDEO' && v.closest('#call,#gcall')) v.style.setProperty('object-fit', v.videoWidth > v.videoHeight ? 'contain' : 'cover', 'important');
}, true);
if (bisaBagiLayar()) {
  let layar = null, asal = null, sumber = null, sibuk = false;
  const tombol = [];
  const ganti = t => connections().forEach(c => {
    const s = c.peerConnection?.getSenders().find(x => x.track?.kind === 'video');
    if (s && t && s.track !== t) s.replaceTrack(t).catch(() => {});
  });
  const pratinjau = t => {
    const video = call && !room ? $('local') : $('ggrid').querySelector('[data-peer="me"] video');
    if (!video) return;
    video.srcObject = t ? new MediaStream([t]) : media();
    video.classList.toggle('layar', !!t);
  };
  const berhenti = () => {
    if (!layar) return;
    sumber.stop();
    layar = sumber = null;
    if (media() === asal) { ganti(asal?.getVideoTracks()[0]); pratinjau(null); }
    else $('local').classList.remove('layar');
    tombol.forEach(b => b.classList.remove('on'));
  };
  const bagi = async () => {
    if (layar) return berhenti();
    const m = media();
    if (!m?.getVideoTracks().length) return toast('Bagikan layar hanya di video call.', false);
    if (sibuk) return;
    sibuk = true;
    let baru;
    try { baru = await ambilLayar(berhenti); }
    catch (e) { return toast(e.message === 'kosong' ? 'Layar tidak terekam. Coba lagi dan pilih "Seluruh layar".' : 'Bagikan layar dibatalkan.', false); }
    finally { sibuk = false; }
    if (media() !== m) return baru.stop();
    sumber = baru;
    const t = layar = baru.track;
    asal = m;
    ganti(t);
    pratinjau(t);
    tombol.forEach(b => b.classList.add('on'));
    toast('Layar kamu sedang dibagikan.', false);
  };
  [['cshare', 'end'], ['gshare', 'gend']].forEach(([id, sebelum]) => {
    const b = btn('🖥️', bagi);
    b.id = id;
    b.title = 'Bagikan layar';
    b.setAttribute('aria-label', 'Bagikan layar');
    $(sebelum).before(b);
    tombol.push(b);
  });
  // peserta baru atau ganti kamera tetap menerima layar; panggilan selesai = berhenti
  setInterval(() => { if (layar) media() === asal ? ganti(layar) : berhenti(); }, 1000);
}
