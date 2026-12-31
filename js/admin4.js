// Centang biru untuk admin dan undangan admin dengan persetujuan.
gaya(`.centang{width:16px;height:16px;margin-left:4px;vertical-align:-3px;flex:none}.syarat{text-align:left;margin:0;padding-left:20px}`);
{
  let ids = new Set(), antre = false;
  const lencana = () => {
    const t = document.createElement('template');
    t.innerHTML = '<svg class="centang" viewBox="0 0 24 24" role="img" aria-label="Admin terverifikasi"><path fill="#1d9bf0" d="M12 1l2.600 2.200 3.400-.2 1 3.300 2.900 1.900-1.200 3.200 1.200 3.200-2.900 1.900-1 3.300-3.400-.2L12 23l-2.600-2.200-3.400.2-1-3.300-2.900-1.900 1.200-3.200L2.100 9.400 5 7.500l1-3.300 3.400.2z"/><path fill="none" stroke="#fff" stroke-width="2.200" d="M7.500 12.300l3 3 6-6.300"/></svg>';
    return t.content.firstChild;
  };
  const pasang = (node, ya) => {
    if (!node) return;
    const ada = node.querySelector(':scope>.centang');
    if (ya && !ada) node.append(lencana());
    if (!ya) ada?.remove();
  };
  const namaAdmin = () => new Set([...ids].map(id => names[id]).filter(Boolean));
  function tandai() {
    antre = false;
    const n = namaAdmin(), teks = x => x.textContent.replace(/^@/, '').trim();
    document.querySelectorAll('.row[data-chat]').forEach(r => pasang(r.querySelector('b'), ids.has(r.dataset.chat)));
    pasang($('peername'), ids.has(other));
    pasang($('myname'), ids.has(me));
    document.querySelectorAll('.msg .who, .profilehero b, #view header b, .komen b').forEach(x => pasang(x, n.has(teks(x))));
  }
  new MutationObserver(() => { if (ids.size && !antre) { antre = true; requestAnimationFrame(tandai); } })
    .observe(document.body, { childList: true, subtree: true, characterData: true });

  const muat = async () => {
    const { data, error } = await db.rpc('admin_ids');
    if (error || !Array.isArray(data)) return;
    ids = new Set(data);
    await loadNames(data);
    tandai();
  };

  function syarat() {
    const butir = ['Tidak menyalahgunakan akses untuk kepentingan pribadi.', 'Menjaga kerahasiaan data pengguna dan laporan.', 'Memblokir atau menghapus hanya kalau ada alasan yang jelas.', 'Menjaga akun sendiri: sandi kuat dan tidak dipinjamkan.', 'Menerima bahwa hak admin bisa dicabut pemilik kapan saja.'];
    const daftar = el('ol', 'syarat'), label = el('label', 'pilih'), cek = Object.assign(el('input'), { type: 'checkbox' });
    butir.forEach(b => daftar.append(el('li', '', b)));
    label.append(cek, el('span', '', 'Saya sudah membaca dan setuju'));
    const jawab = async agree => {
      const { error } = await db.rpc('admin_respond', { agree });
      if (error) return toast(error.message);
      $('mdlg').close();
      if (agree) location.reload();
    };
    const setuju = btn('Setuju, jadi admin', () => jawab(true), 'go');
    setuju.disabled = true;
    cek.onchange = () => setuju.disabled = !cek.checked;
    modal(el('b', '', 'Undangan menjadi admin'), daftar, label, setuju, btn('Tolak', () => jawab(false)));
  }

  async function kelola() {
    const { data, error } = await db.rpc('admin_list');
    if (error) return toast(error.message);
    const input = Object.assign(el('input'), { placeholder: 'Username yang diundang', autocapitalize: 'none' });
    const undang = btn('Kirim undangan', async () => {
      const r = await db.rpc('admin_invite', { uname: input.value.trim().replace(/^@/, '') });
      if (r.error) return toast(r.error.message);
      kelola();
    }, 'go');
    const baris = data.map(a => {
      const d = el('div', 'member');
      d.append(el('span', '', `@${a.username}: ${a.owner ? 'pemilik' : a.pending ? 'menunggu persetujuan' : 'admin'}`));
      if (!a.owner) d.append(btn(a.pending ? 'Batalkan' : 'Cabut', () => modal(el('b', '', `${a.pending ? 'Batalkan undangan' : 'Cabut admin'} @${a.username}?`), btn('Ya', async () => {
        const r = await db.rpc('admin_remove', { uid: a.id });
        if (r.error) return toast(r.error.message);
        await muat();
        kelola();
      }, 'go'))));
      return d;
    });
    modal(el('b', '', 'Kelola admin'), ...baris, input, undang);
  }

  db.auth.getSession().then(async ({ data }) => {
    if (!data.session) return;
    await muat();
    if ((await db.rpc('is_owner')).data === true) {
      const lama = toggleMore;
      toggleMore = () => { lama(); moremenu.append(btn('Kelola admin', () => { closeMore(); kelola(); })); };
    }
    if ((await db.rpc('my_invite')).data === true) syarat();
    setInterval(muat, 120000);
  });
}
