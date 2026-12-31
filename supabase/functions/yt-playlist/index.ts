// Sambungkan akun YouTube (kode perangkat Google) dan ambil playlist, termasuk yang dibuat di YouTube Music.
// Token tidak disimpan di server: refresh token disimpan di HP pengguna dan dikirim saat sinkron.
// Rahasia: YT_CLIENT_ID, YT_CLIENT_SECRET (klien OAuth jenis "TVs and Limited Input devices").
// Deploy dengan verify_jwt=false; login Obrol dicek sendiri di bawah.
import { bacaItem, bacaPublik } from './baca.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const balas = (isi: unknown, status = 200) =>
  new Response(JSON.stringify(isi), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const form = (url: string, isi: Record<string, string>) =>
  fetch(url, { method: 'POST', body: new URLSearchParams(isi), signal: AbortSignal.timeout(10000) });
const MAKS = 500; // lagu per playlist

async function api(token: string, jalur: string, isi: Record<string, string>) {
  const res = await fetch(`https://www.googleapis.com/youtube/v3/${jalur}?${new URLSearchParams(isi)}`, {
    headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error('YouTube ' + res.status);
  return res.json();
}
// deno-lint-ignore no-explicit-any
async function semua(token: string, jalur: string, isi: Record<string, string>): Promise<any[]> {
  const hasil = [];
  let halaman = '';
  do {
    const d = await api(token, jalur, { ...isi, maxResults: '50', ...(halaman && { pageToken: halaman }) });
    hasil.push(...(d.items || []));
    halaman = d.nextPageToken || '';
  } while (halaman && hasil.length < MAKS);
  return hasil;
}

async function publik(id: string) {
  const lagu: { id: string; judul: string }[] = [];
  let nama = '', token = '';
  const versi = '1.' + new Date().toISOString().slice(0, 10).replaceAll('-', '') + '.01.00';
  do {
    const res = await fetch('https://music.youtube.com/youtubei/v1/browse?alt=json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://music.youtube.com', 'User-Agent': 'Mozilla/5.0', Cookie: 'SOCS=CAI' },
      body: JSON.stringify({
        context: { client: { clientName: 'WEB_REMIX', clientVersion: versi, hl: 'id', gl: 'ID' }, user: {} },
        ...(token ? { continuation: token } : { browseId: 'VL' + id }),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error('YouTube Music ' + res.status);
    const d = bacaPublik(await res.json());
    nama ||= d.nama || '';
    lagu.push(...d.lagu);
    token = d.lagu.length ? d.token || '' : '';
  } while (token && lagu.length < MAKS);
  return { nama: nama || 'Playlist', lagu };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const masuk = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
      headers: { apikey: Deno.env.get('SUPABASE_ANON_KEY')!, Authorization: req.headers.get('Authorization') || '' },
    });
    if (!masuk.ok) return balas({ error: 'Harus masuk dulu.' }, 401);
    const b = await req.json();
    const sahId = typeof b.id === 'string' && /^[\w-]{2,64}$/.test(b.id);

    // playlist publik / tidak publik: cukup tautan, tanpa akun
    if (b.aksi === 'tautan') return sahId ? balas(await publik(b.id)) : balas({ error: 'Tautan tidak sah.' });

    const client_id = Deno.env.get('YT_CLIENT_ID'), client_secret = Deno.env.get('YT_CLIENT_SECRET');
    if (!client_id || !client_secret) return balas({ error: 'Sambung akun belum diaktifkan. Pakai tautan playlist dulu.' });

    if (b.aksi === 'mulai') {
      const d = await (await form('https://oauth2.googleapis.com/device/code', {
        client_id, scope: 'https://www.googleapis.com/auth/youtube.readonly',
      })).json();
      return d.device_code
        ? balas({ kode: d.user_code, alamat: d.verification_url, perangkat: d.device_code, jeda: d.interval, habis: d.expires_in })
        : balas({ error: 'Google menolak: ' + (d.error_description || d.error || 'tidak diketahui') });
    }
    if (b.aksi === 'cek') {
      const d = await (await form('https://oauth2.googleapis.com/token', {
        client_id, client_secret, device_code: String(b.perangkat), grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      })).json();
      if (d.refresh_token) return balas({ refresh: d.refresh_token });
      if (d.error === 'authorization_pending' || d.error === 'slow_down') return balas({ tunggu: true, pelan: d.error === 'slow_down' });
      return balas({ error: d.error === 'access_denied' ? 'Izin ditolak.' : 'Kode kedaluwarsa. Coba sambungkan lagi.' });
    }
    if (typeof b.refresh !== 'string') return balas({ error: 'Belum tersambung.' });
    if (b.aksi === 'putus') {
      await form('https://oauth2.googleapis.com/revoke', { token: b.refresh });
      return balas({ ok: true });
    }
    const t = await (await form('https://oauth2.googleapis.com/token', {
      client_id, client_secret, refresh_token: b.refresh, grant_type: 'refresh_token',
    })).json();
    if (!t.access_token) return balas({ error: 'Sambungan akun berakhir. Sambungkan lagi.', putus: true });

    if (b.aksi === 'daftar') {
      const milik = await semua(t.access_token, 'playlists', { part: 'snippet', mine: 'true' });
      const kanal = await api(t.access_token, 'channels', { part: 'contentDetails', mine: 'true' });
      const suka = kanal.items?.[0]?.contentDetails?.relatedPlaylists?.likes;
      return balas({ playlist: [
        ...(suka ? [{ id: suka, nama: 'Lagu & video disukai' }] : []),
        ...milik.map(x => ({ id: x.id, nama: x.snippet.title })),
      ] });
    }
    if (b.aksi === 'lagu' && sahId) return balas({ lagu: bacaItem(await semua(t.access_token, 'playlistItems', { part: 'snippet', playlistId: b.id })) });
    return balas({ error: 'Permintaan tidak dikenal.' });
  } catch (e) {
    return balas({ error: 'Gagal mengambil data: ' + (e as Error).message });
  }
});
