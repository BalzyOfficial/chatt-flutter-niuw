const saved = new Map();
document.querySelector('nav').insertAdjacentHTML('beforeend', '<button data-t="contacts">Kontak</button>');
$('calls').insertAdjacentHTML('afterend', '<div id="contacts" hidden></div>');
$('voice').insertAdjacentHTML('beforebegin', '<button id="save">Simpan</button>');
document.body.insertAdjacentHTML('beforeend', `<dialog id="cdlg"><form method="dialog" class="card"><b>Simpan kontak</b><input id="cname" placeholder="Nama kontak" maxlength="50"><input id="cphone" type="tel" placeholder="Nomor HP (opsional)" maxlength="20"><button class="go" value="ok">Simpan</button><button value="vcf">Simpan + unduh ke file</button><button value="del">Hapus kontak</button><button value="" class="tutupx" aria-label="Batal">✕</button></form></dialog>`);

const baseNames = loadNames, baseOpen = open;
const applyNames = () => saved.forEach((c, id) => names[id] = c.name);
loadNames = async ids => { await baseNames(ids); applyNames(); };
open = id => { applyNames(); baseOpen(id); };

const esc = s => String(s).replace(/([\\,;])/g, '\\$1').replace(/[\r\n]+/g, ' ');
function download(ids) {
  const cards = ids.map(id => {
    const c = saved.get(id), user = profs[id]?.username || '';
    return ['BEGIN:VCARD', 'VERSION:3.0', `N:;${esc(c.name)};;;`, `FN:${esc(c.name)}`,
      c.phone ? `TEL;TYPE=CELL:${esc(c.phone)}` : '', `NOTE:Obrol @${esc(user)}`, 'END:VCARD'].filter(Boolean).join('\r\n');
  });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([cards.join('\r\n') + '\r\n'], { type: 'text/vcard' })), download: 'kontak-obrol.vcf' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function loadContacts() {
  const { data, error } = await db.from('contacts').select();
  if (error) return toast('Gagal memuat kontak.');
  saved.clear();
  data.forEach(c => saved.set(c.contact_id, c));
  await loadNames([...saved.keys()]);
  renderContacts();
  renderList();
}
function renderContacts() {
  const rows = [...saved.values()].sort((a, b) => a.name.localeCompare(b.name))
    .map(c => row(c.contact_id, `@${profs[c.contact_id]?.username || ''} ${c.phone || ''}`, () => open(c.contact_id)));
  const all = btn('Unduh semua kontak (.vcf)', () => download([...saved.keys()]), 'go');
  $('contacts').replaceChildren(...(rows.length ? [all, ...rows] : [el('p', 'row', 'Belum ada kontak. Buka chat lalu tekan Simpan.')]));
}
$('save').onclick = () => {
  const c = saved.get(other);
  $('cname').value = c?.name || names[other] || '';
  $('cphone').value = c?.phone || '';
  $('cdlg').returnValue = '';
  $('cdlg').showModal();
};
$('cdlg').onclose = async () => {
  const action = $('cdlg').returnValue, id = other;
  if (!action || !id) return;
  const name = $('cname').value.trim(), phone = $('cphone').value.trim();
  if (action !== 'del' && !name) return toast('Nama kontak wajib diisi.');
  const { error } = action === 'del'
    ? await db.from('contacts').delete().eq('owner', me).eq('contact_id', id)
    : await db.from('contacts').upsert({ owner: me, contact_id: id, name, phone });
  if (error) return toast(error.message);
  if (action === 'del') { delete profs[id]; saved.delete(id); await loadNames([id]); }
  await loadContacts();
  $('peername').textContent = names[id];
  if (action === 'vcf') download([id]);
  toast(action === 'del' ? 'Kontak dihapus.' : 'Kontak disimpan.', false);
};
const tabs = ['list', 'stories', 'calls', 'contacts'];
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b));
  tabs.forEach(t => $(t).hidden = t !== b.dataset.t);
  $('new').hidden = b.dataset.t !== 'list';
  if (b.dataset.t === 'stories') loadStories();
  if (b.dataset.t === 'contacts') loadContacts();
});
db.auth.getSession().then(({ data }) => { if (data.session) { me = data.session.user.id; loadContacts(); } });
