// Tombol "Suara HP": lawan bicara ikut mendengar musik, video, atau game dari HP ini (APK, Android 10+).
(() => {
  const cap = window.Capacitor;
  // APK lama belum punya startAudio: tombol tidak ditampilkan
  const ada = cap?.isNativePlatform?.() && cap.PluginHeaders?.find(p => p.name === 'ObrolCall')?.methods.some(m => m.name === 'startAudio');
  if (!ada) return;
  const Call = cap.Plugins.ObrolCall;
  gaya(`.cbar{flex-wrap:wrap}`);
  let aktif = null, sibuk = false;
  const tombol = [];
  const tandai = () => tombol.forEach(b => b.classList.toggle('on', !!aktif));

  function berhenti() {
    if (!aktif) return;
    const a = aktif;
    aktif = null;
    a.lepas();
    if (a.campur) {
      const mik = media() === a.media ? a.media?.getAudioTracks()[0] : null;
      if (mik) pasangSuara(connections(), mik);
      a.campur.stop();
    }
    Call.stopAudio().catch(() => {});
    tandai();
  }

  async function mulai() {
    if (aktif) return berhenti();
    if (sibuk) return;
    const suara = !!call?.native; // telepon suara pribadi dicampur di VoiceService
    if (suara ? !since : !connections().length) return toast('Tunggu sampai panggilan tersambung.', false);
    sibuk = true;
    const a = { panggilan: call, media: suara ? null : media(), campur: null, pegangan: [] };
    a.lepas = () => a.pegangan.forEach(h => h.remove());
    try {
      // dibuat saat tombol diketuk supaya AudioContext boleh berjalan
      if (!suara) a.campur = buatCampur(a.media.getAudioTracks()[0]);
      a.pegangan.push(await Call.addListener('deviceAudio', e => a.campur?.isi(e.pcm)));
      a.pegangan.push(await Call.addListener('deviceAudioStop', () => { if (aktif === a) berhenti(); }));
      aktif = a; // dipasang dulu: gagal menangkap dikabarkan lewat deviceAudioStop
      await Call.startAudio();
      if (aktif !== a) return;
      if (call !== a.panggilan) return berhenti();
      if (a.campur) pasangSuara(connections(), a.campur.track);
      tandai();
      toast('Suara HP dibagikan. Putar musik atau videonya.', false);
    } catch {
      aktif = null;
      a.lepas();
      a.campur?.stop();
      toast('Suara HP tidak jadi dibagikan.', false);
    } finally { sibuk = false; }
  }

  [['cnada', 'end'], ['gnada', 'gend']].forEach(([id, sebelum]) => {
    const b = btn('🎵', mulai);
    b.id = id;
    b.title = 'Suara HP';
    b.setAttribute('aria-label', 'Bagikan suara HP');
    $(sebelum).before(b);
    tombol.push(b);
  });
  // peserta baru tetap menerima campuran; panggilan selesai = berhenti
  setInterval(() => {
    if (!aktif) return;
    if (call !== aktif.panggilan) return berhenti();
    if (aktif.campur) pasangSuara(connections(), aktif.campur.track);
  }, 1000);
})();
