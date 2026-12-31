// Belum dibaca, centang grup, cari, dokumen, sematkan/arsip
document.head.insertAdjacentHTML('beforeend', `<style>
.sys{align-self:center;font-size:12px;opacity:.75;text-align:center}.sys small,.sys .who{display:none}
.row .badge{flex:none;min-width:22px;height:22px;border-radius:11px;background:#00a884;color:#fff;font-size:12px;display:grid;place-items:center;padding:0 6px}
.row .pin{flex:none;font-size:11px;opacity:.6}#list .row{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.doc{background:var(--soft);border-radius:8px;text-align:left}.found{outline:3px solid #00a884}
.hit{background:var(--soft);border-radius:12px;text-align:left;flex-direction:column;align-items:flex-start;gap:2px}
</style>`);

/* ---------- Belum dibaca dan centang grup ---------- */
const reads = new Map(); // group_id -> Map(user_id -> id pesan terakhir yang dibaca)
const myRead = gid => reads.get(gid)?.get(me) || 0;
const readers = m => [...(reads.get(m.group_id) || [])].filter(([u, last]) => u !== m.sender && last >= m.id).map(([u]) => u);
const allRead = m => {
  const others = (groups.get(m.group_id)?.members || []).filter(x => x.user_id !== m.sender && Date.parse(x.joined_at) <= Date.parse(m.created_at));
  const seen = readers(m);
  return others.length > 0 && others.every(x => seen.includes(x.user_id));
};
const unread = id => msgs.filter(m => partner(m) === id && m.sender !== me && !hidden.has(m.id) && m.type !== 'system'
  && (m.group_id ? m.id > myRead(id) : !m.read_at)).length;

async function markGroup() {
  const gid = other;
  if (!groups.has(gid) || document.visibilityState !== 'visible') return;
  const last = Math.max(0, ...msgs.filter(m => m.group_id === gid).map(m => m.id));
  if (last <= myRead(gid)) return;
  if (!reads.has(gid)) reads.set(gid, new Map());
  reads.get(gid).set(me, last);
  const { error } = await db.rpc('mark_group_read', { gid, last });
  if (error) reads.get(gid).delete(me);
}
const readBefore = markRead;
markRead = async () => { await readBefore(); await markGroup(); };
document.addEventListener('visibilitychange', markGroup);

let readTimer;
function setRead(r) {
  if (!r?.group_id) return;
  if (!reads.has(r.group_id)) reads.set(r.group_id, new Map());
  reads.get(r.group_id).set(r.user_id, Math.max(r.last_read_id, reads.get(r.group_id).get(r.user_id) || 0));
  clearTimeout(readTimer);
  readTimer = setTimeout(redraw, 200);
}

const notifyBefore = notify;
notify = async m => { if (m.type !== 'system') await notifyBefore(m); };

/* ---------- Gelembung: sistem, dokumen, centang ---------- */
async function download_(m) {
  const { data } = await db.storage.from('media').createSignedUrl(m.body, 600, { download: m.file_name || 'dokumen' });
  if (!data) return toast('File tidak bisa diunduh.');
  Object.assign(document.createElement('a'), { href: data.signedUrl }).click();
}
const bubbleLast = bubble;
bubble = m => {
  if (hidden.has(m.id)) return;
  bubbleLast(m);
  const d = $('log').lastChild;
  if (m.type === 'system') d.classList.add('sys'), d.classList.remove('me'), d.querySelector('span:not(.who)').textContent = label(m);
  if (m.type === 'file' && !m.deleted_at) {
    const b = btn('', () => download_(m), 'doc');
    b.innerHTML = '<svg class="i"><use href="#i-clip"/></svg>';
    b.append(el('span', '', m.file_name || 'Dokumen'));
    d.querySelector('span:not(.who,.quote)').replaceWith(b);
  }
  if (m.group_id && m.sender === me && m.type !== 'system') d.querySelector('small').insertAdjacentHTML('beforeend', tickSvg(allRead(m)));
  $('log').scrollTop = $('log').scrollHeight;
};
const optionsBefore = options;
options = m => {
  if (m.type === 'system') return menu([['Hapus untuk saya', async () => {
    const { error } = await db.from('hidden_messages').insert({ message_id: m.id });
    if (error) return toast(error.message);
    hidden.add(m.id);
    redraw();
  }]]);
  optionsBefore(m);
  if (m.group_id && m.sender === me && !m.deleted_at) $('mdlg').firstChild.append(btn('Dibaca oleh', () => {
    const list = readers(m).map(u => el('p', '', names[u] || '?'));
    modal(el('b', '', 'Dibaca oleh'), ...(list.length ? list : [el('p', '', 'Belum ada.')]));
  }));
};

