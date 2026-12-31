const profs = {};
document.head.insertAdjacentHTML('beforeend', `<style>
nav{display:flex;background:var(--bar)}nav button{flex:1;background:none;color:#fff;border-radius:0;opacity:.6}nav .on{opacity:1;border-bottom:3px solid #fff}
#calls,#stories{flex:1;overflow:auto}.ava{background-size:cover;background-position:center}
.row .cb{flex:none}.miss small{color:#e5484d}.msg .cb{margin-top:6px}
#view{position:fixed;inset:0;z-index:3;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px}
#view img,#view video{max-width:100%;max-height:70%}
</style>`);
$('list').insertAdjacentHTML('beforebegin', '<nav><button data-t="list" class="on">Chat</button><button data-t="stories">Status</button><button data-t="calls">Panggilan</button></nav>');
$('list').insertAdjacentHTML('afterend', '<div id="stories" hidden></div><div id="calls" hidden></div>');
$('logout').insertAdjacentHTML('beforebegin', '<button id="prof">Profil</button>');
document.body.insertAdjacentHTML('beforeend', `<div id="view" hidden></div>
<dialog id="pdlg"><form method="dialog" class="card"><b>Profil saya</b><label class="file">Ganti foto<input id="avafile" type="file" accept="image/*" hidden></label><input id="bio" maxlength="140" placeholder="Info / bio"><button class="go">Simpan</button></form></dialog>`);

const btn = (text, fn, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
const sign = async path => (await db.storage.from('media').createSignedUrl(path, 3600)).data?.signedUrl;
async function put(folder, blob) {
  const path = `${me}/${folder}/${crypto.randomUUID()}`;
  const { error } = await db.storage.from('media').upload(path, blob, { contentType: blob.type });
  if (error) { toast('Gagal mengunggah: ' + error.message); return null; }
  return path;
}
async function shrink(file, size) {
  const img = await createImageBitmap(file), k = Math.min(1, size / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: img.width * k, height: img.height * k });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/webp', .9));
}
function ava(id) {
  const a = el('span', 'ava', (names[id] || '?')[0].toUpperCase());
  if (profs[id]?.avatar) sign(profs[id].avatar).then(u => { if (u) { a.textContent = ''; a.style.backgroundImage = `url("${u}")`; } });
  return a;
}
loadNames = async ids => {
  const missing = [...new Set(ids)].filter(i => !profs[i]);
  if (!missing.length) return;
  const { data } = await db.from('profiles').select().in('id', missing);
  (data || []).forEach(p => { names[p.id] = p.username; profs[p.id] = p; });
};
function row(id, sub, onclick, cls = '') {
  const r = el('div', 'row ' + cls), info = el('div');
  r.dataset.chat = id;
  info.append(el('b', '', names[id]), el('small', '', sub));
  r.append(ava(id), info);
  r.onclick = onclick;
  return r;
}

// Panggilan
const isVideo = m => { try { return JSON.parse(m.body).video; } catch { return false; } };
const missed = m => m.receiver === me && !m.answered_at;
const callText = m => m.group_id ? (msgs.some(x => x.group_id === m.group_id && x.type === 'system' && x.body.includes('mengakhiri panggilan grup') && x.id > m.id) ? 'Panggilan grup diakhiri' : 'Panggilan grup' + (isVideo(m) ? ' (video)' : '')) : (missed(m) ? 'Panggilan tak terjawab' : m.sender === me ? (m.answered_at ? 'Panggilan keluar' : 'Tidak dijawab') : 'Panggilan masuk') + (isVideo(m) ? ' (video)' : '');
const callBack = m => btn(m.group_id && msgs.some(x => x.group_id === m.group_id && x.type === 'system' && x.body.includes('mengakhiri panggilan grup') && x.id > m.id) ? 'Diakhiri' : m.group_id ? 'Gabung' : missed(m) ? 'Telepon balik' : 'Telepon', e => { e.stopPropagation(); if (m.group_id && msgs.some(x => x.group_id === m.group_id && x.type === 'system' && x.body.includes('mengakhiri panggilan grup') && x.id > m.id)) return; open(partner(m)); start(isVideo(m)); }, 'go cb');
function renderCalls() {
  const rows = msgs.filter(m => m.type === 'call').sort((a, b) => b.id - a.id).map(m => {
    const r = row(partner(m), `${callText(m)}, ${new Date(m.created_at).toLocaleString('id', { dateStyle: 'short', timeStyle: 'short' })}`, () => open(partner(m)), missed(m) ? 'miss' : '');
    r.append(callBack(m));
    return r;
  });
  $('calls').replaceChildren(...(rows.length ? rows : [el('p', 'row', 'Belum ada panggilan.')]));
}
renderList = () => {
  // grup tanpa pesan tetap tampil, diurutkan dari waktu bergabung
  const last = new Map([...groups.keys()].map(id => [id, null]));
  [...msgs].sort((a, b) => a.id - b.id).forEach(m => last.set(partner(m), m));
  const time = ([id, m]) => Date.parse(m ? m.created_at : groups.get(id).joined);
  const preview = m => !m ? 'Belum ada pesan' : m.type === 'call' ? callText(m)
    : (m.group_id && m.type !== 'system' ? (m.sender === me ? 'Kamu' : names[m.sender] || '') + ': ' : '') + label(m);
  const rows = [...last].sort((a, b) => time(b) - time(a)).map(([id, m]) => row(id, preview(m), () => open(id)));
  $('list').replaceChildren(...(rows.length ? rows : [el('p', 'row', 'Belum ada chat. Tekan tombol chat untuk mulai.')]));
  renderCalls();
};
function decorate(m, d) {
  const span = d.querySelector('span');
  if (m.type === 'call') { span.textContent = callText(m); d.querySelector('.cb')?.remove(); if (missed(m) || m.group_id) span.after(callBack(m)); }
  if (m.type === 'sticker' && m.body.includes('/')) {
    const img = el('img', 'st');
    sign(m.body).then(u => img.src = u);
    span.replaceChildren(img);
  }
}
const baseBubble = bubble, baseUpdated = updated, baseRing = ring;
bubble = m => { baseBubble(m); decorate(m, $('log').lastChild); };
updated = m => {
  baseUpdated(m);
  const old = msgs.find(x => x.id === m.id);
  if (!old || old.type !== 'call') return;
  old.answered_at = m.answered_at;
  const d = document.querySelector(`[data-id="${m.id}"]`);
  if (d) decorate(old, d);
  renderList();
};
ring = m => {
  if (Date.now() - new Date(m.created_at) > 45000) return;
  baseRing(m);
  const answer = $('answer').onclick;
  $('answer').onclick = async () => {
    await answer();
    if (!stream) return;
    const { data } = await db.from('messages').update({ answered_at: new Date().toISOString() }).eq('id', m.id).select().single();
    if (data) updated(data);
  };
};

