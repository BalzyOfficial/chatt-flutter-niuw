// Tiruan window.Capacitor supaya web yang sama jalan tanpa diubah.
const shimJs = r'''
(() => {
  if (location.hostname !== 'appassets.androidplatform.net') return;
  const ready = new Promise(ok => window.flutter_inappwebview?.callHandler ? ok()
    : addEventListener('flutterInAppWebViewPlatformReady', ok, { once: true }));
  const listeners = {};
  const call = async (plugin, method, args) => {
    await ready;
    const r = await window.flutter_inappwebview.callHandler('native', plugin, method, JSON.stringify(args || {}));
    if (r.error) throw new Error(r.error);
    return JSON.parse(r.ok);
  };
  const make = plugin => new Proxy({}, { get: (_, method) => method === 'addListener'
    ? (event, fn) => { (listeners[plugin + event] ||= []).push(fn); return { remove() {} }; }
    : args => call(plugin, method, args) });
  const names = ['ObrolCall', 'Ikon', 'PushNotifications', 'App', 'Share', 'Filesystem', 'CapacitorHttp'];
  // Web hanya meminjam sesi Flutter. Refresh token asli tidak pernah diberikan ke web,
  // supaya dua klien tidak saling memutar token (Supabase akan mencabut sesinya).
  const sesi = async (aksi, kunci) => {
    await ready;
    return window.flutter_inappwebview.callHandler('sesi', aksi, kunci);
  };
  window.ObrolSesi = {
    autoRefreshToken: false,
    persistSession: true,
    detectSessionInUrl: false,
    storage: {
      getItem: k => k.endsWith('-auth-token') ? sesi('ambil', k) : null,
      setItem: () => {},
      removeItem: k => k.endsWith('-auth-token') ? sesi('hapus', k) : null,
    },
  };
  window.__capEvent = (p, e, d) => (listeners[p + e] || []).forEach(f => f(d));
  window.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    Plugins: Object.fromEntries(names.map(n => [n, make(n)])),
    PluginHeaders: [{ name: 'ObrolCall', methods: ['startScreen', 'startAudio'].map(name => ({ name })) }],
  };
})();
''';
