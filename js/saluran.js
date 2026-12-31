// Saluran: tampil di tab Pembaruan, di bawah status.
gaya(`
#saluran{border-top:8px solid var(--soft);margin-top:8px}
#saluran .kepala{display:flex;align-items:center;gap:8px;padding:10px 14px}#saluran .kepala b{flex:1;font-size:17px}
#saluran .kepala button{font-size:13px;border-radius:14px}
#saluran>p{padding:4px 14px;opacity:.65}
.srow{display:flex;align-items:center;gap:12px;padding:9px 14px;cursor:pointer}
.srow>.ava{font-size:19px}.srow>div{flex:1;min-width:0}
.srow b,.srow small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.srow small{opacity:.65}
.srow>button{flex:none;font-size:13px;border-radius:14px;padding:7px 12px}
#saluranpage{position:fixed;inset:0;z-index:4;background:var(--chat);color:var(--ink);display:flex;flex-direction:column;max-width:640px;margin:auto;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}
#saluranpage header button{background:none;flex:none}
#saluranpage .kiriman{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
#saluranpage .kiriman .msg{max-width:92%}
#saluranpage .kiriman>p{text-align:center;opacity:.7}
#saluranpage form{background:var(--bg);align-items:center}
#saluranpage textarea{flex:1;min-width:0;resize:none;font:inherit;padding:10px 13px;border-radius:18px;border:1px solid var(--line);background:var(--soft);color:var(--ink)}
`);
const saluranPage = Object.assign(el('section'), { id: 'saluranpage', hidden: true });
document.body.append(saluranPage);

const warna = id => `hsl(${[...id].reduce((n, c) => n + c.charCodeAt(0), 0) * 47 % 360} 55% 42%)`;
const ikonSaluran = c => {
  const a = Object.assign(el('span', 'ava', c.name[0].toUpperCase()), { style: `background:${warna(c.id)}` });
  if (c.avatar) sign(c.avatar).then(u => { if (u) { a.textContent = ''; a.style.backgroundImage = `url("${u}")`; } });
  return a;
};
// foto dan tanggal dibuat tidak ikut di list_channels
async function lengkapi(list) {
  if (!list?.length) return;
  const { data } = await db.from('channels').select().in('id', list.map(c => c.id));
  list.forEach(c => Object.assign(c, data?.find(x => x.id === c.id)));
}

async function ikuti(c) {
  const r = c.followed
    ? await db.from('channel_followers').delete().eq('channel_id', c.id).eq('user_id', me)
    : await db.from('channel_followers').insert({ channel_id: c.id });
  if (r.error) return toast(r.error.message);
  c.followed = !c.followed;
  c.followers = Number(c.followers) + (c.followed ? 1 : -1);
  return true;
}

function barisSaluran(c) {
  const baris = el('div', 'srow'), info = el('div');
  info.append(el('b', '', c.name), el('small', '', `${c.followers} pengikut${c.description ? ' · ' + c.description : ''}`));
  baris.append(ikonSaluran(c), info);
  if (c.owner !== me && !c.followed) baris.append(btn('Ikuti', async e => { e.stopPropagation(); if (await ikuti(c)) loadSaluran(); }, 'go'));
  baris.onclick = () => bukaSaluran(c);
  return baris;
}

async function loadSaluran() {
  let kotak = $('saluran');
  if (!kotak) $('stories').append(kotak = Object.assign(el('div'), { id: 'saluran' }));
  const { data, error } = await db.rpc('list_channels', { q: '' });
  const kepala = el('div', 'kepala');
  kepala.append(el('b', '', 'Saluran'));
  if (error) return kotak.replaceChildren(kepala, el('p', '', 'Saluran belum diaktifkan di server.'));
  await lengkapi(data);
  kepala.append(btn('Cari', cariSaluran), btn('Buat', buatSaluran, 'go'));
  const milik = data.filter(c => c.owner === me || c.followed), lain = data.filter(c => c.owner !== me && !c.followed).slice(0, 5);
  kotak.replaceChildren(kepala,
    ...(milik.length ? milik.map(barisSaluran) : [el('p', '', 'Kamu belum mengikuti saluran.')]),
    ...(lain.length ? [el('p', '', 'Bisa kamu ikuti'), ...lain.map(barisSaluran)] : []));
}

