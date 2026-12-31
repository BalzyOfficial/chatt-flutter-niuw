document.head.insertAdjacentHTML('beforeend', `<style>.quote{display:block;border-left:4px solid #00a884;padding:2px 8px;margin-bottom:4px;opacity:.75;font-size:13px}.react{display:flex;gap:2px}.react .st,#mdlg .rx .st{width:20px;height:20px}#mdlg .rx{display:flex}#mdlg .rx .st{width:32px;height:32px}#mdlg .rx button{padding:4px;background:none}#sub{display:block;font-size:12px;font-weight:400;opacity:.85}#replybar{padding:6px 12px;background:var(--soft);font-size:13px}</style>`);
$('bar').insertAdjacentHTML('beforebegin', '<div id="replybar" hidden></div>');

// Balas pesan
let reply = null;
function setReply(m) {
  reply = m;
  $('replybar').hidden = !m;
  if (m) $('replybar').replaceChildren('Membalas: ' + label(m) + ' ', isiIkon(btn('', () => setReply(null), 'silang'), 'close'));
}
send = async (type, body, to = other, extra) => {
  const row_ = { [groups.has(to) ? 'group_id' : 'receiver']: to, type, body, ...extra };
  if (reply && partner(reply) === to && type !== 'call') { row_.reply_to = reply.id; setReply(null); }
  const { data, error } = await db.from('messages').insert(row_).select().single();
  if (error) return toast(error.code === '42501' ? 'Pesan tidak bisa dikirim ke pengguna ini.' : 'Gagal mengirim: ' + error.message);
  receive(data);
};

// Reaksi
async function react(m, name) {
  $('mdlg').close();
  const { error } = await db.rpc('react', { mid: m.id, emoji: name });
  if (error) toast(error.message);
}
const oldMenu = menu, oldOptions = options;
options = m => {
  oldOptions(m);
  if (m.deleted_at) return;
  const faces = el('div', 'rx');
  Object.entries(STICKERS).forEach(([name, svg]) => {
    const b = btn('', () => react(m, name));
    b.innerHTML = svg;
    b.setAttribute('aria-label', 'Reaksi ' + name);
    faces.append(b);
  });
  $('mdlg').firstChild.prepend(faces, btn('Balas', () => { $('mdlg').close(); setReply(m); }));
};
const b4Bubble = bubble, b4Updated = updated;
bubble = m => {
  if (hidden.has(m.id)) return;
  b4Bubble(m);
  const d = $('log').lastChild;
  const q = m.reply_to && !m.deleted_at && msgs.find(x => x.id === m.reply_to);
  if (q) d.prepend(el('span', 'quote', label(q)));
  const list = Object.values(m.reactions || {}).filter(n => Object.hasOwn(STICKERS, n));
  if (list.length) {
    const r = el('div', 'react');
    r.innerHTML = list.map(n => STICKERS[n]).join('');
    d.append(r);
  }
};
updated = m => {
  b4Updated(m);
  const old = msgs.find(x => x.id === m.id);
  if (!old || !m.reactions || JSON.stringify(old.reactions) === JSON.stringify(m.reactions)) return;
  old.reactions = m.reactions;
  redraw();
};

// Blokir
$('peername').onclick = async () => {
  const id = other;
  const { data } = await db.from('blocks').select().eq('blocked', id);
  const is = data?.length;
  modal(el('b', '', names[id]), el('p', '', profs[id]?.bio || 'Belum ada info.'), btn(is ? 'Buka blokir' : 'Blokir', async () => {
    const { error } = is ? await db.from('blocks').delete().eq('blocker', me).eq('blocked', id) : await db.from('blocks').insert({ blocked: id });
    $('mdlg').close();
    toast(error ? error.message : is ? 'Blokir dibuka.' : 'Pengguna diblokir.', !!error);
  }));
};

// Online dan sedang mengetik
let online = {}, pair, typingTimer, lastSent = 0;
const sub = el('small');
sub.id = 'sub';
const title = () => { $('peername').textContent = names[other] || ''; $('peername').append(sub); };
const status = () => sub.textContent = groups.has(other) ? groups.get(other).members.length + ' anggota' : online[other] && !hideSeen ? 'online' : seenText(other);
// online hanya dibagikan setelah pengaturan privasi dimuat (ekstra.js)
let presenceCh, hideSeen = null;
const shareOnline = () => { if (presenceCh && hideSeen !== null) hideSeen ? presenceCh.untrack() : presenceCh.track({}); };
const b4Open = open;
open = id => {
  setReply(null);
  b4Open(id);
  title();
  status();
  if (pair) db.removeChannel(pair);
  pair = db.channel(groups.has(id) ? 'grup:' + id : 'chat:' + [me, id].sort().join(':'), { config: { private: true } })
    .on('broadcast', { event: 'typing' }, ({ payload }) => {
      const group = groups.has(other);
      if (group ? payload.from === me : payload.from !== other) return;
      sub.textContent = (group ? (names[payload.from] || 'Seseorang') + ' ' : '') + 'sedang mengetik…';
      clearTimeout(typingTimer);
      typingTimer = setTimeout(status, 2500);
    }).subscribe();
};
$('text').addEventListener('input', () => {
  if (!pair || Date.now() - lastSent < 1500) return;
  lastSent = Date.now();
  pair.send({ type: 'broadcast', event: 'typing', payload: { from: me } });
});
db.auth.getSession().then(async ({ data: { session } }) => {
  if (!session) return;
  await db.realtime.setAuth(session.access_token);
  const ch = db.channel('online', { config: { private: true, presence: { key: session.user.id } } });
  ch.on('presence', { event: 'sync' }, () => { online = ch.presenceState(); status(); })
    .subscribe(s => { if (s === 'SUBSCRIBED') { presenceCh = ch; shareOnline(); } });
});
if (document.querySelector('link[rel=manifest]') === null) document.head.insertAdjacentHTML('beforeend', '<link rel="manifest" href="manifest.json"><meta name="theme-color" content="#008069">');
