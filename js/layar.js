// Sumber video layar: getDisplayMedia di browser, ScreenService di APK.
(() => {
  const cap = () => window.Capacitor || (parent !== window ? parent.Capacitor : null);
  const native = () => cap()?.isNativePlatform?.() ? cap().Plugins.ObrolCall : null;
  window.bisaBagiLayar = () => !!(native() || navigator.mediaDevices?.getDisplayMedia);
  window.ambilLayar = async selesai => {
    const plugin = native();
    if (!plugin) {
      const track = (await navigator.mediaDevices.getDisplayMedia({ video: true })).getVideoTracks()[0];
      track.onended = selesai;
      return { track, stop: () => track.stop() };
    }
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), img = new Image();
    let busy = false, ada = false, pertama;
    const datang = new Promise(r => pertama = r);
    // canvas di luar halaman sering tidak menghasilkan video di WebView
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1';
    Object.assign(canvas, { width: 540, height: 960 });
    ctx.fillRect(0, 0, 540, 960);
    document.body.append(canvas);
    img.onload = () => {
      if (canvas.width !== img.width || canvas.height !== img.height) Object.assign(canvas, { width: img.width, height: img.height });
      ctx.drawImage(img, 0, 0);
      busy = false;
      ada = true;
      pertama();
    };
    img.onerror = () => busy = false;
    const handles = [
      await plugin.addListener('screenFrame', e => { if (!busy) { busy = true; img.src = 'data:image/jpeg;base64,' + e.jpeg; } }),
      await plugin.addListener('screenStop', () => selesai())
    ];
    // layar diam tidak mengirim gambar baru: gambar ulang supaya penerima tetap mendapat video
    let ulang;
    const lepas = () => { clearInterval(ulang); handles.forEach(h => h.remove()); canvas.remove(); };
    try { await plugin.startScreen(); } catch (e) { lepas(); throw e; }
    const track = canvas.captureStream(8).getVideoTracks()[0];
    ulang = setInterval(() => { if (ada) ctx.drawImage(img, 0, 0); track.requestFrame?.(); }, 500);
    const stop = () => { lepas(); track.stop(); plugin.stopScreen(); };
    let batas;
    await Promise.race([datang, new Promise(r => batas = setTimeout(r, 6000))]);
    clearTimeout(batas);
    if (!ada) { stop(); throw new Error('kosong'); }
    return { track, stop };
  };
})();
