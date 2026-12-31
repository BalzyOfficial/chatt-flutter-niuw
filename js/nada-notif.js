// Nada chat, nada dering, dan banner pesan baru di dalam aplikasi
const sounds = { chat: true, ring: true };
try { Object.assign(sounds, JSON.parse(localStorage.getItem('sounds'))); } catch {}
let soundCtx;
const soundReady = () => { try { (soundCtx ||= new AudioContext()).resume(); } catch {} };
// browser baru mengizinkan suara setelah layar disentuh
document.addEventListener('pointerdown', soundReady);
function melody(notes, volume) {
  soundReady();
  if (soundCtx?.state !== 'running') return;
  notes.forEach(([freq, at, length]) => {
    const o = soundCtx.createOscillator(), g = soundCtx.createGain(), t = soundCtx.currentTime + at;
    o.type = 'triangle';
    o.frequency.value = freq;
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(.001, t + length);
    o.connect(g).connect(soundCtx.destination);
    o.start(t);
    o.stop(t + length);
  });
}
const chatTone = () => sounds.chat && melody([[880, 0, .15], [1320, .12, .25]], .2);
const ringTone = () => {
  if (!sounds.ring) return;
  const phrase = [659, 831, 988, 1319, 988, 831];
  melody([0, .9].flatMap(start => phrase.map((f, i) => [f, start + i * .11, .2])), .25);
  navigator.vibrate?.([500, 200, 500]);
};

document.head.insertAdjacentHTML('beforeend', `<style>
#banner{position:fixed;z-index:5;left:10px;right:10px;max-width:620px;margin:auto;top:calc(env(safe-area-inset-top) + 8px);border-radius:14px;background:#202c33;color:#fff;box-shadow:0 8px 24px #0005;flex-direction:column;align-items:flex-start;gap:0;text-align:left}
#banner span{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.8;font-size:14px}
.opt{display:flex;gap:10px;align-items:center;justify-content:space-between}.opt input{flex:none;width:22px;height:22px}
</style>`);
const banner = el('button');
banner.id = 'banner';
banner.hidden = true;
document.body.append(banner);
let bannerTimer;
function showBanner(m) {
  const id = partner(m);
  banner.replaceChildren(el('b', '', names[id] || 'Obrol'), el('span', '', (m.group_id ? (names[m.sender] || '') + ': ' : '') + label(m)));
  banner.hidden = false;
  banner.onclick = () => { banner.hidden = true; $('mdlg').close(); open(id); };
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => banner.hidden = true, 4000);
}
const receiveNotif = receive;
receive = async m => {
  const fresh = !msgs.some(x => x.id === m.id);
  await receiveNotif(m);
  if (!fresh || m.sender === me || ['call', 'system'].includes(m.type) || Date.now() - new Date(m.created_at) > 60000) return;
  if (document.visibilityState !== 'visible' || call || silenced(m)) return;
  chatTone();
  if (other !== partner(m)) showBanner(m);
};

// pengaturan di dialog Profil
const profileForm = $('pdlg').querySelector('form');
for (const [key, text, test] of [['chat', 'Nada pesan', chatTone], ['ring', 'Nada dering', ringTone]]) {
  const row_ = el('label', 'opt'), box = Object.assign(el('input'), { type: 'checkbox', checked: sounds[key] });
  box.onchange = () => {
    sounds[key] = box.checked;
    try { localStorage.setItem('sounds', JSON.stringify(sounds)); } catch {}
    test();
  };
  row_.append(el('span', '', text), box);
  profileForm.lastElementChild.before(row_);
}
