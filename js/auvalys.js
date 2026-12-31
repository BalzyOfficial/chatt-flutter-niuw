// Cadangan Auvalys (.zip berisi database/auvalys.db): impor playlist ke Obrol, dan
// ekspor dengan MENGGABUNGKAN playlist Obrol ke cadangan yang ada, supaya isi lain tidak hilang.
{
  const SQL_JS = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/';
  const DB = 'database/auvalys.db';
  let mesin;
  const muatSQL = () => mesin ||= new Promise((ok, no) => {
    const s = Object.assign(el('script'), { src: SQL_JS + 'sql-wasm.js' });
    s.onload = () => initSqlJs({ locateFile: f => SQL_JS + f }).then(ok, no);
    s.onerror = no;
    document.head.append(s);
  }).catch(() => { mesin = null; throw new Error('Pembaca database gagal dimuat. Cek internet.'); });

  /* ---------- zip ---------- */
  const alirkan = async (data, Aliran) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new Aliran('deflate-raw'))).arrayBuffer());
  function bacaZip(buf) {
    const v = new DataView(buf), teks = new TextDecoder();
    let akhir = buf.byteLength - 22;
    while (akhir >= 0 && v.getUint32(akhir, true) !== 0x06054b50) akhir--;
    if (akhir < 0) throw new Error('Ini bukan file zip.');
    const isi = [];
    for (let i = 0, p = v.getUint32(akhir + 16, true); i < v.getUint16(akhir + 10, true); i++) {
      const n = v.getUint16(p + 28, true), lokal = v.getUint32(p + 42, true), ukuran = v.getUint32(p + 20, true);
      const mulai = lokal + 30 + v.getUint16(lokal + 26, true) + v.getUint16(lokal + 28, true);
      isi.push({ nama: teks.decode(new Uint8Array(buf, p + 46, n)), cara: v.getUint16(p + 10, true), crc: v.getUint32(p + 16, true),
        asli: v.getUint32(p + 24, true), data: new Uint8Array(buf, mulai, ukuran) });
      p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return isi;
  }
  const buka = x => x.cara === 8 ? alirkan(x.data, DecompressionStream) : x.data;
  const TABEL = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = d => { let c = ~0; for (const b of d) c = TABEL[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function tulisZip(isi) {
    const sandi = new TextEncoder(), badan = [], daftar = [];
    let letak = 0, panjang = 0;
    const kepala = (ukuran, tulis) => { const a = new Uint8Array(ukuran), v = new DataView(a.buffer); tulis((p, x) => v.setUint16(p, x, true), (p, x) => v.setUint32(p, x, true)); return a; };
    for (const x of isi) {
      const nama = sandi.encode(x.nama);
      // bit 11: nama file UTF-8
      const sama = (d, u32, p) => { d(p, 20); d(p + 2, 0x800); d(p + 4, x.cara); d(p + 8, 0x21); u32(p + 10, x.crc); u32(p + 14, x.data.length); u32(p + 18, x.asli); d(p + 22, nama.length); };
      const lokal = kepala(30, (d, u) => { u(0, 0x04034b50); sama(d, u, 4); });
      const pusat = kepala(46, (d, u) => { u(0, 0x02014b50); d(4, 20); sama(d, u, 6); u(42, letak); });
      badan.push(lokal, nama, x.data);
      daftar.push(pusat, nama);
      letak += 30 + nama.length + x.data.length;
      panjang += 46 + nama.length;
    }
    const tutup = kepala(22, (d, u) => { u(0, 0x06054b50); d(8, isi.length); d(10, isi.length); u(12, panjang); u(16, letak); });
    return new Blob([...badan, ...daftar, tutup], { type: 'application/zip' });
  }

  async function bukaCadangan(file) {
    if (file.size > 100e6) throw new Error('File terlalu besar.');
    const isi = bacaZip(await file.arrayBuffer());
    const manifest = isi.find(x => x.nama === 'manifest.json'), data = isi.find(x => x.nama === DB);
    const info = manifest && JSON.parse(new TextDecoder().decode(await buka(manifest)));
    if (info?.format !== 'auvalys-backup' || !data) throw new Error('Ini bukan cadangan Auvalys.');
    if (info.formatVersion !== 1) throw new Error('Versi cadangan Auvalys ini belum didukung.');
    const SQL = await muatSQL();
    return { isi, data, db: new SQL.Database(await buka(data)) };
  }
  const tanya = (db, sql, isian) => db.exec(sql, isian)[0]?.values || [];

  async function baca(file) {
    const { db } = await bukaCadangan(file);
    try {
      const lagu = (sql, isian) => tanya(db, sql, isian).filter(([id]) => /^[\w-]{11}$/.test(id))
        .map(([id, judul, artis]) => ({ id, judul: artis ? `${judul} - ${artis}` : judul }));
      const daftar = tanya(db, 'SELECT id, title FROM playlist ORDER BY pinned DESC, createdAt').map(([id, nama]) => ({
        id, nama: String(nama), dari: 'auvalys',
        lagu: lagu('SELECT s.id, s.title, s.artistNames FROM playlist_entry e JOIN song s ON s.id = e.songId WHERE e.playlistId = ? ORDER BY e.position', [id])
      }));
      const suka = lagu('SELECT id, title, artistNames FROM song WHERE likedAt IS NOT NULL ORDER BY likedAt DESC');
      if (suka.length) daftar.unshift({ id: 'auvalys:suka', nama: 'Disukai (Auvalys)', dari: 'auvalys', lagu: suka });
      return daftar;
    } finally { db.close(); }
  }

  // "Judul - Artis • Album • 3:45" -> [judul, artis]
  const pisah = teks => {
    const i = teks.lastIndexOf(' - ');
    return i < 0 ? [teks, ''] : [teks.slice(0, i), teks.slice(i + 3).split(' • ')[0]];
  };
  async function gabung(file, daftar) {
    const { isi, data, db } = await bukaCadangan(file);
    let tambah = 0, baru = 0;
    try {
      const kini = Date.now();
      db.run('BEGIN');
      for (const p of daftar) {
        if (p.id === 'auvalys:suka') continue;
        // playlist yang sama (ID, atau judul) ditambahi, tidak pernah dikurangi
        let id = tanya(db, 'SELECT id FROM playlist WHERE id = ? OR title = ? ORDER BY id = ? DESC LIMIT 1', [p.id, p.nama, p.id])[0]?.[0];
        if (!id) {
          id = 'local:' + crypto.randomUUID();
          db.run('INSERT INTO playlist (id, title, editable, pinned, createdAt, updatedAt) VALUES (?, ?, 1, 0, ?, ?)', [id, p.nama, kini, kini]);
          baru++;
        }
        const ada = new Set(tanya(db, 'SELECT songId FROM playlist_entry WHERE playlistId = ?', [id]).map(x => x[0]));
        let posisi = tanya(db, 'SELECT COALESCE(MAX(position) + 1, 0) FROM playlist_entry WHERE playlistId = ?', [id])[0][0];
        const awal = posisi;
        for (const x of p.lagu) {
          if (ada.has(x.id)) continue;
          ada.add(x.id);
          const [judul, artis] = pisah(x.judul);
          db.run(`INSERT OR IGNORE INTO song (id, title, artistNames, artistIds, thumbnailUrl, explicit, isVideo, addedAt, playCount, totalPlayMs, blocked, uploaded, episode)
            VALUES (?, ?, ?, '', ?, 0, 0, ?, 0, 0, 0, 0, 0)`, [x.id, judul, artis, `https://i.ytimg.com/vi/${x.id}/hqdefault.jpg`, kini]);
          db.run('INSERT INTO playlist_entry (playlistId, position, songId, addedAt) VALUES (?, ?, ?, ?)', [id, posisi++, x.id, kini]);
          tambah++;
        }
        if (posisi > awal) db.run('UPDATE playlist SET updatedAt = ? WHERE id = ?', [kini, id]);
      }
      db.run('COMMIT');
      const hasil = db.export();
      Object.assign(data, { cara: 8, crc: crc32(hasil), asli: hasil.length, data: await alirkan(hasil, CompressionStream) });
    } finally { db.close(); }
    return { blob: tulisZip(isi), tambah, baru };
  }

  window.auvalys = { baca, gabung };
}
