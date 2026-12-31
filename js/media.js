// Foto/video ala WhatsApp (gelembung, pratinjau kirim, layar penuh) dan penampil status.
gaya(`
.msg.media{padding:3px;position:relative}
.msg.media>img,.msg.media>video{width:min(66vw,300px);height:auto;aspect-ratio:4/5;max-height:360px;object-fit:cover;border-radius:12px;background:#8883;cursor:pointer}
.msg.media>small{position:absolute;right:9px;bottom:8px;margin:0;opacity:1;color:#fff;background:#0007;border-radius:10px;padding:1px 7px}
.msg.media.vid::after{content:'▶';position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:54px;height:54px;border-radius:50%;background:#0009;color:#fff;font-size:22px;display:grid;place-items:center;pointer-events:none}
#full>.kepala{position:absolute;top:calc(env(safe-area-inset-top) + 14px);left:66px;right:70px;color:#fff;font-size:14px;text-shadow:0 1px 3px #000}
#full>button:first-of-type{width:44px;height:44px;padding:0;border-radius:50%;background:#0007;color:#fff}
#kirimmedia{width:100%;height:100%;max-width:640px;max-height:100%;border:0;padding:0;background:#000;color:#fff}
#kirimmedia[open]{display:flex;flex-direction:column}
#kirimmedia>img,#kirimmedia>video{flex:1;min-height:0;width:100%;object-fit:contain}
#kirimmedia header{background:none;box-shadow:none}
#kirimmedia footer{display:flex;gap:8px;align-items:center;padding:10px}
#kirimmedia input{background:#202c33;color:#fff}
#kirimmedia footer button{width:48px;height:48px;padding:0;flex:none;border-radius:50%;background:#202c33;color:#fff}
#kirimmedia footer .on{background:#fff;color:#000}#kirimmedia footer .go{background:var(--aksen)}
#view{padding:0;gap:0;justify-content:flex-start;max-width:640px;margin:auto}
#view .garis{display:flex;gap:4px;width:100%;padding:calc(env(safe-area-inset-top) + 8px) 8px 0}
#view .garis i{flex:1;height:3px;border-radius:2px;background:#fff4;overflow:hidden}
#view .garis b{display:block;height:100%;width:0;background:#fff}
#view header{width:100%;background:none;box-shadow:none}#view header span:not(.ava){flex:1;min-width:0}#view header small{display:block;opacity:.7}
#view header button{background:none}
#view .isi{flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#view .isi img,#view .isi video{width:100%;height:100%;max-height:100%;object-fit:contain;pointer-events:none}
#view .isi.teks{background:#5b3fa0;font-size:26px;text-align:center;padding:24px;white-space:pre-wrap;overflow-wrap:anywhere;overflow:auto}
#view .isi a{color:#fff}
#view .ket{margin:0;padding:10px 16px;text-align:center;white-space:pre-wrap;max-height:22%;overflow:auto}
#view .bawah{width:100%;display:flex;gap:6px;align-items:center;justify-content:center;padding:8px 10px max(8px,env(safe-area-inset-bottom))}
#view form{flex:1;padding:0}#view form input{background:#202c33;color:#fff}
#view .bawah button{flex:none;background:#202c33;color:#fff;min-width:46px;height:46px}
#view .bawah .suka svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2}#view .bawah .suka.on svg{fill:#ff3b5c;stroke:#ff3b5c}
.komen{display:flex;gap:8px;align-items:flex-start;text-align:left}.komen>div{flex:1;min-width:0;overflow-wrap:anywhere}.komen .ava{width:34px;height:34px;font-size:14px}
`);

