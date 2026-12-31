// Pencarian lagu (YouTube Music) dan video (YouTube) untuk ruang musik. Lewat server karena browser diblokir CORS.
// Memakai API internal YouTube Music (tidak resmi): bisa berubah sewaktu-waktu.
// Deploy dengan verify_jwt=false; login dicek sendiri di bawah.
import { bacaHasil, bacaVideo } from './baca.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const balas = (isi: unknown, status = 200) =>
  new Response(JSON.stringify(isi), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    // hanya untuk pengguna Obrol yang sudah masuk
    const masuk = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
      headers: { apikey: Deno.env.get('SUPABASE_ANON_KEY')!, Authorization: req.headers.get('Authorization') || '' },
    });
    if (!masuk.ok) return balas({ error: 'Harus masuk dulu.' }, 401);

    const { q, token, jenis } = await req.json();
    const video = jenis === 'video';
    const asal = video ? 'https://www.youtube.com' : 'https://music.youtube.com';
    if (typeof q !== 'string' || !q.trim() || q.length > 100) return balas({ error: 'Kata kunci tidak sah.' }, 400);
    const url = new URL(asal + '/youtubei/v1/search?alt=json');
    const lanjut = typeof token === 'string' && token;
    if (lanjut && !video) {
      url.searchParams.set('ctoken', token);
      url.searchParams.set('continuation', token);
    }
    const tanggal = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    const versi = video ? `2.${tanggal}.00.00` : `1.${tanggal}.01.00`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: asal, 'User-Agent': 'Mozilla/5.0', Cookie: 'SOCS=CAI' },
      body: JSON.stringify({
        context: { client: { clientName: video ? 'WEB' : 'WEB_REMIX', clientVersion: versi, hl: 'id', gl: 'ID' }, user: {} },
        // YouTube biasa melanjutkan halaman lewat isi permintaan, YouTube Music lewat URL
        ...(video && lanjut ? { continuation: token } : {
          query: q.trim(),
          params: video ? 'EgIQAQ==' : 'EgWKAQIIAWoMEA4QChADEAQQCRAF', // saring: video saja / lagu saja
        }),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return balas({ error: 'YouTube menolak: ' + res.status }, 502);
    const data = await res.json();
    return balas(video ? { ...bacaVideo(data), jenis: 'video' } : bacaHasil(data));
  } catch {
    return balas({ error: 'Pencarian gagal.' }, 500);
  }
});
