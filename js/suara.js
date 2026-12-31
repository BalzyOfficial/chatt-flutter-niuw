// Telepon suara pribadi di APK: suara ditangani VoiceService, layar ini hanya remote control.
if (window.Capacitor?.isNativePlatform?.()) {
  const Call = Capacitor.Plugins.ObrolCall;
  let timer;
  const fail = () => { toast('Mesin panggilan gagal.'); hangup(); };
  const status = async () => JSON.parse((await Call.status()).state);
  async function micAllowed() {
    try { (await getMedia(false)).getTracks().forEach(t => t.stop()); return true; }
    catch { toast('Izinkan akses mikrofon.'); return false; }
  }

  const paintBefore = paint;
  paint = () => {
    paintBefore();
    if (!call?.native) return;
    $('cmute').hidden = false;
    $('cmute').classList.toggle('on', !!call.muted);
  };

  // pantau mesin panggilan sampai selesai
  function watch(token, onId) {
    clearInterval(timer);
    let sent = false, started = Date.now();
    timer = setInterval(async () => {
      const s = await status();
      if (call !== token) return clearInterval(timer);
      if (!s.active) {
        if (!s.reason && !token.seen && Date.now() - started < 5000) return; // service belum menyala
        if (s.reason) toast(s.reason, false);
        return hangup();
      }
      token.seen = true;
      token.muted = s.muted;
      if (s.id && onId && !sent) { sent = true; onId(s.id); }
      if (s.since) { since = s.since; $('call').classList.add('live'); }
      else if (s.ringing) $('status').textContent = 'Berdering…';
      paint();
    }, 700);
  }

  const startBefore = start;
  start = async video => {
    if (video || groups.has(other) || call) return startBefore(video);
    const to = other, token = call = { native: true };
    person(to, false);
    screen('Memanggil ' + names[to] + '…', false, false);
    if (!await micAllowed()) return hangup();
    if (call !== token) return;
    try { await Call.start({ options: JSON.stringify({ role: 'out', user: to, name: names[to], config: peer.options.config }), name: names[to] }); }
    catch { return fail(); }
    watch(token, id => send('call', JSON.stringify({ peer: id, video: false }), to));
  };
  $('voice').onclick = () => start(false);

  const ringBefore = ring;
  ring = m => {
    ringBefore(m);
    const offer = JSON.parse(m.body), token = call;
    if (offer.video || $('answer').hidden) return;
    $('answer').onclick = async () => {
      if (!await micAllowed() || call !== token) return;
      token.native = true;
      screen('Menghubungkan…', false, false);
      try { await Call.start({ options: JSON.stringify({ role: 'in', user: m.sender, name: names[m.sender], peer: offer.peer, config: peer.options.config }), name: names[m.sender] }); }
      catch { return fail(); }
      watch(token);
      const { data } = await db.from('messages').update({ answered_at: new Date().toISOString() }).eq('id', m.id).select().single();
      if (data) updated(data);
    };
  };

  const hangupBefore = hangup;
  hangup = () => {
    if (call?.native) { clearInterval(timer); Call.command({ name: 'finish' }); }
    hangupBefore();
  };
  const muteBefore = $('cmute').onclick;
  $('cmute').onclick = () => call?.native ? Call.command({ name: 'mute' }) : muteBefore();

  // aplikasi dibuka lagi saat panggilan masih berjalan: tampilkan layarnya
  status().then(s => {
    if (!s.active || call) return;
    const token = call = { native: true, seen: true };
    names[s.user] ||= s.name;
    person(s.user, false);
    screen(s.since ? 'Tersambung' : 'Memanggil…', false, false);
    // bila aplikasi ditutup sebelum pesan panggilan terkirim, mesin akan berhenti sendiri setelah 45 detik
    watch(token);
  });
}
