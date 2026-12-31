document.head.insertAdjacentHTML('beforeend', `<style>
#call,#gcall{z-index:20}#view{z-index:15}#save,#logout{display:none!important}
.cbar{flex-wrap:wrap;gap:10px!important}.cbar button{width:50px!important;height:50px!important}#call.voice #cfx{display:none}
.msg{position:relative}.msg:has(.react){margin-bottom:14px}
.msg .react{position:absolute;bottom:-13px;right:8px;gap:1px;padding:2px 6px;border-radius:12px;background:var(--card);box-shadow:0 1px 3px #0005;line-height:1}
.msg .react .st,.msg .react span{width:16px!important;height:16px!important;font-size:14px!important;line-height:16px!important}
#mdlg .rx{overflow-x:auto;gap:2px;border-radius:30px;background:var(--soft);padding:4px 8px;flex:none}
#mdlg .rx button{flex:none;padding:4px!important;width:auto!important}
#mdlg .rx .st,#mdlg .rx span{width:30px!important;height:30px!important;font-size:26px!important;line-height:30px!important}
#full,#cam{position:fixed;inset:0;z-index:30;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center}
#full>img,#full>video,#cam video{width:100%;flex:1;min-height:0;object-fit:contain}
#full>button{position:absolute;top:calc(env(safe-area-inset-top) + 10px);left:10px}
#cam div{display:flex;gap:10px;padding:14px;flex-wrap:wrap;justify-content:center}
.sec{margin:12px 14px 4px;font-size:13px;opacity:.65}
</style>`);

// Media layar penuh
$('log').addEventListener('click', e => {
  const src = e.target.closest('.msg img:not(.st), .msg video');
  if (!src?.src) return;
  e.preventDefault();
  src.pause?.();
  const box = el('div'), copy = el(src.tagName.toLowerCase());
  box.id = 'full';
  copy.src = src.src;
  copy.controls = copy.autoplay = true;
  box.append(copy, btn('Tutup', () => box.remove()));
  document.body.append(box);
});

// Kamera dengan pratinjau dan balik kamera
async function openCamera() {
  if ($('cam')) return;
  const to = other, box = el('div'), view = el('video');
  box.id = 'cam';
  view.autoplay = view.playsInline = view.muted = true;
  let src, rec, facing = 'environment';
  const stop = () => src?.getTracks().forEach(t => t.stop());
  const close = () => { if (rec) { rec.onstop = null; rec.stop(); } stop(); box.remove(); };
  const start = async () => {
    stop();
    try {
      src = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: true });
      if (!box.isConnected) return stop();
      view.srcObject = src;
      view.style.transform = facing === 'user' ? 'scaleX(-1)' : '';
    } catch { toast('Izinkan akses kamera dan mikrofon.'); close(); }
  };
  const deliver = async blob => {
    close();
    chooseSend(blob, to, async () => {
      const path = await put(to, blob);
      if (path) send(blob.type.split('/')[0], path, to);
    });
  };
  const flip = btn('Balik kamera', () => { facing = facing === 'user' ? 'environment' : 'user'; start(); });
  const photo = btn('Foto', () => {
    const c = Object.assign(el('canvas'), { width: view.videoWidth, height: view.videoHeight });
    c.getContext('2d').drawImage(view, 0, 0);
    c.toBlob(b => b && deliver(b), 'image/jpeg', .9);
  }, 'go');
  const video = btn('Rekam video', () => {
    if (rec) return rec.stop();
    const chunks = [];
    rec = new MediaRecorder(src);
    rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = () => { const type = rec.mimeType; rec = null; deliver(new Blob(chunks, { type })); };
    rec.start();
    video.textContent = 'Stop dan kirim';
    flip.disabled = photo.disabled = true;
    setTimeout(() => rec?.state === 'recording' && rec.stop(), 30000);
  });
  const bar_ = el('div');
  bar_.append(isiIkon(btn('', close), 'close'), flip, photo, video);
  box.append(view, bar_);
  document.body.append(box);
  start();
}
const newCamera = camera.cloneNode(true);
camera.replaceWith(newCamera);
newCamera.onclick = openCamera;
newCamera.oncontextmenu = e => e.preventDefault();

