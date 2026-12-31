const $ = id => document.getElementById(id);
// Di APK, sesi login dipegang Flutter (window.ObrolSesi dari shim); di browser biasa tetap seperti semula.
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, window.ObrolSesi ? { auth: window.ObrolSesi } : undefined);
let peer = new Peer(); // bisa dibuat ulang oleh perbaikan.js
let me, other, msgs = [], names = {}, call, stream, recorder, waiting;

const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || '', textContent: text || '' });
const page = id => ['auth','verify','home','room'].forEach(p => $(p).hidden = p !== id);
const partner = m => m.group_id || (m.sender === me ? m.receiver : m.sender);
const groups = new Map(); // diisi grup.js
const contactOf = m => { try { return JSON.parse(m.body) || {}; } catch { return {}; } };
const label = m => ({ image: 'Foto', video: 'Video', audio: 'Pesan suara', call: 'Panggilan', sticker: 'Stiker', file: 'Dokumen: ' + m.file_name, location: 'Lokasi', contact: 'Kontak: ' + (contactOf(m).name || ''), system: (m.sender === me ? 'Kamu' : names[m.sender] || 'Seseorang') + ' ' + m.body }[m.type] || m.body);
const ikon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const isiIkon = (node, name, text = '') => { node.innerHTML = ikon(name); if (text) node.append(text); return node; };
function toast(text, bad = true) {
  const t = el('div', 'toast' + (bad ? ' bad' : ''), text);
  [...$('toasts').children].forEach(x => x.textContent === text && x.remove()); // pesan sama tidak menumpuk
  t.onclick = () => t.remove();
  $('toasts').append(t);
  setTimeout(() => t.remove(), bad ? 3000 : 1800);
}
const face = (color, d) => `<svg class="st" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="${color}"/><path d="${d}" fill="none" stroke="#222" stroke-width="4" stroke-linecap="round"/></svg>`;
const STICKERS = {
  senang: face('#ffcb3d', 'M20 22v5M44 22v5M18 38q14 18 28 0'),
  sedih: face('#7cc4ff', 'M20 22v5M44 22v5M20 48q12-14 24 0'),
  marah: face('#ff7a6b', 'M16 18l11 6M48 18l-11 6M21 47q11-9 22 0'),
  kaget: face('#c9a7ff', 'M20 21v5M44 21v5M32 38a7 7 0 1 0 .1 0'),
  kedip: face('#8fe39b', 'M16 25h10M43 22v6M19 40q13 14 26 0'),
  tidur: face('#ffb4d2', 'M15 26h11M38 26h11M27 45h10')
};

let pending;
function verifyPage(email) {
  pending = email;
  $('vmail').textContent = 'Email dikirim ke ' + email + '. Masukkan kodenya atau klik tautan di email.';
  page('verify');
}
async function auth(signup) {
  const email = $('email').value.trim(), password = $('pass').value;
  const username = $('user').value.trim().toLowerCase();
  if (!email || !password) return toast('Isi email dan kata sandi.');
  if (signup && !/^[a-z0-9_]{3,20}$/.test(username)) return toast('Username 3-20 huruf, angka, atau _.');
  const { data, error } = signup
    ? await db.auth.signUp({ email, password, options: { data: { username }, emailRedirectTo: location.origin + location.pathname } })
    : await db.auth.signInWithPassword({ email, password });
  if (error) {
    if (/not confirmed/i.test(error.message)) return verifyPage(email);
    return toast(/database error/i.test(error.message) ? 'Username sudah dipakai.' : error.message);
  }
  if (!data.session) return verifyPage(email);
  location.reload();
}
$('confirm').onclick = async () => {
  const { error } = await db.auth.verifyOtp({ email: pending, token: $('code').value.trim(), type: 'signup' });
  if (error) return toast('Kode salah atau kedaluwarsa.');
  location.reload();
};
$('resend').onclick = async () => {
  const { error } = await db.auth.resend({ type: 'signup', email: pending, options: { emailRedirectTo: location.origin + location.pathname } });
  toast(error ? error.message : 'Email dikirim ulang.', !!error);
};
$('cancel').onclick = () => page('auth');
$('login').onclick = () => auth(false);
$('signup').onclick = () => auth(true);
$('logout').onclick = async () => { await db.auth.signOut(); location.reload(); };

