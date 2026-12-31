// Tag @nama, bisukan, kirim lokasi dan kontak, tampilan, terakhir dilihat
document.head.insertAdjacentHTML('beforeend', `<style>
.tag{color:#027eb5;font-weight:600}.row .badge.quiet{background:#8696a0}
#tags{display:flex;gap:6px;overflow-x:auto;padding:6px 8px;background:var(--soft)}#tags button{flex:none;background:var(--card)}
.share{background:var(--soft);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px;text-decoration:none;color:inherit}
.share a{color:#027eb5}.pick{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}.pick button.on{outline:3px solid #00a884}
</style>`);

/* ---------- Tag @nama ---------- */
const userOf = id => profs[id]?.username;
const mentionsMe = m => !!m.group_id && m.type === 'text' && !!userOf(me) && new RegExp(`(^|\\s)@${userOf(me)}(?![a-z0-9_])`, 'i').test(m.body);
$('bar').insertAdjacentHTML('beforebegin', '<div id="tags" hidden></div>');
function suggest() {
  const input = $('text'), found = groups.has(other) && input.value.slice(0, input.selectionStart).match(/(^|\s)@([a-z0-9_]*)$/i);
  const list = found ? groups.get(other).members.map(x => x.user_id).filter(u => u !== me && userOf(u)?.startsWith(found[2].toLowerCase())).slice(0, 8) : [];
  $('tags').hidden = !list.length;
  $('tags').replaceChildren(...list.map(u => btn('@' + userOf(u), () => {
    const end = input.selectionStart, start = end - found[2].length;
    input.value = input.value.slice(0, start) + userOf(u) + ' ' + input.value.slice(end);
    $('tags').hidden = true;
    input.focus();
  })));
}
$('text').addEventListener('input', suggest);
$('bar').addEventListener('submit', () => $('tags').hidden = true);
function highlight(span, members) {
  const users = new Set(members.map(x => userOf(x.user_id)));
  span.replaceChildren(...span.textContent.split(/(@[a-z0-9_]{3,20})/i).map(part =>
    part[0] === '@' && users.has(part.slice(1).toLowerCase()) ? el('span', 'tag', part) : part));
}

/* ---------- Bisukan ---------- */
const isMuted = id => Date.parse(prefs.get(id)?.muted_until || 0) > Date.now();
function silenced(m) { return isMuted(partner(m)) && !mentionsMe(m); }
function muteMenu(id) {
  if (isMuted(id)) return setPref(id, { muted_until: null });
  const until = hours => new Date(Date.now() + hours * 36e5).toISOString();
  menu([['Bisukan 8 jam', () => setPref(id, { muted_until: until(8) })], ['Bisukan 1 minggu', () => setPref(id, { muted_until: until(168) })],
    ['Bisukan selalu', () => setPref(id, { muted_until: '9999-01-01T00:00:00Z' })]]);
}
const notifyExtra = notify;
notify = async m => { if (m.type === 'call' || !silenced(m)) await notifyExtra(m); };
const listExtra = renderList;
renderList = () => {
  listExtra();
  $('list').querySelectorAll('[data-chat]').forEach(r => {
    if (!isMuted(r.dataset.chat)) return;
    r.querySelector('.badge')?.classList.add('quiet');
    r.append(el('span', 'pin', 'Senyap'));
  });
};
const muteButton = () => {
  const id = other;
  if ($('mdlg').open) $('mdlg').firstChild.lastElementChild.before(btn(isMuted(id) ? 'Bunyikan notifikasi' : 'Bisukan notifikasi', () => { $('mdlg').close(); muteMenu(id); }));
};
const infoBefore = $('peername').onclick;
$('peername').onclick = async () => { await infoBefore(); muteButton(); };

