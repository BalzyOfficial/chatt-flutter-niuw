// Mengambil daftar lagu dari jawaban YouTube Music, di mana pun letaknya di dalam pohon JSON.
export function bacaHasil(data) {
  const lagu = [], ada = new Set();
  let token = null;
  const teks = kolom => (kolom?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map(r => r.text).join('');
  (function telusuri(n) {
    if (!n || typeof n !== 'object') return;
    token ||= n.nextContinuationData?.continuation || null;
    const r = n.musicResponsiveListItemRenderer;
    if (r) {
      const id = r.playlistItemData?.videoId;
      const judul = teks(r.flexColumns?.[0]), ket = teks(r.flexColumns?.[1]);
      if (/^[\w-]{11}$/.test(id || '') && judul && !ada.has(id)) {
        ada.add(id);
        lagu.push({ id, judul, ket });
      }
      return;
    }
    Object.values(n).forEach(telusuri);
  })(data);
  return { lagu, token };
}

// hasil pencarian video YouTube biasa
export function bacaVideo(data) {
  const lagu = [], ada = new Set();
  let token = null;
  (function telusuri(n) {
    if (!n || typeof n !== 'object') return;
    token ||= n.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token || null;
    const v = n.videoRenderer;
    if (v) {
      const id = v.videoId, judul = (v.title?.runs || []).map(r => r.text).join('');
      if (/^[\w-]{11}$/.test(id || '') && judul && !ada.has(id)) {
        ada.add(id);
        lagu.push({ id, judul, ket: [v.ownerText?.runs?.[0]?.text, v.lengthText?.simpleText].filter(Boolean).join(' • ') });
      }
      return;
    }
    Object.values(n).forEach(telusuri);
  })(data);
  return { lagu, token };
}
