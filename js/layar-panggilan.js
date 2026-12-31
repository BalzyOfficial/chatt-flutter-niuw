// Tampilan dan fitur panggilan ala WhatsApp (pribadi dan grup)
const P = {
  down: 'M5 9l7 7 7-7', flip: 'M4 8h11l-3-3M20 16H9l3 3', cam: 'M3 6h12v12H3zM15 10l6-3v10l-6-3z',
  mic: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4', mirror: 'M12 3v18M8 7l-5 10h5zM16 7l5 10h-5z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z'
};
const icon = n => `<svg class="i" viewBox="0 0 24 24"><path d="${P[n]}"/></svg>`;
document.head.insertAdjacentHTML('beforeend', `<style>
#call,#gcall{position:fixed;inset:0;max-width:640px;margin:auto;background:#0b141a;color:#e9edef;overflow:hidden}
#call.min,#gcall.min{display:none}
.ctop{position:absolute;z-index:2;left:0;right:0;top:env(safe-area-inset-top);text-align:center;padding:14px 56px;text-shadow:0 1px 4px #000}
.ctop b{display:block;font-size:22px}.ctop p{margin:4px 0 0!important;opacity:.85}
.mini{position:absolute;z-index:3;left:8px;top:calc(env(safe-area-inset-top) + 12px);background:none;color:#fff}
.cbar{position:absolute;z-index:2;left:0;right:0;bottom:env(safe-area-inset-bottom);display:flex;justify-content:center;gap:14px;padding:18px 8px 24px;background:#1f2c34d9;border-radius:28px 28px 0 0}
.cbar button{width:56px;height:56px;padding:0;border-radius:50%;background:#ffffff26;color:#fff;flex:none}
.cbar button.on{background:#fff;color:#111}.cbar .end{background:#e5484d}.cbar .go{background:#00a884}
.cbar .end .i{transform:rotate(135deg)}
#cava{position:absolute;top:28%;left:50%;transform:translateX(-50%)}#cava .ava{width:150px;height:150px;font-size:60px}
#call #remote,#call #local{position:absolute;object-fit:cover;margin:0}
#call #remote{inset:0;width:100%;height:100%}
#call #local{right:12px;bottom:130px;top:auto;width:28%;max-width:150px;aspect-ratio:3/4;border-radius:14px;z-index:1;cursor:pointer}
#call.video.live.swap #remote{inset:auto 12px 130px auto;width:28%;max-width:150px;height:auto;aspect-ratio:3/4;border-radius:14px;z-index:1;cursor:pointer}
#call.video.live.swap #local,#call.video:not(.live):not(.incoming) #local{inset:0;width:100%;max-width:none;height:100%;aspect-ratio:auto;border-radius:0;z-index:0}
#call.video.live #cava,#call.video:not(.live):not(.incoming) #cava{display:none}
#call.voice #remote,#call:not(.live) #remote{opacity:0;pointer-events:none}
video.mir{transform:scaleX(-1)}
#gcall .tile:only-child{grid-column:1/-1}
#gcall #ggrid{position:absolute;inset:calc(env(safe-area-inset-top) + 80px) 0 120px;width:auto}
#callbar{position:fixed;z-index:6;left:0;right:0;top:0;border-radius:0;background:#00a884;color:#fff;padding:calc(env(safe-area-inset-top) + 8px) 8px 8px}
</style>`);

// susun ulang layar panggilan; tombol lama (#answer, #end, #gjoin, #gend) tetap dipakai
const ctl = (id, name, title, cls = '') => {
  const b = $(id) || Object.assign(el('button'), { id });
  b.className = cls;
  b.innerHTML = icon(name);
  b.title = title;
  b.setAttribute('aria-label', title);
  return b;
};
const bar = (...nodes) => { const d = el('div', 'cbar'); d.append(...nodes); return d; };
const top_ = (title, status) => { const d = el('div', 'ctop'); d.append(title, status); return d; };
const tname = el('b'), gname = el('b'), cava = el('div'), callbar = el('button');
cava.id = 'cava';
callbar.id = 'callbar';
callbar.hidden = true;
document.body.append(callbar);
$('call').replaceChildren(ctl('cmin', 'down', 'Kecilkan', 'mini'), top_(tname, $('status')), cava, $('remote'), $('local'),
  bar(ctl('cflip', 'flip', 'Balik kamera'), ctl('ccam', 'cam', 'Kamera mati/hidup'), ctl('cmute', 'mic', 'Bisukan'),
    ctl('cmir', 'mirror', 'Cermin'), ctl('answer', 'phone', 'Angkat', 'go'), ctl('end', 'phone', 'Tutup', 'end')));