async function loadNames(ids) {
  const missing = [...new Set(ids)].filter(i => !names[i]);
  if (!missing.length) return;
  const { data } = await db.from('profiles').select().in('id', missing);
  (data || []).forEach(p => names[p.id] = p.username);
}
function renderList() {
  const last = new Map();
  msgs.forEach(m => last.set(partner(m), m));
  const rows = [...last].sort((a, b) => b[1].id - a[1].id).map(([id, m]) => {
    const row = el('button', 'row'), info = el('div');
    info.append(el('b', '', names[id]), el('small', '', label(m)));
    row.append(Object.assign(el('span', 'ava', (names[id] || '?')[0].toUpperCase()), { style: `background:hsl(${[...id].reduce((n, c) => n + c.charCodeAt(0), 0) * 47 % 360} 55% 42%)` }), info);
    row.onclick = () => open(id);
    return row;
  });
  $('list').replaceChildren(...(rows.length ? rows : [el('p', 'row', 'Belum ada chat. Tekan tombol chat untuk mulai.')]));
}
const tickSvg = read => `<svg class="tick${read ? ' read' : ''}" viewBox="0 0 20 14" role="img" aria-label="${read ? 'Dibaca' : 'Terkirim'}"><path d="${read ? 'M1 7l4 4 7-9M9 10l1 1 8-9' : 'M5 7l4 4 7-9'}"/></svg>`;
async function markRead() {
  if (!other || document.visibilityState !== 'visible') return;
  if (!msgs.some(m => m.sender === other && m.receiver === me && !m.read_at)) return;
  const { data } = await db.from('messages').update({ read_at: new Date().toISOString() }).eq('sender', other).eq('receiver', me).is('read_at', null).select();
  (data || []).forEach(updated);
}
function updated(m) {
  const old = msgs.find(x => x.id === m.id);
  if (!old) return;
  old.read_at = m.read_at;
  const t = document.querySelector(`[data-id="${m.id}"] .tick`);
  if (t && m.read_at) t.outerHTML = tickSvg(true);
}
document.addEventListener('visibilitychange', markRead);

async function notify(m) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const chat = partner(m);
  if (document.visibilityState === 'visible' && other === chat) return;
  const reg = await navigator.serviceWorker.ready;
  reg.showNotification(names[chat] || 'Obrol', { body: (m.group_id ? (names[m.sender] || '') + ': ' : '') + label(m), tag: chat, renotify: true });
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
$('perm').onclick = async () => {
  const notif = 'Notification' in window && await Notification.requestPermission() === 'granted';
  let media = false;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    s.getTracks().forEach(t => t.stop());
    media = true;
  } catch {}
  if (notif && media) { toast('Semua izin aktif.', false); $('perm').hidden = true; }
  else toast('Ada izin yang ditolak. Cek pengaturan situs di browser.');
};

