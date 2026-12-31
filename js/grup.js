// Chat grup
document.head.insertAdjacentHTML('beforeend', `<style>.who{display:block;font-size:13px;font-weight:600;color:#00a884}.member{display:flex;gap:8px;align-items:center;text-align:left}.member span{flex:1}#mdlg .card{max-height:85vh;overflow:auto}</style>`);

const namesBefore = loadNames;
loadNames = async ids => {
  await namesBefore(ids.filter(i => i && !groups.has(i)));
  groups.forEach((g, id) => names[id] = g.name);
};

function header() {
  const group = groups.has(other);
  $('save').hidden = group;
  if (group) { title(); status(); }
}

async function fetchGroups() {
  const [g, gm] = await Promise.all([db.from('groups').select(), db.from('group_members').select()]);
  if (g.error || gm.error) return toast('Gagal memuat grup.');
  const fresh = g.data.filter(x => !groups.has(x.id)).map(x => x.id);
  const gone = [...groups.keys()].filter(id => !g.data.some(x => x.id === id));
  groups.clear();
  g.data.forEach(x => {
    const members = gm.data.filter(y => y.group_id === x.id);
    profs[x.id] = { avatar: x.avatar }; // dipakai ava() untuk foto grup
    groups.set(x.id, { name: x.name, avatar: x.avatar, members, joined: members.find(y => y.user_id === me)?.joined_at || x.created_at });
  });
  // dikeluarkan atau keluar: buang pesannya dari layar
  msgs = msgs.filter(m => !gone.includes(m.group_id));
  if (gone.includes(other)) { $('mdlg').close(); $('back').onclick(); toast('Kamu sudah bukan anggota grup itu.'); }
  await loadNames(gm.data.map(y => y.user_id));
  if (fresh.length) {
    const { data } = await db.from('messages').select().in('group_id', fresh).order('id', { ascending: false }).limit(500);
    const added = (data || []).filter(m => !msgs.some(x => x.id === m.id));
    msgs = [...msgs, ...added].sort((a, b) => a.id - b.id);
    await loadNames(added.map(m => m.sender));
  }
  redraw();
  if (groups.has(other)) header();
}
// dijalankan bergantian supaya hasil lama tidak menimpa yang baru
let queue = Promise.resolve();
const loadGroups = () => queue = queue.then(fetchGroups).catch(() => toast('Gagal memuat grup.'));

const receiveBefore = receive;
receive = async m => {
  if (m.group_id && !groups.has(m.group_id)) await loadGroups();
  await receiveBefore(m);
};

const bubbleBefore = bubble;
bubble = m => {
  if (hidden.has(m.id)) return;
  bubbleBefore(m);
  if (!m.group_id) return;
  const d = $('log').lastChild;
  d.querySelector('.tick')?.remove(); // tanda dibaca belum ada di grup
  if (m.sender !== me) d.prepend(el('span', 'who', names[m.sender] || '?'));
  $('log').scrollTop = $('log').scrollHeight;
};

const openBefore = open;
open = id => { openBefore(id); header(); };

