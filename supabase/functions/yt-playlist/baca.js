// Membaca jawaban YouTube: lagu playlist publik (YouTube Music) dan item playlist (YouTube Data API).
export function bacaPublik(data) {
  const lagu = [];
  let token = null, nama = null;
  const teks = k => (k?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map(r => r.text).join('');
  (function telusuri(n) {
    if (!n || typeof n !== 'object') return;
    nama ||= n.musicResponsiveHeaderRenderer?.title?.runs?.[0]?.text || null;
    token ||= n.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token || null;
    const r = n.musicResponsiveListItemRenderer;
    if (r) {
      const id = r.playlistItemData?.videoId;
      const judul = teks(r.flexColumns?.[0]), artis = teks(r.flexColumns?.[1]);
      if (/^[\w-]{11}$/.test(id || '') && judul) lagu.push({ id, judul: artis ? `${judul} - ${artis}` : judul });
      return;
    }
    Object.values(n).forEach(telusuri);
  })(data);
  return { nama, lagu, token };
}

// video yang dihapus atau privat tidak punya nama kanal: dilewati
export const bacaItem = items => (items || []).flatMap(x => {
  const s = x.snippet, id = s?.resourceId?.videoId, kanal = s?.videoOwnerChannelTitle;
  return id && kanal ? [{ id, judul: `${s.title} - ${kanal.replace(/ - Topic$/, '')}` }] : [];
});
