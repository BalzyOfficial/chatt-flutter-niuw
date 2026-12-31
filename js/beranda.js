// Beranda rapi: kolom cari, filter Semua/Pribadi/Grup/Belum dibaca, jam, dan tanda di sisi kanan.
document.head.insertAdjacentHTML('beforeend', `<style>
#saring{flex:none;padding:8px 12px 4px;display:flex;flex-direction:column;gap:8px}
#home:has(>#list[hidden]) #saring{display:none}
#saring .cari{display:flex;gap:6px}
#saring input{flex:1;min-width:0;border-radius:14px;min-height:42px}
#saring .cari button{width:42px;height:42px;flex:none;padding:0;border-radius:14px}
#saring .chip{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
#saring .chip button{flex:none;padding:6px 13px;font-size:13px;min-height:34px;white-space:nowrap}
#saring .chip button.on{background:#00a884;color:#fff;font-weight:600}
#list .row .ujung{flex:none;display:flex;flex-direction:column;align-items:flex-end;justify-content:center;gap:6px;min-height:42px}
#list .row time{font-size:11px;opacity:.6;white-space:nowrap}
#list .row .tanda{display:flex;align-items:center;gap:5px;min-height:22px}
#list .row .tanda svg{width:15px;height:15px;opacity:.55}
#list .row.belum time{color:#00a884;opacity:1;font-weight:600}
#list .row.belum small{opacity:.95;font-weight:600}
#list .row .badge.quiet{background:#8696a0}
#list>.kosong{padding:28px 16px;text-align:center;opacity:.65}
</style>`);

{
  const PILIHAN = [['semua', 'Semua'], ['pribadi', 'Pribadi'], ['grup', 'Grup'], ['belum', 'Belum dibaca']];
  const IKON = {
    Disematkan: 'M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v6',
    Senyap: 'M6 16v-5a6 6 0 0 1 9-5M18 10v6l2 2H8M4 4l16 16'
  };
  let pilih = 'semua';

  const bar = el('div'), baris = el('div', 'cari'), chip = el('div', 'chip');
  bar.id = 'saring';
  const cari = Object.assign(el('input'), { id: 'carichat', type: 'search', placeholder: 'Cari nama chat', autocomplete: 'off' });
  cari.setAttribute('aria-label', 'Cari nama chat');
  const isi = isiIkon(btn('', () => search(null)), 'search');
  isi.setAttribute('aria-label', 'Cari di isi pesan');
  isi.title = 'Cari di isi pesan';
  baris.append(cari, isi);
  const tombol = PILIHAN.map(([kunci, teks]) => {
    const b = btn(teks, () => { pilih = kunci; saring(); });
    b.type = 'button';
    b.dataset.saring = kunci;
    return b;
  });
  chip.append(...tombol);
  bar.append(baris, chip);
  $('list').before(bar);

  function jam(waktu) {
    const d = new Date(waktu), hari = x => new Date(x.getFullYear(), x.getMonth(), x.getDate());
    const selisih = Math.round((hari(new Date()) - hari(d)) / 864e5);
    if (selisih === 0) return d.toLocaleTimeString('id', { hour: '2-digit', minute: '2-digit' });
    if (selisih === 1) return 'Kemarin';
    return d.toLocaleDateString('id', { day: '2-digit', month: '2-digit', year: '2-digit' });
  }

  function saring() {
    const q = cari.value.trim().toLowerCase();
    let tampil = 0;
    const chats = $('list').querySelectorAll('.row[data-chat]');
    chats.forEach(r => {
      const id = r.dataset.chat;
      const cocok = (pilih === 'semua' || (pilih === 'grup' && groups.has(id)) || (pilih === 'pribadi' && !groups.has(id)) || (pilih === 'belum' && r.classList.contains('belum')))
        && (!q || (names[id] || '').toLowerCase().includes(q));
      r.hidden = !cocok;
      if (cocok) tampil++;
    });
    tombol.forEach(b => {
      b.classList.toggle('on', b.dataset.saring === pilih);
      b.setAttribute('aria-pressed', b.dataset.saring === pilih);
    });
    $('list').querySelector('.kosong')?.remove();
    if (chats.length && !tampil) $('list').prepend(el('p', 'kosong', q ? 'Tidak ada chat dengan nama itu.' : pilih === 'belum' ? 'Semua pesan sudah dibaca.' : pilih === 'grup' ? 'Belum ada grup.' : 'Belum ada chat pribadi.'));
  }
  cari.addEventListener('input', saring);

  const daftarSebelum = renderList;
  renderList = () => {
    daftarSebelum();
    const akhir = new Map();
    msgs.forEach(m => { if (!(akhir.get(partner(m))?.id > m.id)) akhir.set(partner(m), m); });
    $('list').querySelectorAll('.row[data-chat]').forEach(r => {
      r.querySelector('.ujung')?.remove();
      const m = akhir.get(r.dataset.chat), ujung = el('span', 'ujung'), tanda = el('span', 'tanda');
      r.querySelectorAll(':scope>.pin').forEach(p => {
        const d = IKON[p.textContent];
        if (!d) return tanda.append(p);
        tanda.insertAdjacentHTML('beforeend', `<svg class="i" viewBox="0 0 24 24" role="img" aria-label="${p.textContent}"><path d="${d}"/></svg>`);
        p.remove();
      });
      const badge = r.querySelector(':scope>.badge');
      r.classList.toggle('belum', !!badge);
      if (badge) tanda.append(badge);
      ujung.append(el('time', '', m ? jam(m.created_at) : ''), tanda);
      r.append(ujung);
    });
    saring();
  };
  if (me) renderList(); // daftar bisa sudah tergambar sebelum file ini dimuat
  else saring();
}
