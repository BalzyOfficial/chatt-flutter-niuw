// Ambil pesan yang terlewat saat aplikasi di latar belakang atau internet putus
{
  let syncing = false;
  async function syncMessages() {
    if (!me || syncing || document.visibilityState !== 'visible') return;
    syncing = true;
    try {
      const { data, error } = await db.from('messages').select().order('id', { ascending: false }).limit(500);
      if (error || !data) return;
      const known = new Map(msgs.map(m => [m.id, m]));
      await loadNames(data.flatMap(m => [partner(m), m.sender]));
      let changed = false;
      for (const m of data.reverse()) {
        const old = known.get(m.id);
        if (!old) {
          if (msgs.some(x => x.id === m.id)) continue; // sudah datang lewat realtime
          msgs.push(m);
          changed = true;
        } else if (Object.keys(m).some(k => JSON.stringify(m[k]) !== JSON.stringify(old[k]))) {
          Object.assign(old, m); // dibaca, diedit, dihapus, reaksi
          changed = true;
        }
      }
      if (!changed) return markRead();
      msgs.sort((a, b) => a.id - b.id);
      const log = $('log'), bottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
      redraw();
      if (bottom) log.scrollTop = log.scrollHeight;
      markRead();
    } finally { syncing = false; }
  }
  document.addEventListener('visibilitychange', syncMessages);
  addEventListener('online', syncMessages);
  window.Capacitor?.Plugins?.App?.addListener('appStateChange', ({ isActive }) => { if (isActive) setTimeout(syncMessages, 300); });
  // realtime belum tersambung lagi: cek berkala
  setInterval(() => { if ($('rtstate') && $('rtstate').dataset.state !== 'SUBSCRIBED') syncMessages(); }, 10000);
  // realtime baru tersambung kembali: susulkan yang terlewat
  let last;
  setInterval(() => {
    const state = $('rtstate')?.dataset.state;
    if (state === 'SUBSCRIBED' && last && last !== state) syncMessages();
    if (state) last = state;
  }, 2000);
}