/* ---------- Sematkan dan arsipkan ---------- */
const prefs = new Map();
let showArchived = false;
async function setPref(chat, change) {
  const next = { pinned: false, archived: false, ...prefs.get(chat), ...change, chat, owner: me };
  const { error } = await db.from('chat_prefs').upsert(next);
  if (error) return toast(error.message);
  prefs.set(chat, next);
  renderList();
}
const listBefore = renderList;
renderList = () => {
  listBefore();
  const rows = [...$('list').children].filter(r => r.dataset.chat);
  if (!rows.length) return;
  const normal = [], archived = [];
  rows.forEach(r => {
    const id = r.dataset.chat, p = prefs.get(id) || {}, n = unread(id);
    if (p.pinned) r.append(el('span', 'pin', 'Disematkan'));
    if (n) r.append(el('span', 'badge', n > 99 ? '99+' : String(n)));
    hold(r, () => menu([
      [isMuted(id) ? 'Bunyikan notifikasi' : 'Bisukan notifikasi', () => muteMenu(id)],
      [p.pinned ? 'Lepas sematan' : 'Sematkan chat', () => setPref(id, { pinned: !p.pinned })],
      [p.archived ? 'Keluarkan dari arsip' : 'Arsipkan chat', () => setPref(id, { archived: !p.archived, pinned: false })]
    ]));
    (p.archived ? archived : normal).push(r);
  });
  normal.sort((a, b) => !!prefs.get(b.dataset.chat)?.pinned - !!prefs.get(a.dataset.chat)?.pinned);
  const toggle = archived.length ? [btn(`${showArchived ? 'Sembunyikan' : 'Lihat'} arsip (${archived.length})`, () => { showArchived = !showArchived; renderList(); }, 'row')] : [];
  $('list').replaceChildren(...normal, ...toggle, ...(showArchived ? archived : []));
};

/* ---------- Cari pesan ---------- */
const lens = '<svg class="i" viewBox="0 0 24 24"><path d="M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M16 16l5 5"/></svg>';
function jump(m) {
  $('mdlg').close();
  open(partner(m));
  muatSampai(m.id);
  const d = $('log').querySelector(`[data-id="${m.id}"]`);
  if (!d) return modal(el('b', '', 'Pesan lama'), el('p', '', m.file_name || m.body)); // di luar 500 pesan yang dimuat
  d.scrollIntoView({ block: 'center' });
  d.classList.add('found');
  setTimeout(() => d.classList.remove('found'), 2500);
}
function search(chat) {
  const input = Object.assign(el('input'), { placeholder: chat ? 'Cari di chat ini' : 'Cari di semua chat', maxLength: 100 });
  const out = el('div');
  out.style.cssText = 'display:flex;flex-direction:column;gap:6px';
  let timer, turn = 0;
  input.oninput = () => {
    clearTimeout(timer);
    const mine_ = ++turn;
    timer = setTimeout(async () => {
      const q = input.value.trim().replace(/[\\%_]/g, '\\$&');
      if (q.length < 2) return out.replaceChildren();
      const find = column => {
        let r = db.from('messages').select().in('type', column === 'body' ? ['text'] : ['file']).is('deleted_at', null).ilike(column, `%${q}%`);
        if (chat) r = groups.has(chat) ? r.eq('group_id', chat) : r.is('group_id', null).or(`sender.eq.${chat},receiver.eq.${chat}`);
        return r.order('id', { ascending: false }).limit(30);
      };
      const res = await Promise.all([find('body'), find('file_name')]);
      if (mine_ !== turn) return;
      if (res.some(r => r.error)) return toast('Pencarian gagal.');
      const found = res.flatMap(r => r.data).filter(m => !hidden.has(m.id)).sort((a, b) => b.id - a.id);
      await loadNames(found.flatMap(m => [partner(m), m.sender]));
      out.replaceChildren(...(found.length ? found.map(m => {
        const b = btn('', () => jump(m), 'hit');
        b.append(el('small', '', `${names[partner(m)] || '?'}, ${new Date(m.created_at).toLocaleDateString('id')}`), el('span', '', m.file_name || m.body.slice(0, 80)));
        return b;
      }) : [el('p', '', 'Tidak ditemukan.')]));
    }, 300);
  };
  modal(el('b', '', 'Cari pesan'), input, out);
}
for (const [before, id, chat] of [['prof', 'findall', () => null], ['save', 'findchat', () => other]]) {
  const b = btn('', () => search(chat()));
  b.id = id;
  b.setAttribute('aria-label', 'Cari pesan');
  b.innerHTML = lens;
  $(before).before(b);
}

/* ---------- Muat data ---------- */
db.auth.getSession().then(async ({ data: { session } }) => {
  if (!session) return;
  me = session.user.id;
  await db.realtime.setAuth(session.access_token);
  const load = async () => {
    const [p, r] = await Promise.all([db.from('chat_prefs').select(), db.from('group_reads').select()]);
    (p.data || []).forEach(x => prefs.set(x.chat, x));
    (r.data || []).forEach(setRead);
    renderList();
    markGroup();
  };
  db.channel('dibaca')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'group_reads' }, x => setRead(x.new))
    .subscribe(s => { if (s === 'SUBSCRIBED') load(); });
  await load();
});
