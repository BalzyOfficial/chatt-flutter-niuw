// Mencampur mikrofon dengan suara HP (PCM 16-bit 48 kHz mono dari ScreenService).
// Dipakai aplikasi utama dan mesin telepon suara (VoiceService).
function buatCampur(mik) {
  const ctx = new AudioContext({ sampleRate: 48000 }), keluar = ctx.createMediaStreamDestination();
  if (mik) ctx.createMediaStreamSource(new MediaStream([mik])).connect(keluar);
  ctx.resume();
  let nanti = 0;
  return {
    mik,
    track: keluar.stream.getAudioTracks()[0],
    isi(b64) {
      const teks = atob(b64), n = teks.length >> 1;
      if (!n) return;
      const buf = ctx.createBuffer(1, n, 48000), data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = ((teks.charCodeAt(2 * i) | teks.charCodeAt(2 * i + 1) << 8) << 16 >> 16) / 32768;
      const kini = ctx.currentTime;
      if (nanti < kini) nanti = kini + .08; // bantalan kecil supaya tidak putus-putus
      if (nanti > kini + .4) return; // buang kalau sudah tertinggal jauh
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.connect(keluar);
      s.start(nanti);
      nanti += buf.duration;
    },
    stop() {
      this.track.stop();
      ctx.close();
    }
  };
}

// pasang track ke semua pengirim suara pada sambungan
function pasangSuara(sambungan, track) {
  sambungan.forEach(c => {
    const s = c.peerConnection?.getSenders().find(x => x.track?.kind === 'audio');
    if (s && track && s.track !== track) s.replaceTrack(track).catch(() => {});
  });
}