// poster gelap menggantikan ikon abu-abu bawaan Android, lalu diganti cuplikan videonya
const POSTER = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="4" height="5"><rect width="4" height="5" fill="%23202c33"/></svg>';
const cuplikan = new Map();
function thumbnail(path, video) {
  if (cuplikan.has(path)) return void (video.poster = cuplikan.get(path));
  sign(path).then(url => {
    if (!url) return;
    const v = Object.assign(el('video'), { crossOrigin: 'anonymous', muted: true, playsInline: true, preload: 'auto', src: url + '#t=0.1' });
    const selesai = () => { v.removeAttribute('src'); v.load(); };
    v.onloadeddata = () => setTimeout(() => {
      if (!v.videoWidth) return;
      const k = Math.min(1, 480 / v.videoWidth), c = Object.assign(el('canvas'), { width: v.videoWidth * k, height: v.videoHeight * k });
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      try { cuplikan.set(path, c.toDataURL('image/jpeg', .7)); video.poster = cuplikan.get(path); } catch {}
      selesai();
    }, 150);
    v.play().then(() => v.pause()).catch(() => {});
  });
}

/* Gelembung foto/video */
{
  const lama = bubble;
  bubble = m => {
    if (hidden.has(m.id)) return;
    lama(m);
    const d = $('log').querySelector(`[data-id="${m.id}"]`);
    const media = d?.querySelector(':scope>img:not(.st),:scope>video');
    if (!media || m.deleted_at) return;
    d.classList.add('media');
    if (media.tagName === 'VIDEO') {
      d.classList.add('vid');
      media.controls = false;
      media.removeAttribute('controls');
      media.playsInline = true;
      media.preload = 'none';
      media.poster = POSTER;
      thumbnail(m.body, media);
    }
  };
}
$('log').addEventListener('click', e => {
  const id = e.target.closest('.msg.media')?.dataset.id, box = $('full');
  const m = msgs.find(x => String(x.id) === id);
  if (!m || !box || box.querySelector('.kepala')) return;
  const k = el('div', 'kepala');
  k.append(el('b', '', m.sender === me ? 'Kamu' : names[m.sender] || ''), el('div', '', when(m.created_at)));
  box.append(k);
  const tutup = box.querySelector('button');
  isiIkon(tutup, 'back');
  tutup.setAttribute('aria-label', 'Kembali');
});

/* Pratinjau sebelum kirim, dengan keterangan */
chooseSend = (blob, to) => {
  if (blob.size > 25 * 1024 * 1024) return toast('Ukuran maksimal 25 MB.');
  const video = blob.type.startsWith('video'), d = el('dialog'), url = URL.createObjectURL(blob);
  const media = Object.assign(el(video ? 'video' : 'img'), { src: url });
  if (video) { media.controls = media.playsInline = true; media.poster = POSTER; media.preload = 'auto'; media.src = url + '#t=0.1'; }
  d.id = 'kirimmedia';
  const head = el('header'), x = isiIkon(btn('', () => d.close()), 'close'), foot = el('footer');
  x.setAttribute('aria-label', 'Batal');
  head.append(x, el('b', '', 'Kirim ke ' + (names[to] || '')));
  const ket = Object.assign(el('input'), { placeholder: 'Tambah keterangan…', maxLength: 700 });
  let sekali = false;
  const satu = isiIkon(btn('', () => { sekali = !sekali; satu.classList.toggle('on', sekali); ket.hidden = sekali; toast(sekali ? 'Sekali lihat aktif.' : 'Sekali lihat mati.', false); }), 'once');
  satu.setAttribute('aria-label', 'Sekali lihat');
  satu.hidden = groups.has(to) || to === me;
  const go = isiIkon(btn('', async () => {
    const teks = ket.value.trim();
    d.close();
    if (sekali) return sendOnce(blob, to);
    toast('Mengirim…', false);
    const path = await put(to, blob);
    if (!path) return;
    await send(video ? 'video' : 'image', path, to);
    if (teks) await send('text', teks, to);
  }, 'go'), 'send');
  go.setAttribute('aria-label', 'Kirim');
  foot.append(satu, ket, go);
  d.append(head, media, foot);
  d.onclose = () => { URL.revokeObjectURL(url); d.remove(); };
  document.body.append(d);
  d.showModal();
};
// sebagian HP tidak memberi jenis file: tebak dari akhiran supaya tidak terkirim sebagai dokumen
{
  const lama = $('file').onchange;
  const jenis = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', '3gp': 'video/3gpp' };
  $('file').onchange = e => {
    const f = e.target.files[0], tipe = f && !f.type && jenis[f.name.split('.').pop().toLowerCase()];
    if (!tipe) return lama.call($('file'), e);
    e.target.value = '';
    chooseSend(new File([f], f.name, { type: tipe }), other);
  };
}

