// Mesin telepon suara pribadi. Berjalan di WebView milik VoiceService, jadi tetap hidup walau aplikasi digeser.
let peer, conn, sig, mic, timer, ringback, audio;
let S = { active: false };
let dimulai = false;
const report = change => { Object.assign(S, change); Android.report(JSON.stringify(S)); };

function finish(reason) {
  if (!S.active) return;
  if (S.role === 'out' && !S.since && sig?.open) sig.send('batal');
  clearTimeout(timer);
  clearInterval(ringback);
  if (S.since && conn && peer?.open) {
    const s = peer.connect(conn.peer, { metadata: { ring: true } });
    s.on('open', () => s.send('selesai'));
  }
  S.active = false;
  report({ reason });
  // beri waktu pesan "batal" dan penutupan sambungan terkirim
  setTimeout(() => {
    conn?.close();
    peer?.destroy();
    mic?.getTracks().forEach(t => t.stop());
    Android.done();
  }, 800);
}

function tone() {
  try {
    audio ||= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 425;
    g.gain.value = .08;
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + 1);
  } catch {}
}

// jaringan putus: satu sisi menelepon ulang, menyerah setelah 60 detik
let tugas = null;
function beres() {
  clearInterval(tugas);
  tugas = null;
  if (S.ulang) report({ ulang: false });
}
function sambungUlang() {
  if (tugas || !S.active) return;
  const mulai = Date.now();
  let coba = 0;
  report({ ulang: true });
  tugas = setInterval(() => {
    if (!S.active) return beres();
    if (conn.peerConnection?.connectionState === 'connected') return beres();
    if (Date.now() - mulai > 60000) { beres(); return finish('Panggilan terputus.'); }
    if (peer.disconnected && !peer.destroyed) return peer.reconnect();
    if (peer.id > conn.peer && Date.now() - coba > 8000) {
      coba = Date.now();
      const lama = conn, baru = peer.call(conn.peer, mic, { metadata: { ulang: true } });
      if (baru) { bind(baru); lama.close(); }
    }
  }, 1000);
}

function bind(c) {
  conn = c;
  c.on('stream', remote => {
    clearTimeout(timer);
    clearInterval(ringback);
    const a = document.getElementById('a');
    a.srcObject = remote;
    a.play().catch(() => {});
    report({ since: S.since || Date.now() });
  });
  c.on('close', () => { if (conn !== c) return; S.since ? sambungUlang() : finish('Panggilan berakhir.'); });
  c.on('error', () => { if (conn === c && !S.since) finish('Panggilan terputus.'); });
  let buruk = 0;
  const t = setInterval(() => {
    if (conn !== c || !S.active) return clearInterval(t);
    buruk = ['disconnected', 'failed'].includes(c.peerConnection?.connectionState) ? buruk || Date.now() : 0;
    if (buruk && S.since && Date.now() - buruk > 6000) sambungUlang();
  }, 1000);
}

async function begin(o) {
  S = { active: true, role: o.role, user: o.user, name: o.name, since: 0, muted: false, ringing: false };
  report({});
  timer = setTimeout(() => finish(o.role === 'out' ? 'Tidak diangkat.' : 'Gagal tersambung.'), 45000);
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { return finish('Izinkan akses mikrofon.'); }
  if (!S.active) return mic.getTracks().forEach(t => t.stop());
  peer = new Peer(o.config ? { config: o.config } : {});
  peer.on('error', () => { if (!S.since) finish('Gagal tersambung.'); });
  peer.on('disconnected', () => { if (S.active && !peer.destroyed) peer.reconnect(); });
  peer.on('open', id => {
    // 'open' terulang setiap sambungan ke server pulih; panggilan jangan dimulai lagi
    if (dimulai) return;
    dimulai = true;
    if (o.role === 'in') return bind(peer.call(o.peer, mic));
    report({ id });
    tone();
    ringback = setInterval(() => S.since || !S.active ? clearInterval(ringback) : tone(), 3000);
  });
  peer.on('call', c => {
    if (c.metadata?.ulang) {
      if (!S.active || c.peer !== conn?.peer) return c.close();
      const lama = conn;
      bind(c);
      c.answer(mic);
      return lama.close();
    }
    if (S.role !== 'out' || conn) return c.close();
    bind(c);
    c.answer(mic);
  });
  peer.on('connection', s => {
    if (!s.metadata?.ring) return s.close();
    s.on('data', d => {
      if (d === 'selesai' && conn?.peer === s.peer) return finish('Panggilan berakhir.');
      if (S.since) return;
      if (d === 'berdering') { sig = s; report({ ringing: true }); }
      if (d === 'tolak') finish('Panggilan ditolak.');
      if (d === 'sibuk') finish('Sedang dalam panggilan lain.');
    });
  });
}

// suara HP: dikirim ScreenService selama tombol "Suara HP" aktif
let campur = null;
function deviceAudio(pcm) {
  if (!S.active || !mic || !conn) return;
  campur ||= buatCampur(mic.getAudioTracks()[0]);
  campur.isi(pcm);
  pasangSuara([conn], campur.track);
}
function deviceAudioStop() {
  if (!campur) return;
  if (conn && mic) pasangSuara([conn], mic.getAudioTracks()[0]);
  campur.stop();
  campur = null;
}

function mute() {
  const t = mic?.getAudioTracks()[0];
  if (!t) return;
  t.enabled = !t.enabled;
  report({ muted: !t.enabled });
}