$('gcall').replaceChildren(ctl('gmin', 'down', 'Kecilkan', 'mini'), top_(gname, $('gstatus')), $('ggrid'),
  bar(ctl('gflip', 'flip', 'Balik kamera'), ctl('gcam', 'cam', 'Kamera mati/hidup'), ctl('gmute', 'mic', 'Bisukan'),
    ctl('gmir', 'mirror', 'Cermin'), ctl('gjoin', 'phone', 'Gabung', 'go'), ctl('gend', 'phone', 'Tutup', 'end')));

let facing = 'user', since = 0, began = 0, ringId = 0, sig = null, flipping = false;
let mirror = true;
try { mirror = localStorage.getItem('mirror') !== '0'; } catch {}
const media = () => room?.stream || stream;
const connections = () => room ? [...room.calls.values()] : call?.peerConnection ? [call] : [];
function paint() {
  const m = media(), audio = m?.getAudioTracks()[0], video = m?.getVideoTracks()[0];
  for (const p of ['c', 'g']) {
    $(p + 'mute').hidden = !audio;
    $(p + 'mute').classList.toggle('on', !!audio && !audio.enabled);
    $(p + 'cam').hidden = $(p + 'flip').hidden = $(p + 'mir').hidden = !video;
    $(p + 'cam').classList.toggle('on', !!video && !video.enabled);
  }
  const flipView = mirror && facing === 'user';
  $('local').classList.toggle('mir', flipView);
  $('ggrid').querySelector('[data-peer="me"] video')?.classList.toggle('mir', flipView);
}
function toggle(kind) {
  const t = media()?.getTracks().find(x => x.kind === kind);
  if (t) t.enabled = !t.enabled;
  paint();
}
async function flip() {
  const m = media(), old = m?.getVideoTracks()[0];
  if (!old || flipping) return;
  flipping = true;
  const next = facing === 'user' ? 'environment' : 'user';
  old.stop(); // banyak HP tidak bisa membuka dua kamera sekaligus
  const get = async mode => (await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: mode } } })).getVideoTracks()[0];
  let track;
  try { track = await get(next); facing = next; }
  catch { toast('Kamera lain tidak tersedia.'); try { track = await get(facing); } catch {} }
  flipping = false;
  if (!track) return;
  if (media() !== m) return track.stop();
  track.enabled = old.enabled;
  m.removeTrack(old);
  m.addTrack(track);
  connections().forEach(c => c.peerConnection?.getSenders().find(s => s.track?.kind === 'video')?.replaceTrack(track));
  paint();
}
for (const p of ['c', 'g']) {
  $(p + 'mute').onclick = () => toggle('audio');
  $(p + 'cam').onclick = () => toggle('video');
  $(p + 'flip').onclick = flip;
  $(p + 'mir').onclick = () => {
    mirror = !mirror;
    try { localStorage.setItem('mirror', mirror ? '1' : '0'); } catch {}
    paint();
  };
  $(p + 'min').onclick = () => $(p === 'c' ? 'call' : 'gcall').classList.add('min');
}
callbar.onclick = () => ['call', 'gcall'].forEach(i => $(i).classList.remove('min'));
$('local').onclick = $('remote').onclick = () => $('call').classList.toggle('swap');

// Panggilan pribadi: tampilan
function person(id, video) {
  tname.textContent = names[id] || '?';
  cava.replaceChildren(ava(id));
  $('call').className = video ? 'video' : 'voice';
  facing = 'user';
  since = 0;
  began = Date.now();
}
const screenBefore = screen;
screen = (text, video, incoming) => {
  const video_ = $('call').classList.contains('video');
  if (incoming) text = `Panggilan ${video_ ? 'video' : 'suara'} masuk`;
  else if (text.startsWith('Memanggil')) text = 'Memanggil…';
  screenBefore(text, video, incoming);
  $('call').classList.toggle('incoming', incoming);
  paint();
};
// sambungan putus lebih dari 30 detik = anggap lawan sudah keluar
function pantau(c, putus) {
  let buruk = 0;
  const t = setInterval(() => {
    const pc = c.peerConnection, keadaan = pc?.connectionState || pc?.iceConnectionState;
    if (!pc) return clearInterval(t);
    buruk = ['disconnected', 'failed', 'closed'].includes(keadaan) ? buruk || Date.now() : 0;
    if (buruk && Date.now() - buruk > 30000) { clearInterval(t); putus(); }
  }, 2000);
}
const bindBefore = bind;
bind = c => {
  bindBefore(c);
  setTimeout(() => pantau(c, () => { if (call === c) { toast('Panggilan terputus.', false); hangup(); } }));
  c.on('stream', () => { since ||= Date.now(); $('call').classList.add('live'); paint(); });
};