/* ---------- Lokasi dan kontak ---------- */
const coords = /^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/;
function sendLocation() {
  const to = other;
  if (!navigator.geolocation) return toast('HP ini tidak mendukung lokasi.');
  toast('Mengambil lokasi…', false);
  navigator.geolocation.getCurrentPosition(p => {
    const body = `${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`;
    modal(el('b', '', 'Kirim lokasi ke ' + names[to] + '?'), el('p', '', body), btn('Kirim', () => { $('mdlg').close(); send('location', body, to); }, 'go'));
  }, () => toast('Izinkan akses lokasi.'), { enableHighAccuracy: true, timeout: 15000 });
}
async function sendContact() {
  const to = other;
  const ids = [...new Set([...saved.keys(), ...msgs.filter(m => !m.group_id).map(partner), ...[...groups.values()].flatMap(g => g.members.map(x => x.user_id))])].filter(id => id !== to && id !== me);
  await loadNames(ids);
  if (!ids.length) return toast('Belum ada kontak untuk dibagikan.');
  menu(ids.map(id => [names[id] || userOf(id), () => send('contact', JSON.stringify({ username: userOf(id), name: names[id], phone: saved.get(id)?.phone || '' }), to)]));
}
$('file').parentElement.addEventListener('click', e => {
  if (e.target === $('file')) return;
  e.preventDefault();
  menu([['Foto, video, atau dokumen', () => $('file').click()], ['Lokasi saya', sendLocation], ['Kontak', sendContact]]);
});
async function openContact(username) {
  const { data } = await db.from('profiles').select().eq('username', username).maybeSingle();
  if (!data || data.id === me) return toast(data ? 'Itu akunmu sendiri.' : 'Akun tidak ditemukan.');
  await loadNames([data.id]);
  open(data.id);
}
const bubbleExtra = bubble;
bubble = m => {
  if (hidden.has(m.id)) return;
  bubbleExtra(m);
  const d = $('log').lastChild, span = d.querySelector('span:not(.who,.quote)');
  if (m.type === 'text' && m.group_id && !m.deleted_at) highlight(span, groups.get(m.group_id)?.members || []);
  if (m.type === 'location' && coords.test(m.body)) {
    const a = Object.assign(el('a', 'share'), { href: 'https://www.google.com/maps?q=' + m.body, target: '_blank', rel: 'noopener' });
    a.append(el('b', '', 'Lokasi'), el('small', '', m.body), el('u', '', 'Buka di peta'));
    span.replaceWith(a);
  }
  if (m.type === 'contact') {
    const c = contactOf(m), box = el('div', 'share');
    box.append(el('b', '', c.name || c.username || 'Kontak'), el('span', '', '@' + (c.username || '?') + (c.phone ? ' · ' + c.phone : '')), btn('Kirim pesan', () => openContact(c.username), 'go'));
    span.replaceWith(box);
  }
  $('log').scrollTop = $('log').scrollHeight;
};