/* Penampil status */
let putar;
show = (list, i) => {
  const v = $('view'), s = list[i];
  clearInterval(putar);
  v.replaceChildren();
  if (!s || i < 0) { v.hidden = true; return void loadStories(); }
  v.hidden = false;
  seenStories.add(s.id);
  try { localStorage.setItem('seenStories', JSON.stringify([...seenStories].slice(-300))); } catch {}

  const garis = el('div', 'garis');
  list.forEach((_, n) => { const seg = el('i'), isi = el('b'); if (n < i) isi.style.width = '100%'; seg.append(isi); garis.append(seg); });
  const jalan = garis.children[i].firstChild;
  const head = el('header'), nama = el('span');
  const tutup = isiIkon(btn('', () => show([], 0)), 'back');
  tutup.setAttribute('aria-label', 'Kembali');
  nama.append(el('b', '', s.user_id === me ? 'Status saya' : names[s.user_id] || ''), el('small', '', when(s.created_at)));
  head.append(tutup, ava(s.user_id), nama);

  const isMedia_ = s.type === 'image' || s.type === 'video';
  const isi = el('div', 'isi' + (isMedia_ ? '' : ' teks'));
  let media, tahan = false, lewat = 0, siap = !isMedia_;
  if (isMedia_) {
    media = el(s.type === 'video' ? 'video' : 'img');
    if (s.type === 'video') { media.poster = POSTER; media.autoplay = media.playsInline = true; media.onplaying = () => siap = true; }
    else media.onload = () => siap = true;
    sign(s.path).then(u => { media.src = u; });
    isi.append(media);
  } else {
    isi.textContent = s.caption || '';
    linkify(isi);
  }
  v.append(garis, head, isi);
  if (isMedia_ && s.caption) v.append(el('p', 'ket', s.caption));

  const bawah = el('div', 'bawah');
  const komentar = btn('💬', () => bukaKomentar(s));
  komentar.setAttribute('aria-label', 'Komentar');
  if (s.user_id === me) {
    const hapus = isiIkon(btn('', async () => {
      const { error } = await db.from('stories').delete().eq('id', s.id);
      if (error) return toast('Gagal menghapus status.');
      if (s.path) await db.storage.from('media').remove([s.path]);
      show([], 0);
    }), 'trash');
    hapus.setAttribute('aria-label', 'Hapus status');
    head.append(hapus);
    const suka = btn('❤️ 0 suka', () => daftarSuka(s));
    db.from('story_likes').select('user_id').eq('story_id', s.id).then(({ data }) => suka.textContent = `❤️ ${data?.length || 0} suka`);
    komentar.textContent = '💬 Komentar';
    bawah.append(suka, komentar);
  } else {
    const form = el('form'), balas = Object.assign(el('input'), { placeholder: 'Balas pribadi…', maxLength: 500 });
    form.onsubmit = async e => {
      e.preventDefault();
      const teks = balas.value.trim();
      if (!teks) return;
      balas.value = '';
      balas.blur();
      await send('text', `↩️ Balasan status: ${teks}`, s.user_id);
      toast('Balasan terkirim.', false);
    };
    form.append(balas);
    let disukai = false;
    const suka = btn('', async () => {
      suka.disabled = true;
      const { error } = disukai
        ? await db.from('story_likes').delete().eq('story_id', s.id).eq('user_id', me)
        : await db.from('story_likes').insert({ story_id: s.id });
      suka.disabled = false;
      if (error) return toast('Gagal menyimpan suka.');
      disukai = !disukai;
      suka.classList.toggle('on', disukai);
    }, 'suka');
    suka.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 20S3 14.500 3 8.500A4.500 4.500 0 0 1 12 6a4.500 4.500 0 0 1 9 2.500C21 14.500 12 20 12 20z"/></svg>';
    suka.setAttribute('aria-label', 'Suka');
    db.from('story_likes').select('user_id').eq('story_id', s.id).eq('user_id', me).then(({ data }) => { disukai = !!data?.length; suka.classList.toggle('on', disukai); });
    bawah.append(form, suka, komentar);
  }
  v.append(bawah);

  // ketuk kiri = sebelumnya, ketuk kanan = berikutnya, tahan = jeda
  let mulai = 0;
  const jeda = on => { tahan = on; if (media?.play) on ? media.pause() : media.play().catch(() => {}); };
  isi.onpointerdown = () => { mulai = Date.now(); jeda(true); };
  isi.onpointercancel = () => jeda(false);
  isi.onpointerup = e => {
    jeda(false);
    if (Date.now() - mulai > 300 || e.target.closest('a')) return;
    const kiri = e.clientX - isi.getBoundingClientRect().left < isi.clientWidth / 3;
    show(list, kiri ? Math.max(0, i - 1) : i + 1);
  };
  putar = setInterval(() => {
    if (v.hidden) { clearInterval(putar); v.replaceChildren(); return; }
    if ($('mdlg').open) { media?.pause?.(); return; }
    if (media?.paused && !tahan && !media.ended) media.play().catch(() => {});
    if (!siap || tahan || document.activeElement?.closest('#view form')) return;
    lewat += 50;
    const bagian = s.type === 'video' ? media.currentTime / (media.duration || 30) : lewat / 6000;
    jalan.style.width = Math.min(100, bagian * 100) + '%';
    if (bagian >= 1 || media?.ended) show(list, i + 1);
  }, 50);
  paintRings();
};

