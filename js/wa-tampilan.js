// Menu bawah, tombol mikrofon/kirim, voice note tahan-rekam, dan lingkaran status.
document.head.insertAdjacentHTML('beforeend', `<style>
#home>nav{position:static;flex:none;order:9;background:var(--bg);border-top:1px solid var(--line);box-shadow:none;padding:4px 0 max(4px,env(safe-area-inset-bottom))}
#home>nav button{color:var(--ink);opacity:.65;flex-direction:column;gap:2px;font-size:12px;border:0;min-height:52px;padding:4px}
#home>nav button .i{box-sizing:content-box;padding:4px 16px;border-radius:16px}
#home>nav button.on{opacity:1;border:0}#home>nav button.on .i{background:#00a88433}
#home #new{bottom:84px}
#bar{position:relative}
#rekam{position:absolute;inset:0 62px 0 0;z-index:2;display:flex;align-items:center;gap:10px;padding:0 14px;background:var(--bg)}
#rekam i{width:10px;height:10px;border-radius:50%;background:#e5484d;animation:kedip 1s infinite}
#rekam span{margin-left:auto;opacity:.65;font-size:14px}
@keyframes kedip{50%{opacity:.2}}
#rec{touch-action:none;user-select:none;-webkit-user-select:none}
#bar>#rec{background:#00a884;color:#fff}#bar>#rec.rec{background:#e5484d;transform:scale(1.3)}
.vn{display:flex;align-items:center;gap:8px;min-width:210px}
.vn button{width:36px;height:36px;padding:0;flex:none;border-radius:50%;background:#00a884;color:#fff}
.vn .gel{flex:1;display:flex;align-items:center;gap:2px;height:30px;cursor:pointer}
.vn .gel i{flex:1;min-width:2px;height:20%;border-radius:2px;background:currentColor;opacity:.3}
.vn .gel i.on{opacity:.9}.vn time{font-size:12px;opacity:.7}
.ava.status{box-shadow:0 0 0 2px var(--bg),0 0 0 4px #25d366;cursor:pointer}
.ava.status.lihat{box-shadow:0 0 0 2px var(--bg),0 0 0 4px #8696a0}
</style>`);

/* ---------- Menu bawah ---------- */
{
  const nav = document.querySelector('nav');
  const tabs_ = { list: ['chat', 'Chat'], stories: ['status', 'Pembaruan'], calls: ['phone', 'Panggilan'], contacts: ['users', 'Kontak'] };
  nav.querySelectorAll('button').forEach(b => isiIkon(b, ...tabs_[b.dataset.t]));
  $('home').append(nav);
}

/* ---------- Mikrofon berubah jadi tombol kirim ---------- */
const kirim = $('bar').querySelector('button.go');
function composer() {
  const typed = !!$('text').value.trim();
  kirim.hidden = !typed;
  $('rec').hidden = typed;
  if ($('cameraHold')) $('cameraHold').hidden = typed;
}

/* ---------- Voice note: tahan untuk rekam, geser ke kiri untuk batal ---------- */
{
  const old = $('rec'), mic = old.cloneNode(true);
  old.replaceWith(mic);
  mic.setAttribute('aria-label', 'Tahan untuk merekam pesan suara');
  let take = null;
  const finish = (cancel) => {
    const t = take;
    if (!t) return;
    take = null;
    clearInterval(t.timer);
    $('rekam')?.remove();
    mic.classList.remove('rec');
    t.cancel = cancel || Date.now() - t.started < 800;
    if (t.cancel && !cancel) toast('Tahan tombol mikrofon untuk merekam.', false);
    if (t.recorder?.state === 'recording') t.recorder.stop();
  };
  mic.addEventListener('pointerdown', async e => {
    e.preventDefault();
    if (take) return;
    mic.setPointerCapture?.(e.pointerId);
    const t = take = { to: other, x: e.clientX, started: Date.now() };
    let s;
    try { s = await getMedia(false); }
    catch { if (take === t) take = null; return toast('Izinkan akses mikrofon.'); }
    if (take !== t) return s.getTracks().forEach(x => x.stop()); // jari sudah diangkat
    const chunks = [];
    t.recorder = new MediaRecorder(s);
    t.recorder.ondataavailable = ev => chunks.push(ev.data);
    t.recorder.onstop = async () => {
      s.getTracks().forEach(x => x.stop());
      if (t.cancel) return;
      const blob = new Blob(chunks, { type: t.recorder.mimeType });
      if (blob.size > 25 * 1024 * 1024) return toast('Rekaman lebih dari 25 MB.');
      const path = await put(t.to, blob);
      if (path) send('audio', path, t.to);
    };
    t.recorder.start();
    t.started = Date.now();
    mic.classList.add('rec');
    const box = el('div'), time = el('b', '', '00:00');
    box.id = 'rekam';
    box.append(el('i'), time, el('span', '', 'Geser ke kiri untuk batal'));
    $('bar').append(box);
    t.timer = setInterval(() => time.textContent = clock(t.started), 250);
  });
  mic.addEventListener('pointermove', e => { if (take && take.x - e.clientX > 90) { finish(true); toast('Rekaman dibatalkan.', false); } });
  mic.addEventListener('pointerup', () => finish(false));
  mic.addEventListener('pointercancel', () => finish(true));
  mic.addEventListener('contextmenu', e => e.preventDefault());
  const back_ = $('back').onclick;
  $('back').onclick = () => { finish(true); back_(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(true); });
}