function buatSaluran() {
  const nama = Object.assign(el('input'), { placeholder: 'Nama saluran', maxLength: 50 });
  const ket = Object.assign(el('input'), { placeholder: 'Keterangan (opsional)', maxLength: 300 });
  modal(el('b', '', 'Saluran baru'), nama, ket, btn('Buat saluran', async () => {
    if (!nama.value.trim()) return toast('Isi nama saluran.');
    const { error } = await db.from('channels').insert({ name: nama.value.trim(), description: ket.value.trim() });
    if (error) return toast(error.message);
    $('mdlg').close();
    toast('Saluran dibuat.', false);
    loadSaluran();
  }, 'go'));
}

function cariSaluran() {
  const input = Object.assign(el('input'), { placeholder: 'Nama saluran', maxLength: 50 });
  const hasil = el('div');
  let timer;
  input.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim();
      const { data } = await db.rpc('list_channels', { q });
      await lengkapi(data);
      if (q !== input.value.trim()) return;
      hasil.replaceChildren(...(data?.length ? data.map(c => { const b = barisSaluran(c); b.addEventListener('click', () => $('mdlg').close()); return b; }) : [el('p', '', 'Tidak ditemukan.')]));
    }, 300);
  };
  modal(el('b', '', 'Cari saluran'), input, hasil);
  input.oninput();
}

async function bukaSaluran(c) {
  const punyaSaya = c.owner === me;
  const kepala = el('header'), kembali = isiIkon(btn('', () => { saluranPage.hidden = true; loadSaluran(); }), 'back');
  kembali.setAttribute('aria-label', 'Kembali');
  const judul = el('b', '', c.name);
  judul.style.cssText = 'flex:1;min-width:0;cursor:pointer';
  judul.onclick = () => infoSaluran(c);
  kepala.append(kembali, ikonSaluran(c), judul, btn('Info', () => infoSaluran(c)));
  const isi = el('div', 'kiriman');
  saluranPage.replaceChildren(kepala, isi);
  if (punyaSaya) saluranPage.append(penulis(c, () => muat()));
  saluranPage.hidden = false;

  async function muat() {
    const { data, error } = await db.from('channel_posts').select().eq('channel_id', c.id).order('id', { ascending: false }).limit(100);
    if (error) return toast('Gagal memuat saluran.');
    isi.replaceChildren(...(data.length ? data.reverse().map(p => {
      const d = el('div', 'msg');
      if (p.path) { const img = el('img'); sign(p.path).then(u => img.src = u); d.append(img); }
      if (p.body) d.append(el('span', '', p.body));
      d.append(el('small', '', new Date(p.created_at).toLocaleString('id', { dateStyle: 'short', timeStyle: 'short' })));
      if (punyaSaya) hold(d, () => menu([['Hapus kiriman', async () => {
        const r = await db.from('channel_posts').delete().eq('id', p.id);
        if (r.error) return toast(r.error.message);
        if (p.path) await db.storage.from('media').remove([p.path]);
        muat();
      }]]));
      return d;
    }) : [el('p', '', punyaSaya ? 'Tulis kiriman pertamamu.' : 'Belum ada kiriman.')]));
    isi.scrollTop = isi.scrollHeight;
  }
  muat();
}

