// @username biru, label tanggal, ikon SVG, foto bawaan ObrolBot

/* ---------- Mention: ditekan membuka info ---------- */
{
  const pola = /(?<=^|[\s(,:])@[a-zA-Z0-9_]{3,32}(?![\w@]|\.\w)/g;
  const buka = async u => {
    const { data } = await db.from('profiles').select('id').eq('username', u.slice(1).toLowerCase()).maybeSingle();
    if (!data) return toast('Pengguna ' + u + ' tidak ditemukan.');
    openProfile(data.id);
  };
  const warnai = () => {
    const jalan = document.createTreeWalker($('log'), NodeFilter.SHOW_TEXT), daftar = [];
    for (let n; (n = jalan.nextNode());)
      if (n.parentElement.closest('[data-id]') && !n.parentElement.closest('.sebut,.cmd,.who,a,button,textarea') && n.data.match(pola)) daftar.push(n);
    daftar.forEach(n => {
      const isi = document.createDocumentFragment();
      let akhir = 0;
      for (const c of n.data.matchAll(pola)) {
        const s = el('span', 'sebut', c[0]);
        s.style.cssText = 'color:#3390ec;cursor:pointer';
        s.onclick = e => { e.preventDefault(); e.stopPropagation(); buka(c[0]); };
        isi.append(n.data.slice(akhir, c.index), s);
        akhir = c.index + c[0].length;
      }
      isi.append(n.data.slice(akhir));
      n.replaceWith(isi);
    });
  };

  /* ---------- Pemisah tanggal ---------- */
  const namaHari = at => {
    const d = new Date(at), hari = x => new Date(x.getFullYear(), x.getMonth(), x.getDate());
    const n = Math.round((hari(new Date()) - hari(d)) / 864e5);
    if (n <= 0) return 'Hari ini';
    if (n === 1) return 'Kemarin';
    return d.toLocaleDateString('id', n < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
  };
  const pisah = () => {
    let lalu = '';
    const pakai = new Set();
    $('log').querySelectorAll(':scope>[data-id]').forEach(d => {
      const m = msgs.find(x => String(x.id) === d.dataset.id);
      if (!m?.created_at) return;
      const teks = namaHari(m.created_at);
      if (teks === lalu) return;
      lalu = teks;
      let p = d.previousElementSibling;
      if (!p?.classList.contains('tgl')) d.before(p = el('div', 'tgl'));
      if (p.textContent !== teks) p.textContent = teks;
      pakai.add(p);
    });
    $('log').querySelectorAll(':scope>.tgl').forEach(p => pakai.has(p) || p.remove());
  };
  new MutationObserver(() => { warnai(); pisah(); }).observe($('log'), { childList: true, subtree: true });
  warnai(); pisah();
}
document.head.append(el('style', '', '.tgl{align-self:center;margin:8px auto;padding:4px 12px;width:fit-content;border-radius:8px;background:var(--card);color:var(--ink);font-size:12px;opacity:.85}.iv{display:inline-block;vertical-align:-4px;margin-right:6px}.iv:only-child{margin:0}'));

/* ---------- Ikon emoji di tombol diganti SVG ---------- */
{
  const bel = 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4';
  const P = {
    '🔔': bel, '🔕': bel + 'M3 3l18 18', '📤': 'M12 15V3M7 8l5-5 5 5M4 14v7h16v-7',
    '✏': 'M4 20h4L20 8l-4-4L4 16zM14 6l4 4', '🖼': 'M3 4h18v16H3zM3 17l5-5 4 4 3-3 6 6M15 9h1',
    '➕': 'M12 5v14M5 12h14', '🚪': 'M10 4H4v16h6M16 8l4 4-4 4M20 12H9', '✅': 'M4 12l5 5L20 6',
    '🚫': 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M6 6l12 12', '🎥': 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
    '📞': 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2',
    '📋': 'M8 4H5v17h14V4h-3M8 2h8v4H8z', '💬': 'M4 4h16v13H9l-5 4z',
    '🔗': 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
    '📷': 'M3 7h4l2-3h6l2 3h4v13H3zM8 13a4 4 0 1 0 8 0a4 4 0 1 0-8 0', '🎬': 'M3 9h18v11H3zM3 9l1-5 17 1-1 4M8 4l2 5M14 4l2 5',
    '🖥': 'M3 4h18v12H3zM8 21h8M12 16v5', '👁': 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
    '📝': 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3', '🗑': 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
    '❤': 'M12 20S3 14 3 8.5A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 9 2.500C21 14 12 20 12 20z', '🔒': 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
    '📢': 'M3 10v4h4l10 5V5L7 10zM20 9v6', '🧹': 'M14 3l-4 9M6 12h9l2 9H4z', '⚠': 'M12 3l10 18H2zM12 10v5M12 18v.01',
    '🎵': 'M9 18V5l11-2v13M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0M14 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0'
  };
  const awal = new RegExp(`^(${Object.keys(P).join('|')})\\uFE0F?(\\s*)`, 'u');
  const ganti = n => {
    const induk = n.parentElement, c = n.data.match(awal);
    if (!c || !induk || induk.closest('#log,textarea,.ava')) return;
    const teks = n.data.slice(c[0].length);
    // emoji sendirian hanya diganti di tombol ikon, agar pemilih emoji tetap utuh
    if (teks ? !induk.closest('button,label,#mdlg b,body>div b') : !induk.closest('.aksi>i,button[aria-label]')) return;
    const t = document.createElement('template');
    t.innerHTML = `<svg class="i iv" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[c[1]]}"/></svg>`;
    n.before(t.content);
    n.data = teks;
  };
  const sisir = akar => {
    if (akar.nodeType === 3) return ganti(akar);
    const jalan = document.createTreeWalker(akar, NodeFilter.SHOW_TEXT), daftar = [];
    for (let n; (n = jalan.nextNode());) daftar.push(n);
    daftar.forEach(ganti);
  };
  new MutationObserver(ubah => ubah.forEach(u => u.type === 'characterData' ? ganti(u.target) : u.addedNodes.forEach(sisir)))
    .observe(document.body, { childList: true, subtree: true, characterData: true });
  sisir(document.body);
}

/* ---------- Foto bawaan ObrolBot (tidak bisa diganti) ---------- */
{
  const foto = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#2481cc"/><path d="M32 12v9" stroke="#fff" stroke-width="3"/><circle cx="32" cy="12" r="4" fill="#fff"/><rect x="14" y="21" width="36" height="29" rx="10" fill="#fff"/><circle cx="24" cy="33" r="4" fill="#2481cc"/><circle cx="40" cy="33" r="4" fill="#2481cc"/><path d="M24 42q8 5 16 0" fill="none" stroke="#2481cc" stroke-width="3" stroke-linecap="round"/></svg>');
  const avaLama = ava;
  ava = id => {
    if (names[id] !== 'obrolbot') return avaLama(id);
    const a = el('span', 'ava');
    a.style.cssText = `background-image:url("${foto}");background-size:cover`;
    return a;
  };
  if (me) renderList();
}

/* ---------- Ketuk kutipan balasan: lompat ke pesan asal ---------- */
document.head.append(el('style', '', '.msg .quote{cursor:pointer}'));
$('log').addEventListener('click', e => {
  const kutip = e.target.closest('.quote');
  if (!kutip || $('log').querySelector('.dipilih')) return; // mode pilih pesan tetap seperti biasa
  e.preventDefault(); e.stopPropagation();
  const id = kutip.closest('[data-id]')?.dataset.id, m = msgs.find(x => String(x.id) === id);
  if (m) muatSampai(m.reply_to);
  const tujuan = m && $('log').querySelector(`[data-id="${m.reply_to}"]`);
  if (!tujuan) return toast('Pesan asli tidak ditemukan.');
  tujuan.scrollIntoView({ behavior: 'smooth', block: 'center' });
  tujuan.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.6)', offset: .3 }, { filter: 'brightness(1)' }], { duration: 1400, delay: 250 });
}, true);