function bubble(m) {
  const d = el('div', 'msg' + (m.sender === me ? ' me' : '') + (m.type === 'sticker' ? ' stk' : ''));
  if (['image','video','audio'].includes(m.type)) {
    const media = el(m.type === 'image' ? 'img' : m.type);
    media.controls = true;
    if (m.type === 'image') { media.loading = 'lazy'; media.decoding = 'async'; } else media.preload = 'none';
    db.storage.from('media').createSignedUrl(m.body, 3600).then(r => { if (r.data) media.src = r.data.signedUrl; });
    d.append(media);
  } else {
    const span = el('span', '', m.type === 'call' ? 'Panggilan' : m.body);
    if (m.type === 'sticker' && Object.hasOwn(STICKERS, m.body)) span.innerHTML = STICKERS[m.body];
    d.append(span);
  }
  d.append(el('small', '', new Date(m.created_at).toLocaleTimeString('id', { hour: '2-digit', minute: '2-digit' })));
  d.dataset.id = m.id;
  if (m.sender === me) d.lastChild.insertAdjacentHTML('beforeend', tickSvg(!!m.read_at));
  $('log').append(d);
  if (!sekaligus) $('log').scrollTop = $('log').scrollHeight;
}
// Chat panjang: gambar pesan terbaru dulu, pesan lama menyusul saat digeser ke atas.
const PER_HALAMAN = 40;
let batas = PER_HALAMAN, sekaligus = false, adaLama = false;
function gambarChat(id) {
  const semua = msgs.filter(m => partner(m) === id);
  adaLama = semua.length > batas;
  $('log').replaceChildren();
  sekaligus = true;
  try { semua.slice(-batas).forEach(bubble); } finally { sekaligus = false; }
  if (adaLama) {
    const lama = el('button', 'lama', 'Lihat pesan lama');
    lama.type = 'button';
    lama.style.cssText = 'align-self:center;flex:none';
    lama.onclick = muatLama;
    $('log').prepend(lama);
  }
}
function muatLama() {
  if (!adaLama || !other) return;
  const log = $('log'), dariBawah = log.scrollHeight - log.scrollTop;
  batas += PER_HALAMAN;
  gambarChat(other);
  log.scrollTop = log.scrollHeight - dariBawah;
}
// untuk loncat ke pesan lama (cari pesan, ketuk kutipan)
function muatSampai(id) {
  const semua = msgs.filter(m => partner(m) === other), i = semua.findIndex(m => String(m.id) === String(id));
  if (i < 0 || semua.length - i <= batas) return;
  batas = semua.length - i + 5;
  gambarChat(other);
}
$('log').addEventListener('scroll', () => { if ($('log').scrollTop < 60 && adaLama) muatLama(); }, { passive: true });
function open(id) {
  other = id;
  $('peername').textContent = names[id];
  page('room');
  batas = PER_HALAMAN;
  gambarChat(id);
  $('log').scrollTop = $('log').scrollHeight;
  markRead();
}
$('back').onclick = () => { other = null; renderList(); page('home'); };
$('new').onclick = () => { $('friend').value = ''; $('dlg').returnValue = ''; $('dlg').showModal(); };
$('dlg').onclose = async () => {
  const username = $('friend').value.trim().toLowerCase();
  if ($('dlg').returnValue !== 'ok' || !username) return;
  const { data } = await db.from('profiles').select().eq('username', username).maybeSingle();
  if (!data || data.id === me) return toast('Username tidak ditemukan.');
  names[data.id] = data.username;
  open(data.id);
};

async function receive(m) {
  if (msgs.some(x => x.id === m.id)) return;
  msgs.push(m);
  await loadNames([partner(m), m.sender]);
  if (partner(m) === other) bubble(m);
  renderList();
  if (m.receiver === me || (m.group_id && m.sender !== me)) { markRead(); if (Date.now() - new Date(m.created_at) < 60000) notify(m); }
  if (m.type === 'call' && m.receiver === me && !call) ring(m);
}
async function send(type, body, to = other) {
  const { data, error } = await db.from('messages').insert({ receiver: to, type, body }).select().single();
  if (error) return toast('Gagal mengirim: ' + error.message);
  receive(data);
}
async function upload(blob) {
  const to = other, kind = blob.type.split('/')[0];
  const type = ['image','video','audio'].includes(kind) ? kind : 'file';
  if (blob.size > 25 * 1024 * 1024) return toast('Ukuran file lebih dari 25 MB.');
  const path = `${me}/${to}/${crypto.randomUUID()}`;
  const { error } = await db.storage.from('media').upload(path, blob, { contentType: blob.type || 'application/octet-stream' });
  if (error) return toast('Gagal mengunggah: ' + error.message);
  send(type, path, to, type === 'file' ? { file_name: blob.name.slice(0, 200) } : undefined);
}
function resizeComposer() {
  const input = $('text');
  input.style.height = '42px';
  input.style.height = Math.min(input.scrollHeight, 144) + 'px';
}
$('text').addEventListener('input', resizeComposer);
$('text').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $('bar').requestSubmit();
  }
});
$('bar').onsubmit = e => {
  e.preventDefault();
  const text = $('text').value.trim();
  $('text').value = '';
  resizeComposer();
  if (text) send('text', text);
};
$('file').onchange = e => { if (e.target.files[0]) upload(e.target.files[0]); e.target.value = ''; };
Object.entries(STICKERS).forEach(([name, svg]) => {
  const b = el('button');
  b.innerHTML = svg;
  b.setAttribute('aria-label', 'Stiker ' + name);
  b.onclick = () => { send('sticker', name); $('stickers').hidden = true; };
  $('stickers').append(b);
});
$('stk').onclick = () => $('stickers').hidden = !$('stickers').hidden;