// Sinyal dering lewat koneksi data PeerJS: "berdering", "ditolak", "sibuk", "dibatalkan"
function signal(to, onOpen) {
  const open_ = () => { const s = peer.connect(to, { metadata: { ring: true } }); s.on('open', () => onOpen(s)); return s; };
  return peer.id ? open_() : null;
}
const later = s => s && setTimeout(() => s.close(), 800);
peer.on('connection', s => {
  if (!s.metadata?.ring) return s.close();
  s.on('data', d => {
    if (!waiting) return;
    if (d === 'berdering') { sig = s; $('status').textContent = 'Berdering…'; }
    if (d === 'tolak' || d === 'sibuk') { toast(d === 'sibuk' ? 'Sedang dalam panggilan lain.' : 'Panggilan ditolak.', false); hangup(); }
  });
});
const hangupBefore = hangup;
hangup = () => {
  if (waiting && sig?.open) { sig.send('batal'); later(sig); }
  sig = null;
  ringId++;
  since = 0;
  hangupBefore();
};
$('end').onclick = () => {
  if (!$('answer').hidden && sig?.open) { sig.send('tolak'); later(sig); sig = null; }
  hangup();
};
const ringBefore = ring;
ring = m => {
  if (Date.now() - new Date(m.created_at) > 45000) return;
  person(m.sender, isVideo(m));
  ringBefore(m);
  const id = ++ringId;
  signal(JSON.parse(m.body).peer, s => {
    if (id !== ringId) return s.close();
    sig = s;
    s.send('berdering');
    s.on('data', d => { if (d === 'batal' && id === ringId && !$('answer').hidden) { toast('Panggilan dibatalkan.', false); hangup(); } });
  });
};
const receiveCall = receive;
receive = async m => {
  const busy = call && m.type === 'call' && m.receiver === me && !msgs.some(x => x.id === m.id) && Date.now() - new Date(m.created_at) < 45000;
  await receiveCall(m);
  if (busy) signal(JSON.parse(m.body).peer, s => { s.send('sibuk'); later(s); });
};
const startBefore = start;
start = async video => {
  if (!groups.has(other)) {
    if (call) return $('call').classList.remove('min');
    person(other, video);
  }
  await startBefore(video);
};
$('voice').onclick = () => start(false);
$('video').onclick = () => start(true);

// Durasi, nada dering, getar, batas waktu, dan bilah "kembali ke panggilan"
let audioCtx, beat = 0, groupSince = 0;
function beep(freq, seconds) {
  try {
    audioCtx ||= new AudioContext();
    audioCtx.resume();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = freq;
    g.gain.value = .08;
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + seconds);
  } catch {}
}
document.addEventListener('pointerdown', () => { try { (audioCtx ||= new AudioContext()).resume(); } catch {} }, { once: true });
const clock = from => { const s = Math.floor((Date.now() - from) / 1000); return [s / 3600 | 0, s / 60 % 60 | 0, s % 60].map(n => String(n).padStart(2, '0')).join(':'); };
setInterval(() => {
  beat++;
  const priv = !$('call').hidden, grp = !$('gcall').hidden;
  if (!priv) $('call').classList.remove('min', 'swap', 'live');
  if (!grp) { $('gcall').classList.remove('min'); groupSince = 0; }
  const incoming = priv && !$('answer').hidden, groupIncoming = grp && !$('gjoin').hidden;
  if ((incoming || groupIncoming) && beat % 4 === 0) ringTone();
  if (priv && waiting && beat % 6 === 0) beep(425, 1);
  if (priv && !since && (waiting || incoming) && Date.now() - began > 45000) { toast(incoming ? 'Panggilan tak terjawab.' : 'Tidak diangkat.', false); hangup(); }
  if (priv && since) $('status').textContent = clock(since);
  if (grp && room) {
    if (room.calls.size) groupSince ||= Date.now();
    gname.textContent = names[room.gid] || 'Grup';
    if (groupSince) $('gstatus').textContent = `${clock(groupSince)} · ${room.calls.size + 1} orang`;
  } else gname.textContent = '';
  if (priv || grp) paint();
  const hiddenCall = (priv && $('call').classList.contains('min')) || (grp && $('gcall').classList.contains('min'));
  callbar.hidden = !hiddenCall;
  if (hiddenCall) callbar.textContent = 'Ketuk untuk kembali ke panggilan ' + (since || groupSince ? clock(since || groupSince) : '');
}, 500);