/* ---------- Pemutar pesan suara dengan gelombang ---------- */
const waves = new Map(); // path -> Promise<{ peaks, duration }>
async function analyse(url) {
  const ctx = new AudioContext();
  try {
    const audio = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
    const data = audio.getChannelData(0), step = Math.max(1, Math.floor(data.length / 32));
    const peaks = Array.from({ length: 32 }, (_, i) => { let max = 0; for (let j = i * step; j < (i + 1) * step && j < data.length; j += 16) max = Math.max(max, Math.abs(data[j])); return max; });
    const top = Math.max(...peaks, .01);
    return { peaks: peaks.map(p => p / top), duration: audio.duration };
  } finally { ctx.close(); }
}
const secs = s => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
function player(audio, path) {
  const box = el('div', 'vn'), play = isiIkon(btn('', () => audio.paused ? audio.play().catch(() => toast('Audio belum siap.', false)) : audio.pause()), 'play');
  const wave = el('div', 'gel'), time = el('time', '', '0:00'), bars = Array.from({ length: 32 }, () => el('i'));
  let duration = 0;
  play.setAttribute('aria-label', 'Putar pesan suara');
  wave.append(...bars);
  audio.controls = false;
  audio.hidden = true;
  const draw = info => { duration = info.duration; time.textContent = secs(duration); info.peaks.forEach((p, i) => bars[i].style.height = Math.max(12, p * 100) + '%'); };
  audio.addEventListener('loadstart', () => {
    if (!waves.has(path)) waves.set(path, analyse(audio.src));
    waves.get(path).then(draw, () => waves.delete(path));
  });
  audio.onplay = () => { document.querySelectorAll('.vn audio').forEach(a => a !== audio && a.pause()); isiIkon(play, 'pause'); };
  audio.onpause = () => isiIkon(play, 'play');
  audio.ontimeupdate = () => bars.forEach((b, i) => b.classList.toggle('on', i / 32 < audio.currentTime / (duration || 1)));
  audio.onended = () => { audio.currentTime = 0; };
  wave.onclick = e => { const r = wave.getBoundingClientRect(); if (duration) audio.currentTime = (e.clientX - r.left) / r.width * duration; };
  box.append(play, wave, time, audio);
  return box;
}
{
  const bubbleVoice = bubble;
  bubble = m => {
    if (hidden.has(m.id)) return;
    bubbleVoice(m);
    const audio = m.type === 'audio' && !m.deleted_at && $('log').lastChild.querySelector('audio');
    if (!audio) return;
    const mark = document.createComment('');
    audio.replaceWith(mark);
    mark.replaceWith(player(audio, m.body));
  };
}

/* ---------- Lingkaran status di foto kontak ---------- */
let stories_ = new Map(); // user_id -> daftar status 24 jam terakhir
function paintRings() {
  document.querySelectorAll('.ava[data-user]').forEach(a => {
    const list = a.dataset.user !== me && stories_.get(a.dataset.user);
    a.classList.toggle('status', !!list);
    a.classList.toggle('lihat', !!list && list.every(s => seenStories.has(s.id)));
  });
}
async function loadRings() {
  if (!me || document.hidden) return;
  const { data, error } = await db.from('stories').select().gt('created_at', new Date(Date.now() - 864e5).toISOString()).order('id');
  if (error) return;
  stories_ = new Map();
  (data || []).forEach(s => stories_.set(s.user_id, [...(stories_.get(s.user_id) || []), s]));
  paintRings();
}
{
  const avaRing = ava, listRing = renderList, contactsRing = renderContacts, showRing = show;
  ava = id => { const a = avaRing(id); a.dataset.user = id; return a; };
  renderList = () => { listRing(); paintRings(); };
  renderContacts = () => { contactsRing(); paintRings(); };
  show = (list, i) => { showRing(list, i); paintRings(); };
  // ketuk foto berlingkaran untuk melihat statusnya
  ['list', 'contacts'].forEach(id => $(id).addEventListener('click', e => {
    const a = e.target.closest('.ava.status');
    const list = a && stories_.get(a.dataset.user);
    if (!list) return;
    e.stopPropagation();
    show(list, Math.max(0, list.findIndex(s => !seenStories.has(s.id))));
  }, true));
}
db.auth.getSession().then(({ data }) => { if (data.session) { me = data.session.user.id; loadRings(); } });
setInterval(loadRings, 60000);
document.addEventListener('visibilitychange', loadRings);

{
  const openComposer = open;
  open = id => { openComposer(id); composer(); };
  $('text').addEventListener('input', composer);
  $('bar').addEventListener('submit', () => setTimeout(composer));
  composer();
}
