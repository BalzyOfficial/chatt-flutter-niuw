// Playlist YouTube Music di ruang musik: sambung akun atau tempel tautan. Disimpan di HP ini.
{
  const bagian = el('details');
  bagian.id = 'nb-pl';
  $('nb-khusus-musik').prepend(bagian);
  const kunci = () => 'ytpl:' + me;
  const muat = () => {
    try { const d = JSON.parse(localStorage.getItem(kunci())); if (Array.isArray(d?.daftar)) return d; } catch {}
    return { refresh: null, daftar: [] };
  };
  const simpan = d => { try { localStorage.setItem(kunci(), JSON.stringify(d)); } catch { toast('Penyimpanan HP penuh, playlist tidak tersimpan.'); } };
  async function panggil(body) {
    const { data, error } = await db.functions.invoke('yt-playlist', { body });
    if (error || !data) throw new Error('Layanan playlist belum bisa dihubungi.');
    if (data.error) throw Object.assign(new Error(data.error), { putus: data.putus });
    return data;
  }
  let status = '', kode = null, sibuk = false, buka = null, percobaan = 0;

  function gambar() {
    const d = muat();
    const form = el('form'), input = el('input');
    input.type = 'search';
    input.placeholder = 'Tempel tautan playlist';
    input.autocomplete = 'off';
    form.append(input, el('button', 'go', 'Tambah'));
    form.onsubmit = e => { e.preventDefault(); tambahTautan(input.value.trim()); };
    const isi = [el('summary', '', `Playlist (${d.daftar.length})`)];
    if (d.refresh) {
      const dua = el('div', 'nb-dua');
      dua.append(btn('🔄 Sinkronkan', sinkron, 'go'), btn('Putuskan akun', putus));
      isi.push(dua);
    }
    else if (!kode) isi.push(btn('Sambungkan akun YouTube Music', sambung, 'go'));
    if (kode) {
      const a = el('a', '', 'Buka ' + kode.alamat);
      Object.assign(a, { href: kode.alamat, target: '_blank', rel: 'noopener' });
      isi.push(el('small', '', 'Buka halaman Google ini, masukkan kode, lalu pilih akunmu:'), el('b', '', kode.kode), a,
        btn('Salin kode', () => navigator.clipboard.writeText(kode.kode).then(() => toast('Kode disalin', false), () => toast('Salin kodenya manual.'))));
    }
    isi.push(form);
    const dua = el('div', 'nb-dua');
    dua.append(pilihFile('Impor Auvalys', impor), pilihFile('Ekspor Auvalys', ekspor));
    isi.push(dua, el('small', '', 'Ekspor: pilih cadangan Auvalys terbaru. Playlist dari sini digabungkan ke salinannya.'));
    if (status) isi.push(el('small', '', status));
    for (const p of d.daftar) {
      const kotak = el('details');
      kotak.open = buka === p.id;
      kotak.append(el('summary', '', `${p.nama} (${p.lagu.length})`));
      const baris = () => {
        if (kotak.dataset.isi) return;
        kotak.dataset.isi = 1;
        const list = p.lagu.map(x => ({ jenis: 'yt', id: x.id, judul: x.judul.slice(0, 200) }));
        kotak.append(...list.map((x, i) => $('nobar').baris(list, i, `https://i.ytimg.com/vi/${x.id}/mqdefault.jpg`, true)));
        if (p.dari !== 'akun') kotak.append(btn('Hapus playlist ini', () => { const n = muat(); n.daftar = n.daftar.filter(x => x.id !== p.id); simpan(n); gambar(); }));
      };
      kotak.ontoggle = () => { if (kotak.open) { buka = p.id; baris(); } };
      if (kotak.open) baris();
      isi.push(kotak);
    }
    const wadah = el('div');
    wadah.style.cssText = 'display:flex;flex-direction:column';
    wadah.append(...isi.slice(1));
    bagian.replaceChildren(isi[0], wadah);
  }
  const kabari = teks => { status = teks; gambar(); };

  async function kerjakan(fn) {
    if (sibuk) return toast('Tunggu sebentar, masih diproses.', false);
    sibuk = true;
    try { await fn(); }
    catch (e) {
      if (e.putus) { const d = muat(); d.refresh = null; simpan(d); }
      status = e.message;
    }
    sibuk = false;
    gambar();
  }

  function pilihFile(teks, fn) {
    const label = el('label', 'file', teks), f = el('input');
    Object.assign(f, { type: 'file', accept: '.zip,application/zip', hidden: true });
    f.onchange = () => { const file = f.files[0]; f.value = ''; if (file) fn(file); };
    label.append(f);
    return label;
  }
  function impor(file) {
    kerjakan(async () => {
      const akun = me;
      kabari('Membaca cadangan Auvalys…');
      const baru = await auvalys.baca(file);
      if (me !== akun) return;
      if (!baru.length) throw new Error('Tidak ada playlist di cadangan ini.');
      const d = muat();
      // buang juga salinan lama bernama sama yang seluruh lagunya sudah ada di cadangan
      const tercakup = (p, x) => x.nama === p.nama && p.lagu.every(l => x.lagu.some(y => y.id === l.id));
      d.daftar = [...baru, ...d.daftar.filter(p => !baru.some(x => x.id === p.id || (p.dari !== 'akun' && tercakup(p, x))))];
      simpan(d);
      status = `${baru.length} playlist diimpor dari Auvalys.`;
    });
  }
  function ekspor(file) {
    kerjakan(async () => {
      const { daftar } = muat();
      if (!daftar.length) throw new Error('Belum ada playlist untuk diekspor.');
      kabari('Menyiapkan cadangan…');
      const h = await auvalys.gabung(file, daftar);
      const w = new Date(), dua = n => String(n).padStart(2, '0');
      const a = el('a');
      a.href = URL.createObjectURL(h.blob);
      a.download = `Auvalys_cadangan_${w.getFullYear()}-${dua(w.getMonth() + 1)}-${dua(w.getDate())}_${dua(w.getHours())}.${dua(w.getMinutes())}.zip`;
      a.click();
      status = `Cadangan baru dibuat: ${h.baru} playlist baru, ${h.tambah} lagu ditambahkan. Pulihkan file itu di Auvalys, simpan juga file aslinya.`;
    });
  }

  function tambahTautan(teks) {
    let id = null;
    try {
      const u = new URL(teks);
      if (/(^|\.)youtube\.com$/.test(u.hostname)) id = u.searchParams.get('list');
    } catch {}
    if (!id || !/^[\w-]{2,64}$/.test(id)) return toast('Tempel tautan playlist dari YouTube Music (ada "list=").');
    kerjakan(async () => {
      kabari('Mengambil playlist…');
      const x = await panggil({ aksi: 'tautan', id });
      if (!x.lagu.length) throw new Error('Playlist kosong atau privat. Ubah jadi "Tidak publik" dulu.');
      const d = muat();
      d.daftar = [{ id, nama: x.nama, lagu: x.lagu, dari: 'tautan' }, ...d.daftar.filter(p => p.id !== id)];
      simpan(d);
      status = `${x.lagu.length} lagu ditambahkan.`;
      buka = id;
    });
  }

  function sinkron() {
    kerjakan(async () => {
      const d = muat(), akun = me;
      kabari('Mengambil daftar playlist…');
      const { playlist } = await panggil({ aksi: 'daftar', refresh: d.refresh });
      const baru = [];
      for (const [i, p] of playlist.entries()) {
        kabari(`Menyinkronkan ${i + 1}/${playlist.length}: ${p.nama}`);
        const { lagu } = await panggil({ aksi: 'lagu', refresh: d.refresh, id: p.id });
        baru.push({ ...p, lagu, dari: 'akun' });
      }
      if (me !== akun) return;
      const n = muat();
      n.daftar = [...baru, ...n.daftar.filter(p => p.dari !== 'akun' && !baru.some(x => x.id === p.id))];
      simpan(n);
      status = `${baru.length} playlist tersinkron.`;
    });
  }

  function sambung() {
    kerjakan(async () => {
      const ke = ++percobaan, akun = me;
      kabari('Meminta kode…');
      const k = await panggil({ aksi: 'mulai' });
      kode = k;
      kabari('Menunggu kamu memberi izin…');
      let jeda = k.jeda || 5;
      const batas = Date.now() + (k.habis || 600) * 1000;
      try {
        while (Date.now() < batas) {
          await new Promise(r => setTimeout(r, jeda * 1000));
          if (ke !== percobaan || me !== akun) return;
          const x = await panggil({ aksi: 'cek', perangkat: k.perangkat });
          if (x.refresh) {
            const d = muat();
            d.refresh = x.refresh;
            simpan(d);
            status = 'Akun tersambung. Tekan Sinkronkan.';
            return;
          }
          if (x.pelan) jeda += 5;
        }
        status = 'Kode kedaluwarsa. Coba sambungkan lagi.';
      } finally { kode = null; }
    });
  }

  function putus() {
    kerjakan(async () => {
      const d = muat();
      await panggil({ aksi: 'putus', refresh: d.refresh }).catch(() => {});
      simpan({ refresh: null, daftar: d.daftar.filter(p => p.dari !== 'akun') });
      status = 'Akun diputuskan.';
    });
  }

  // digambar saat dibuka, supaya memakai data akun yang sedang masuk
  const tombol = $('nb-tlagu'), lama = tombol.onclick;
  tombol.onclick = e => { lama?.(e); gambar(); };
  $('logout').addEventListener('click', () => { percobaan++; kode = null; status = ''; buka = null; bagian.replaceChildren(); });
  gambar();
  $('nobar').gambarPlaylist = gambar;
}
