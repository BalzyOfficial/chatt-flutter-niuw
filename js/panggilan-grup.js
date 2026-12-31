// Panggilan grup (mesh PeerJS): tiap peserta tersambung langsung ke peserta lain, maksimal 6.
// Daftar peserta dibagikan lewat channel Realtime privat "call:<grup>" (hanya anggota grup).
const MAX_CALL = 6;
let room = null, ringing = null;
document.head.insertAdjacentHTML('beforeend', `<style>
#gcall{position:fixed;inset:0;z-index:4;background:#0b141a;color:#fff;display:flex;flex-direction:column;align-items:center}
#gcall p{margin:12px}#ggrid{flex:1;min-height:0;width:100%;display:grid;grid-template-columns:repeat(2,1fr);grid-auto-rows:1fr;gap:6px;padding:6px}
.tile{position:relative;background:#202c33;border-radius:12px;overflow:hidden;min-height:0}.tile video{width:100%;height:100%;object-fit:cover}
.tile b{position:absolute;left:8px;bottom:6px;text-shadow:0 1px 3px #000}#gcall .acts{display:flex;gap:12px;padding:16px}
</style>`);
document.body.insertAdjacentHTML('beforeend', `<div id="gcall" hidden><p id="gstatus"></p><div id="ggrid"></div><div class="acts"><button id="gjoin" class="go">Gabung</button><button id="gmute">Bisukan</button><button id="gend">Tutup</button></div></div>`);

function tile(key, name, media, muted) {
  $('ggrid').querySelector(`[data-peer="${key}"]`)?.remove();
  const t = el('div', 'tile'), v = Object.assign(el('video'), { autoplay: true, playsInline: true, muted, srcObject: media });
  t.dataset.peer = key;
  t.append(v, el('b', '', name));
  $('ggrid').append(t);
}
function drop(r, id) {
  r.calls.get(id)?.close();
  r.calls.delete(id);
  $('ggrid').querySelector(`[data-peer="${id}"]`)?.remove();
}
function leave() {
  ringing = null;
  const r = room;
  room = null;
  if (r) {
    clearTimeout(r.alone);
    r.calls.forEach(c => c.close());
    r.stream?.getTracks().forEach(t => t.stop());
    if (r.channel) db.removeChannel(r.channel);
    if (call === r) call = null;
  }
  $('ggrid').replaceChildren();
  $('gcall').hidden = true;
}
const people = r => Object.values(r.channel.presenceState()).flat();
function attach(r, c) {
  r.calls.set(c.peer, c);
  setTimeout(() => pantau(c, () => { if (room === r && r.calls.get(c.peer) === c) { drop(r, c.peer); setTimeout(() => sync(r), 3000); } }));
  c.on('stream', s => {
    if (room !== r) return;
    tile(c.peer, names[people(r).find(x => x.peer === c.peer)?.user] || '?', s, false);
  });
  c.on('close', () => { if (room === r && r.calls.get(c.peer) === c) { drop(r, c.peer); setTimeout(() => sync(r), 3000); } });
}
function sync(r) {
  if (room !== r) return;
  const list = people(r).filter(x => x.peer !== peer.id);
  const ids = list.map(x => x.peer);
  [...r.calls.keys()].filter(id => !ids.includes(id)).forEach(id => drop(r, id));
  // dari tiap pasangan, hanya ID yang lebih kecil yang menelepon
  list.forEach(x => { if (peer.id < x.peer && !r.calls.has(x.peer)) attach(r, peer.call(x.peer, r.stream, { metadata: { group: r.gid } })); });
  $('gstatus').textContent = `${list.length + 1} orang`;
  clearTimeout(r.alone);
  if (!list.length) r.alone = setTimeout(() => { if (room === r) { toast('Tidak ada peserta lain.', false); leave(); } }, 60000);
}
async function join(gid, video) {
  if (room || call) return toast('Kamu sedang dalam panggilan.');
  if (!peer.id) return toast('Sambungan panggilan belum siap, coba lagi.');
  ringing = null;
  const r = room = { gid, calls: new Map() };
  call = r; // menahan panggilan pribadi selama panggilan grup
  $('gcall').hidden = false;
  $('gjoin').hidden = true;
  $('gmute').hidden = false;
  $('gstatus').textContent = 'Menghubungkan…';
  let media;
  try { media = await getMedia(video); } catch { toast('Izinkan akses mikrofon/kamera.'); return leave(); }
  if (room !== r) return media.getTracks().forEach(t => t.stop());
  r.stream = media;
  tile('me', 'Kamu', media, true);
  r.channel = db.channel('call:' + gid, { config: { private: true, presence: { key: peer.id } } });
  let joined = false;
  r.channel.on('presence', { event: 'sync' }, () => { if (joined) sync(r); }).subscribe(async status => {
    if (status === 'CHANNEL_ERROR') { toast('Gagal tersambung ke panggilan.'); return leave(); }
    if (status !== 'SUBSCRIBED' || room !== r) return;
    // tunggu daftar peserta sebelum ikut, supaya batas 6 bisa dicek
    await new Promise(done => setTimeout(done, 800));
    if (room !== r || joined) return;
    if (people(r).length >= MAX_CALL) { toast('Panggilan penuh (maksimal 6).'); return leave(); }
    const first = !people(r).length; // orang pertama yang mengabari grup
    await r.channel.track({ peer: peer.id, user: me });
    joined = true;
    sync(r);
    if (first) send('call', JSON.stringify({ video }), gid);
  });
}
peer.on('call', c => {
  const r = room;
  if (!c.metadata?.group) return;
  if (!r?.stream || c.metadata.group !== r.gid) return c.close();
  let tries = 0;
  const accept = () => {
    if (room !== r) return c.close();
    // hanya terima peserta yang tercatat di channel grup
    if (people(r).some(x => x.peer === c.peer)) { c.answer(r.stream); return attach(r, c); }
    if (++tries > 10) return c.close();
    setTimeout(accept, 300);
  };
  accept();
});
$('gend').onclick = leave;
function ringGroup(m) {
  if (room || call || ringing || Date.now() - new Date(m.created_at) > 45000) return;
  const token = ringing = {}, video = isVideo(m);
  $('gcall').hidden = false;
  $('gjoin').hidden = false;
  $('gmute').hidden = true;
  $('gstatus').textContent = `${video ? 'Video call' : 'Panggilan'} grup ${names[m.group_id] || ''} dari ${names[m.sender] || '?'}`;
  $('gjoin').onclick = () => join(m.group_id, video);
  setTimeout(() => { if (ringing === token) leave(); }, 45000);
}
const receiveLast = receive;
receive = async m => {
  const fresh = !msgs.some(x => x.id === m.id);
  await receiveLast(m);
  if (fresh && m.group_id && m.type === 'call' && m.sender !== me) ringGroup(m);
};

// tombol telepon di grup
const startPrivate = start;
start = video => groups.has(other) ? join(other, video) : startPrivate(video);
$('voice').onclick = () => start(false);
$('video').onclick = () => start(true);