/* Suka dan komentar status */
async function daftarSuka(s) {
  const { data } = await db.from('story_likes').select('user_id').eq('story_id', s.id);
  const ids = (data || []).map(x => x.user_id);
  await loadNames(ids);
  modal(el('b', '', 'Disukai oleh'), ...(ids.length ? ids.map(id => el('p', '', '❤️ ' + (names[id] || '?'))) : [el('p', '', 'Belum ada.')]));
}
async function bukaKomentar(s) {
  const { data, error } = await db.from('story_comments').select().eq('story_id', s.id).order('id');
  if (error) return toast('Komentar belum aktif. Jalankan sql/status-komentar.sql di Supabase.');
  await loadNames(data.map(k => k.user_id));
  const baris = data.map(k => {
    const d = el('div', 'komen'), teks = el('div');
    teks.append(el('b', '', names[k.user_id] || '?'), el('div', '', k.body));
    d.append(ava(k.user_id), teks);
    if (k.user_id === me || s.user_id === me) {
      const x = isiIkon(btn('', async () => { await db.from('story_comments').delete().eq('id', k.id); bukaKomentar(s); }), 'trash');
      x.setAttribute('aria-label', 'Hapus komentar');
      d.append(x);
    }
    return d;
  });
  const input = Object.assign(el('input'), { placeholder: 'Tulis komentar…', maxLength: 500 });
  const kirim_ = btn('Kirim komentar', async () => {
    const body = input.value.trim();
    if (!body) return;
    kirim_.disabled = true;
    const { error } = await db.from('story_comments').insert({ story_id: s.id, body });
    if (error) { kirim_.disabled = false; return toast('Gagal mengirim komentar.'); }
    bukaKomentar(s);
  }, 'go');
  modal(el('b', '', `Komentar (${data.length})`), ...(baris.length ? baris : [el('p', '', 'Belum ada komentar.')]), input, kirim_);
}