// Stiker buatan sendiri
const mine = el('span');
const maker = isiIkon(el('label', 'file'), 'plus', 'Buat stiker');
const pick = Object.assign(el('input'), { type: 'file', accept: 'image/*', hidden: true });
maker.append(pick);
$('stickers').append(maker, mine);
function addSticker(path) {
  const img = el('img', 'st');
  sign(path).then(u => img.src = u);
  const b = btn('', async () => {
    const to = other;
    $('stickers').hidden = true;
    const { data } = await db.storage.from('media').download(path);
    const copy = data && await put(to, data);
    if (copy) send('sticker', copy, to);
  });
  b.append(img);
  mine.append(b);
}
pick.onchange = async () => {
  const f = pick.files[0];
  pick.value = '';
  if (!f) return;
  const path = await put('sticker', await shrink(f, 256));
  if (path) { addSticker(path); toast('Stiker dibuat.', false); }
};
let loaded;
$('stk').addEventListener('click', async () => {
  if (loaded) return;
  loaded = true;
  const { data } = await db.storage.from('media').list(`${me}/sticker`);
  (data || []).forEach(f => addSticker(`${me}/sticker/${f.name}`));
});

// Profil
$('prof').onclick = async () => {
  await loadNames([me]);
  $('bio').value = profs[me]?.bio || '';
  $('pdlg').showModal();
};
async function saveProfile(change) {
  const { error } = await db.from('profiles').update(change).eq('id', me);
  if (error) return toast(error.message);
  Object.assign(profs[me], change);
  toast('Profil disimpan.', false);
}
$('avafile').onchange = async e => {
  const f = e.target.files[0];
  const path = f && await put('avatar', await shrink(f, 320));
  if (path) saveProfile({ avatar: path });
};
$('pdlg').querySelector('form').onsubmit = () => saveProfile({ bio: $('bio').value.trim() });
$('peername').onclick = () => toast(profs[other]?.bio || 'Belum ada info.', false);

// Status / story (hilang setelah 24 jam)
function show(list, i) {
  const s = list[i], v = $('view');
  if (!s) { v.hidden = true; v.replaceChildren(); return; }
  const media = el(s.type === 'video' ? 'video' : 'img');
  media.autoplay = media.controls = true;
  sign(s.path).then(u => media.src = u);
  v.hidden = false;
  v.replaceChildren(el('b', '', names[s.user_id]), media, el('p', '', s.caption), btn(i + 1 < list.length ? 'Berikutnya' : 'Tutup', () => show(list, i + 1), 'go'));
  if (s.user_id === me) v.append(btn('Hapus status', async () => {
    await db.from('stories').delete().eq('id', s.id);
    await db.storage.from('media').remove([s.path]);
    show([], 0); loadStories();
  }));
}
async function loadStories() {
  const since = new Date(Date.now() - 864e5).toISOString();
  const { data } = await db.from('stories').select().gt('created_at', since).order('id');
  await loadNames((data || []).map(s => s.user_id));
  const add = isiIkon(el('label', 'file'), 'plus', 'Tambah status (foto/video)');
  const input = Object.assign(el('input'), { type: 'file', accept: 'image/*,video/*', hidden: true });
  add.append(input);
  input.onchange = async () => {
    const f = input.files[0];
    if (!f) return;
    const type = f.type.split('/')[0];
    if (!['image', 'video'].includes(type) || f.size > 25 * 1024 * 1024) return toast('Hanya foto/video maksimal 25 MB.');
    const path = await put('story', f);
    if (!path) return;
    const { error } = await db.from('stories').insert({ path, type, caption: $('cap').value.trim() });
    if (error) return toast(error.message);
    toast('Status terkirim.', false);
    loadStories();
  };
  const cap = Object.assign(el('input'), { id: 'cap', placeholder: 'Keterangan (opsional)', maxLength: 200 });
  cap.style.flex = 'none';
  const groups = Map.groupBy ? Map.groupBy(data || [], s => s.user_id) : (data || []).reduce((g, s) => g.set(s.user_id, [...(g.get(s.user_id) || []), s]), new Map());
  $('stories').replaceChildren(cap, add, ...[...groups].map(([id, list]) => row(id, `${list.length} status`, () => show(list, 0))));
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b));
  ['list', 'stories', 'calls'].forEach(t => $(t).hidden = t !== b.dataset.t);
  $('new').hidden = b.dataset.t !== 'list';
  if (b.dataset.t === 'stories') loadStories();
});