// Info grup
function groupInfo(id) {
  const g = groups.get(id);
  const admin = g.members.find(x => x.user_id === me)?.admin;
  const rows = g.members.map(x => {
    const r = el('div', 'member');
    r.append(el('span', '', (x.user_id === me ? 'Kamu' : names[x.user_id] || '?') + (x.admin ? ' (admin)' : '')));
    if (admin && x.user_id !== me && !x.admin) r.append(btn('Jadikan admin', async () => {
      const { error } = await db.rpc('make_admin', { gid: id, uid: x.user_id });
      if (error) return toast(error.message);
      await loadGroups();
      if (groups.has(id)) groupInfo(id);
    }));
    if (admin && x.user_id !== me) r.append(btn('Keluarkan', () => removeMember(id, x.user_id, 'Keluarkan ' + names[x.user_id] + '?')));
    return r;
  });
  const photo = ava(id);
  photo.style.margin = 'auto';
  const nodes = [photo, el('b', '', g.name), el('small', '', g.members.length + ' anggota'), ...rows];
  const change = async args => {
    const { error } = await db.rpc('update_group', { gid: id, ...args });
    if (error) return toast(error.message);
    await loadGroups();
    if (groups.has(id)) groupInfo(id);
  };
  if (admin) {
    const rename = Object.assign(el('input'), { value: g.name, maxLength: 50 });
    const file = el('label', 'file', 'Ganti foto grup');
    const pickFile = Object.assign(el('input'), { type: 'file', accept: 'image/*', hidden: true });
    file.append(pickFile);
    pickFile.onchange = async () => {
      const f = pickFile.files[0];
      const path = f && await put('avatar', await shrink(f, 320));
      if (path) change({ gavatar: path });
    };
    nodes.push(rename, btn('Ganti nama', () => rename.value.trim() ? change({ gname: rename.value.trim() }) : toast('Nama grup kosong.')), file);
    const input = Object.assign(el('input'), { placeholder: 'Username anggota baru', autocapitalize: 'none' });
    nodes.push(input, btn('Tambah anggota', async () => {
      const uname = input.value.trim().toLowerCase();
      if (!uname) return;
      const { error } = await db.rpc('add_member', { gid: id, uname });
      if (error) return toast(error.message);
      await loadGroups();
      if (groups.has(id)) groupInfo(id);
    }, 'go'));
  }
  nodes.push(btn('Keluar dari grup', () => removeMember(id, me, 'Keluar dari grup ' + g.name + '?')));
  modal(...nodes);
}
async function removeMember(gid, uid, question) {
  modal(el('b', '', question), btn('Ya', async () => {
    const { error } = await db.rpc('remove_member', { gid, uid });
    if (error) return toast(error.message);
    $('mdlg').close();
    await loadGroups();
    if (uid !== me && groups.has(gid)) groupInfo(gid);
  }, 'go'));
}
const peerInfo = $('peername').onclick;
$('peername').onclick = () => groups.has(other) ? groupInfo(other) : peerInfo();

// Buat grup
function newGroup() {
  const name = Object.assign(el('input'), { placeholder: 'Nama grup', maxLength: 50 });
  const members = Object.assign(el('input'), { placeholder: 'Username anggota, pisahkan koma', autocapitalize: 'none' });
  const make = btn('Buat grup', async () => {
    const gname = name.value.trim();
    const unames = [...new Set(members.value.toLowerCase().split(/[\s,@]+/).filter(u => u && u !== myUsername))];
    if (!gname || !unames.length) return toast('Isi nama grup dan minimal satu anggota.');
    make.disabled = true;
    const { data, error } = await db.rpc('create_group', { gname, unames });
    make.disabled = false;
    if (error) return toast(error.message);
    $('mdlg').close();
    await loadGroups();
    if (groups.has(data)) open(data);
  }, 'go');
  modal(el('b', '', 'Grup baru'), name, members, make);
}
let myUsername;
$('dlg').querySelector('button[value=""]').insertAdjacentHTML('beforebegin', '<button value="grup">Buat grup</button>');
const newChat = $('dlg').onclose;
$('dlg').onclose = () => $('dlg').returnValue === 'grup' ? newGroup() : newChat();

db.auth.getSession().then(async ({ data: { session } }) => {
  if (!session) return;
  me = session.user.id;
  myUsername = session.user.user_metadata.username;
  await db.realtime.setAuth(session.access_token);
  // ditambahkan atau dikeluarkan: muat ulang daftar grup
  let timer;
  const changed = () => { clearTimeout(timer); timer = setTimeout(loadGroups, 300); };
  db.channel('grup-anggota')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members' }, changed)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'groups' }, changed)
    .subscribe(s => { if (s === 'SUBSCRIBED') loadGroups(); });
  await loadGroups();
});