async function infoSaluran(c) {
  await loadNames([c.owner]);
  const punyaSaya = c.owner === me;
  const top = el('header'), back = isiIkon(btn('', closeProfile), 'back');
  back.setAttribute('aria-label', 'Kembali');
  back.style.cssText = 'background:none;color:white;padding:0 10px';
  top.append(back, el('b', '', 'Info saluran'));
  const hero = el('div', 'profilehero');
  hero.append(ikonSaluran(c), el('b', '', c.name), el('span', '', `Saluran, ${c.followers} pengikut`));
  const bagian = judul => { const d = el('div', 'daftar'); if (judul) d.append(el('small', '', judul)); return d; };
  const tentang = bagian('Keterangan');
  tentang.append(el('span', '', c.description || 'Belum ada keterangan'),
    el('small', '', `Dibuat oleh ${punyaSaya ? 'kamu' : '@' + (names[c.owner] || '?')}${c.created_at ? ' · ' + new Date(c.created_at).toLocaleDateString('id', { dateStyle: 'long' }) : ''}`));
  const aksiInfo = bagian(punyaSaya ? 'Pengaturan saluran' : '');

  const segarkan = () => { closeProfile(); bukaSaluran(c); infoSaluran(c); };
  const simpan = async ubah => {
    const { data, error } = await db.from('channels').update(ubah).eq('id', c.id).select();
    if (error || !data?.length) return toast('Gagal menyimpan. Pastikan sql/penonton-saluran-bot.sql sudah dijalankan.');
    Object.assign(c, ubah);
    $('mdlg').close();
    toast('Tersimpan.', false);
    segarkan();
  };
  const isian = (judul, kolom, maks, wajib) => () => {
    const i = Object.assign(el('input'), { value: c[kolom] || '', maxLength: maks });
    modal(el('b', '', judul), i, btn('Simpan', () => wajib && !i.value.trim() ? toast('Masih kosong.') : simpan({ [kolom]: i.value.trim() }), 'go'));
  };

  if (punyaSaya) {
    const foto = el('label', 'file', '🖼️ Ganti foto saluran');
    const input = Object.assign(el('input'), { type: 'file', accept: 'image/*', hidden: true });
    input.onchange = async () => {
      const path = input.files[0] && await put('avatar', await shrink(input.files[0], 320));
      if (path) simpan({ avatar: path });
    };
    foto.append(input);
    aksiInfo.append(foto, btn('✏️ Ganti nama', isian('Nama saluran', 'name', 50, true)),
      btn('📝 Ubah keterangan', isian('Keterangan saluran', 'description', 300)),
      btn('🗑️ Hapus saluran', () => modal(el('b', '', `Hapus saluran ${c.name} beserta isinya?`), btn('Ya', async () => {
        const { error } = await db.from('channels').delete().eq('id', c.id);
        if (error) return toast(error.message);
        $('mdlg').close();
        closeProfile();
        saluranPage.hidden = true;
        loadSaluran();
      }, 'go')), 'bahaya'));
  } else {
    aksiInfo.append(btn(c.followed ? '🚫 Berhenti ikuti' : '➕ Ikuti saluran', async () => { if (await ikuti(c)) segarkan(); }));
  }
  profilePage.replaceChildren(top, hero, tentang, aksiInfo);
  profilePage.hidden = false;
}

function penulis(c, sesudah) {
  const form = el('form'), teks = Object.assign(el('textarea'), { rows: 1, placeholder: 'Tulis kiriman', maxLength: 4000 });
  const foto = Object.assign(el('input'), { type: 'file', accept: 'image/*', hidden: true });
  const lampir = isiIkon(el('label', 'file'), 'camera');
  lampir.setAttribute('aria-label', 'Pilih foto');
  lampir.append(foto);
  foto.onchange = () => lampir.classList.toggle('go', !!foto.files[0]);
  const kirimKiriman = isiIkon(el('button', 'go'), 'send');
  kirimKiriman.setAttribute('aria-label', 'Kirim');
  form.append(lampir, teks, kirimKiriman);
  form.onsubmit = async e => {
    e.preventDefault();
    const body = teks.value.trim(), f = foto.files[0];
    if (!body && !f) return;
    kirimKiriman.disabled = true;
    const path = f ? await put('channel', await shrink(f, 1280)) : null;
    if (!f || path) {
      const { error } = await db.from('channel_posts').insert({ channel_id: c.id, body, path });
      if (error) toast(error.message);
      else { teks.value = ''; foto.value = ''; lampir.classList.remove('go'); await sesudah(); }
    }
    kirimKiriman.disabled = false;
  };
  return form;
}

{
  const lama = loadStories;
  loadStories = async () => { await lama(); await loadSaluran(); };
}
