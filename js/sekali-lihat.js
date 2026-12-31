// Foto/video sekali lihat (chat pribadi)
async function sendOnce(blob, to) {
  const type = blob.type.split('/')[0];
  if (blob.size > 25 * 1024 * 1024) return toast('Ukuran maksimal 25 MB.');
  const path = `${me}/${to}/once-${crypto.randomUUID()}`;
  const up = await db.storage.from('media').upload(path, blob, { contentType: blob.type });
  if (up.error) return toast('Gagal mengunggah: ' + up.error.message);
  const { data, error } = await db.from('messages').insert({ receiver: to, type, body: path, view_once: true }).select().single();
  if (error) return toast('Gagal mengirim: ' + error.message);
  receive(data);
}
function chooseSend(blob, to, normal) {
  if (groups.has(to) || to === me) return normal();
  modal(el('b', '', 'Kirim sebagai'), btn('Kirim biasa', () => { $('mdlg').close(); normal(); }, 'go'),
    isiIkon(btn('', () => { $('mdlg').close(); sendOnce(blob, to); }), 'once', 'Sekali lihat'));
}
const normalFile = $('file').onchange;
$('file').onchange = e => {
  const f = e.target.files[0];
  if (!f || !/^(image|video)\//.test(f.type)) return normalFile.call($('file'), e);
  e.target.value = '';
  chooseSend(f, other, () => normalFile.call($('file'), { target: { files: [f], value: '' } }));
};

async function viewOnce(m) {
  // unduh dulu, lalu tandai dibuka: setelah itu server menolak unduhan lagi
  const { data } = await db.storage.from('media').download(m.body);
  if (!data) return toast('Media sudah tidak tersedia.');
  const { data: ok } = await db.rpc('open_once', { mid: m.id });
  if (!ok) return toast('Media sudah dibuka.');
  const box = el('div'), media = el(m.type === 'video' ? 'video' : 'img');
  const url = URL.createObjectURL(data);
  box.id = 'full';
  media.src = url;
  media.autoplay = media.controls = true;
  media.oncontextmenu = e => e.preventDefault();
  if (m.type === 'video') media.setAttribute('controlslist', 'nodownload');
  box.append(media, btn('Tutup', () => { box.remove(); URL.revokeObjectURL(url); }));
  document.body.append(box);
  updated({ ...m, viewed_at: new Date().toISOString() });
}
function onceContent(m, d) {
  const what = m.type === 'video' ? 'Video' : 'Foto';
  const b = btn('', e => {
    e.stopPropagation();
    if (m.receiver === me && !m.viewed_at) viewOnce(m);
    else toast(m.viewed_at ? 'Sudah dibuka.' : 'Hanya penerima yang bisa membuka.', false);
  });
  isiIkon(b, 'once', `${what} ${m.viewed_at ? 'sudah dibuka' : 'sekali lihat'}`);
  d.querySelector('img:not(.st), video')?.replaceWith(b);
}
const onceBubble = bubble, onceUpdated = updated, onceOptions = options;
bubble = m => {
  onceBubble(m);
  const d = $('log').querySelector(`[data-id="${m.id}"]`);
  if (d && m.view_once && !m.deleted_at) onceContent(m, d);
};
updated = m => {
  onceUpdated(m);
  const old = msgs.find(x => x.id === m.id);
  if (!old?.view_once || !m.viewed_at || old.viewed_at) return;
  old.viewed_at = m.viewed_at;
  if (old.sender === me) db.storage.from('media').remove([old.body]);
  redraw();
};
// sekali lihat tidak bisa diteruskan, dibalas-kutip, atau diunduh dari menu
options = m => {
  if (!m.view_once || m.deleted_at) return onceOptions(m);
  const items = [['Hapus untuk saya', async () => {
    const { error } = await db.from('hidden_messages').insert({ message_id: m.id });
    if (error) return toast(error.message);
    hidden.add(m.id);
    redraw();
  }]];
  if (m.sender === me) items.unshift(['Hapus untuk semua', async () => {
    const { error } = await db.rpc('delete_message', { mid: m.id });
    if (error) return toast(error.message);
    db.storage.from('media').remove([m.body]);
    updated({ ...m, type: 'text', body: 'Pesan ini dihapus', deleted_at: new Date().toISOString() });
  }]);
  menu(items);
};