/* ---------- Tampilan (disimpan di HP ini) ---------- */
const look = { theme: 'auto', color: 'hijau', wall: 'titik', size: 16, photo: '' };
try { Object.assign(look, JSON.parse(localStorage.getItem('look'))); } catch {}
const COLORS = { hijau: ['#006d5b', '#00a884', '#d9fdd3', '#005c4b'], biru: ['#1d6fa5', '#2a9ddb', '#dcefff', '#1f4e73'], ungu: ['#5b3fa0', '#8a63d2', '#ece3ff', '#4a367c'], merah: ['#a8325a', '#d9487a', '#ffe0ea', '#7a2845'] };
const WALLS = { titik: 'radial-gradient(#8884 1px,transparent 1.5px) 0 0/18px 18px', polos: 'none', garis: 'repeating-linear-gradient(45deg,#8882 0 2px,transparent 2px 14px)', senja: 'linear-gradient(160deg,#ffb26b55,#8a63d255)', laut: 'linear-gradient(160deg,#2a9ddb55,#00a88455)' };
const LIGHT = '--bg:#fff;--chat:#efe7dd;--ink:#111b21;--card:#fff;--soft:#f0f2f5;color-scheme:light';
const DARK = '--bg:#111b21;--chat:#0b141a;--ink:#e9edef;--card:#202c33;--soft:#2a3942;color-scheme:dark';
const sheet = el('style');
document.head.append(sheet);
function applyLook() {
  const [a, b, mine, mineDark] = COLORS[look.color] || COLORS.hijau;
  const dark = look.theme === 'dark' || (look.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const wall = look.photo.startsWith('data:image/') ? `url("${look.photo}") center/cover` : WALLS[look.wall] || WALLS.titik;
  sheet.textContent = `html:root{${dark ? DARK : LIGHT};--bar:${dark ? '#1f2c34' : a};--me:${dark ? mineDark : mine}}
header{background:linear-gradient(120deg,${a},${b})}.go,.row .badge{background:${b}}.logo{background:${b}}
body #log{background:${wall},var(--chat)}.msg{font-size:${Number(look.size) || 16}px}`;
}
function setLook(change) {
  Object.assign(look, change);
  try { localStorage.setItem('look', JSON.stringify(look)); } catch { toast('Foto terlalu besar untuk disimpan.'); }
  applyLook();
  lookMenu();
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);
function lookMenu() {
  const group = (title, key, options) => {
    const d = el('div', 'pick');
    d.append(...options.map(([value, text]) => btn(text, () => setLook({ [key]: value, ...(key === 'wall' && { photo: '' }) }), look[key] === value && !(key === 'wall' && look.photo) ? 'on' : '')));
    return [el('small', '', title), d];
  };
  const file = el('label', 'file', 'Wallpaper dari foto');
  const input = Object.assign(el('input'), { type: 'file', accept: 'image/*', hidden: true });
  file.append(input);
  input.onchange = async () => {
    if (!input.files[0]) return;
    const small = await shrink(input.files[0], 1000), reader = new FileReader();
    reader.onload = () => setLook({ photo: reader.result });
    reader.readAsDataURL(small);
  };
  modal(el('b', '', 'Tampilan'), ...group('Tema', 'theme', [['auto', 'Ikut HP'], ['light', 'Terang'], ['dark', 'Gelap']]),
    ...group('Warna', 'color', [['hijau', 'Hijau'], ['biru', 'Biru'], ['ungu', 'Ungu'], ['merah', 'Merah']]),
    ...group('Wallpaper', 'wall', [['titik', 'Titik'], ['polos', 'Polos'], ['garis', 'Garis'], ['senja', 'Senja'], ['laut', 'Laut']]), file,
    ...group('Ukuran huruf', 'size', [[14, 'Kecil'], [16, 'Sedang'], [19, 'Besar']]));
}
applyLook();
const settings = $('pdlg').querySelector('form');
settings.lastElementChild.before(btn('Tampilan', lookMenu));

/* ---------- Terakhir dilihat ---------- */
const seen = new Map();
function seenText(id) {
  const at = seen.get(id);
  if (!at || hideSeen) return '';
  const d = new Date(at), today = d.toDateString() === new Date().toDateString();
  return 'terakhir dilihat ' + (today ? 'pukul ' : d.toLocaleDateString('id', { day: 'numeric', month: 'short' }) + ', ') + d.toLocaleTimeString('id', { hour: '2-digit', minute: '2-digit' });
}
async function loadSeen(id) {
  const { data } = await db.from('last_seen').select().eq('user_id', id).maybeSingle();
  data ? seen.set(id, data.seen_at) : seen.delete(id);
  if (other === id) status();
}
const openSeen = open;
open = id => { openSeen(id); $('tags').hidden = true; if (!groups.has(id)) loadSeen(id); };
const seenRow = el('label', 'opt'), seenBox = Object.assign(el('input'), { type: 'checkbox', checked: true });
seenRow.append(el('span', '', 'Tampilkan online & terakhir dilihat'), seenBox);
settings.lastElementChild.before(seenRow);
seenBox.onchange = async () => {
  const { error } = await db.rpc('touch_seen', { show: seenBox.checked });
  if (error) { seenBox.checked = !seenBox.checked; return toast(error.message); }
  hideSeen = !seenBox.checked;
  shareOnline();
  status();
};
db.auth.getSession().then(async ({ data: { session } }) => {
  if (!session) return;
  me = session.user.id;
  const { data } = await db.from('last_seen').select().eq('user_id', me).maybeSingle();
  hideSeen = data?.visible === false;
  seenBox.checked = !hideSeen;
  shareOnline();
  const touch = () => db.rpc('touch_seen').then(() => {});
  touch();
  setInterval(() => { if (document.visibilityState === 'visible') { touch(); if (other && !groups.has(other)) loadSeen(other); } }, 60000);
  document.addEventListener('visibilitychange', touch);
});