const getMedia = video => navigator.mediaDevices.getUserMedia({ audio: true, video });
$('rec').onclick = async () => {
  if (recorder) return recorder.stop();
  try {
    const s = await getMedia(false), chunks = [];
    recorder = new MediaRecorder(s);
    recorder.ondataavailable = e => chunks.push(e.data);
    recorder.onstop = () => {
      s.getTracks().forEach(t => t.stop());
      upload(new Blob(chunks, { type: recorder.mimeType }));
      recorder = null;
      $('rec').classList.remove('rec');
    };
    recorder.start();
    $('rec').classList.add('rec');
  } catch { toast('Izinkan akses mikrofon.'); }
};

// Panggilan: penelepon mengirim ID Peer-nya lewat tabel messages (dilindungi RLS),
// lalu penerima yang mengangkat menghubungi ID tersebut.
function screen(text, video, incoming) {
  $('call').hidden = false;
  $('status').textContent = text;
  $('answer').hidden = !incoming;
  $('local').hidden = !video;
}
function bind(c) {
  call = c;
  c.on('stream', s => { $('remote').srcObject = s; $('status').textContent = 'Tersambung'; });
  c.on('close', hangup);
}
function hangup() {
  const c = call;
  call = waiting = null;
  if (c && c.close) c.close();
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = $('local').srcObject = $('remote').srcObject = null;
  $('call').hidden = true;
}
async function start(video) {
  if (call) return;
  if (!peer.id) return toast('Sambungan panggilan belum siap, coba lagi.');
  try {
    stream = $('local').srcObject = await getMedia(video);
    call = waiting = { to: other };
    screen('Memanggil ' + names[other] + '…', video, false);
    send('call', JSON.stringify({ peer: peer.id, video }));
  } catch { toast('Izinkan akses mikrofon/kamera.'); }
}
peer.on('call', c => {
  if (c.metadata?.group || c.metadata?.ulang) return; // ditangani panggilan-grup.js
  if (!waiting) return c.close();
  waiting = null;
  c.answer(stream);
  bind(c);
});
function ring(m) {
  if (Date.now() - new Date(m.created_at) > 45000) return;
  const offer = JSON.parse(m.body), token = call = {};
  screen((offer.video ? 'Video call dari ' : 'Panggilan dari ') + names[m.sender], false, true);
  $('answer').onclick = async () => {
    try {
      const s = await getMedia(offer.video);
      if (call !== token) return s.getTracks().forEach(t => t.stop());
      stream = $('local').srcObject = s;
      screen('Menghubungkan…', offer.video, false);
      bind(peer.call(offer.peer, s));
    } catch { toast('Izinkan akses mikrofon/kamera.'); hangup(); }
  };
}
$('end').onclick = hangup;
$('voice').onclick = () => start(false);
$('video').onclick = () => start(true);

(async () => {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return;
  me = session.user.id;
  $('myname').textContent = 'Obrol @' + session.user.user_metadata.username;
  page('home');
  const rt = el('span', 'rt-state', 'Menghubungkan…');
  rt.id = 'rtstate';
  rt.setAttribute('role', 'status');
  $('myname').after(rt);
  db.channel('inbox')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, p => receive(p.new))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, p => updated(p.new))
    .subscribe(state => {
      const node = $('rtstate');
      if (!node) return;
      const labels = { SUBSCRIBED: 'Realtime aktif', CHANNEL_ERROR: 'Realtime terputus', TIMED_OUT: 'Menghubungkan ulang…', CLOSED: 'Realtime tertutup' };
      node.textContent = labels[state] || 'Menghubungkan…';
      node.dataset.state = state;
    });
  const { data } = await db.from('messages').select().order('id', { ascending: false }).limit(500);
  const old = (data || []).reverse();
  await loadNames(old.flatMap(m => [partner(m), m.sender]));
  msgs = [...old, ...msgs.filter(m => !old.some(o => o.id === m.id))];
  renderList();
  markRead();
})();