// Filter video call (chat pribadi)
const FILTERS = { Normal: 'none', Cerah: 'brightness(1.2) saturate(1.1)', Halus: 'blur(1px) brightness(1.12)', Hangat: 'sepia(.3) saturate(1.4)', Dingin: 'hue-rotate(15deg) saturate(1.1)', 'Hitam putih': 'grayscale(1)' };
let fx;
function stopFilter(restore) {
  if (!fx) return;
  clearInterval(fx.timer);
  fx.track.stop();
  if (restore && stream) { fx.sender.replaceTrack(fx.original); $('local').srcObject = stream; }
  fx = null;
}
async function setFilter(css) {
  stopFilter(true);
  if (css === 'none') return;
  const original = stream?.getVideoTracks()[0];
  const sender = connections()[0]?.getSenders().find(s => s.track?.kind === 'video');
  if (!original || !sender) return toast('Filter bisa dipakai setelah video call tersambung.');
  const source = Object.assign(el('video'), { muted: true, playsInline: true, srcObject: new MediaStream([original]) });
  await source.play();
  const c = Object.assign(el('canvas'), { width: source.videoWidth, height: source.videoHeight });
  const g = c.getContext('2d');
  if (!('filter' in g)) return toast('Browser ini belum mendukung filter.');
  const draw = () => { g.filter = css; g.drawImage(source, 0, 0, c.width, c.height); };
  draw();
  const track = c.captureStream(30).getVideoTracks()[0];
  fx = { timer: setInterval(draw, 33), track, sender, original };
  await sender.replaceTrack(track);
  $('local').srcObject = new MediaStream([track]);
}
const fxButton = Object.assign(isiIkon(el('button'), 'spark'), { id: 'cfx', type: 'button' });
fxButton.setAttribute('aria-label', 'Filter');
fxButton.onclick = () => {
  const names_ = Object.keys(FILTERS);
  fx_i = ((typeof fx_i === 'number' ? fx_i : 0) + 1) % names_.length;
  setFilter(FILTERS[names_[fx_i]]);
  toast('Filter: ' + names_[fx_i], false);
};
var fx_i = 0;
$('call').querySelector('.cbar').prepend(fxButton);
$('cflip').addEventListener('click', () => { stopFilter(true); fx_i = 0; }, true);
const oldHangup = hangup;
hangup = () => { stopFilter(false); fx_i = 0; oldHangup(); };
$('end').onclick = () => hangup();

// Chat ke diri sendiri
const oldNames = loadNames, oldList = renderList, oldOpen2 = open, oldNotify = notify;
loadNames = async ids => { await oldNames(ids); names[me] = 'Anda'; };
renderList = () => {
  names[me] = 'Anda';
  oldList();
  if (me && !msgs.some(m => m.sender === me && m.receiver === me)) $('list').append(row(me, 'Kirim pesan ke diri sendiri', () => open(me)));
};
open = id => {
  if (id === me) names[me] = 'Anda';
  oldOpen2(id);
  $('voice').hidden = $('video').hidden = id === me;
};
notify = m => m.sender === me ? undefined : oldNotify(m);
db.auth.getSession().then(async ({ data: { session } }) => {
  if (!session) return;
  me = session.user.id;
  await loadNames([me]);
  renderList();
});

// Keluar akun di Pengaturan
const oldSettings = openSettings;
openSettings = () => {
  oldSettings();
  const group = el('div', 'settinggroup');
  group.append(el('h3', '', 'SESI'), btn('Keluar dari akun', () => modal(el('b', '', 'Keluar dari akun?'), btn('Keluar', () => $('logout').click(), 'go'))));
  settingsPage.append(group);
};

// Status terbaru dan yang sudah dilihat, lengkap dengan jam
let seenStories = new Set();
try { seenStories = new Set(JSON.parse(localStorage.getItem('seenStories'))); } catch {}
const when = t => new Date(t).toLocaleString('id', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const oldShow = show;
show = (list, i) => {
  oldShow(list, i);
  const s = list[i];
  if (!s) return void loadStories();
  seenStories.add(s.id);
  try { localStorage.setItem('seenStories', JSON.stringify([...seenStories].slice(-300))); } catch {}
  $('view').querySelector('b')?.after(el('small', '', when(s.created_at)));
};
const oldStories = loadStories;
loadStories = async () => {
  await oldStories();
  const { data } = await db.from('stories').select().gt('created_at', new Date(Date.now() - 864e5).toISOString()).order('id');
  await loadNames((data || []).map(s => s.user_id));
  const groupsBy = new Map();
  (data || []).forEach(s => groupsBy.set(s.user_id, [...(groupsBy.get(s.user_id) || []), s]));
  const fresh = [], old = [];
  [...groupsBy].sort((a, b) => b[1].at(-1).id - a[1].at(-1).id).forEach(([id, list]) => {
    const unseen = list.findIndex(s => !seenStories.has(s.id));
    (unseen < 0 ? old : fresh).push(row(id, `${list.length} status, ${when(list.at(-1).created_at)}`, () => show(list, Math.max(unseen, 0))));
  });
  const box = $('stories');
  box.querySelectorAll('.row, .sec').forEach(n => n.remove());
  if (fresh.length) box.append(el('p', 'sec', 'Pembaruan terbaru'), ...fresh);
  if (old.length) box.append(el('p', 'sec', 'Sudah dilihat'), ...old);
};
