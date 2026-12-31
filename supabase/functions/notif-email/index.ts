// Email keamanan: login di perangkat baru, dan percobaan daftar memakai email yang sudah terdaftar.
// Deploy dengan verify_jwt=false (percobaan daftar terjadi sebelum pengguna masuk).
// Rahasia: SKRIP_EMAIL_URL + SKRIP_EMAIL_TOKEN (Google Apps Script, lihat google-apps-script.gs),
// atau BREVO_API_KEY + EMAIL_PENGIRIM. Kalau keduanya ada, Apps Script yang dipakai.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
};
const ok = () => new Response('{"ok":true}', { headers: { ...cors, 'Content-Type': 'application/json' } });
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

// paling banyak `batas` email per alamat dalam 24 jam
async function kirim(email: string, judul: string, isi: string, batas: number) {
  const url = Deno.env.get('SKRIP_EMAIL_URL'), token = Deno.env.get('SKRIP_EMAIL_TOKEN');
  const key = Deno.env.get('BREVO_API_KEY'), dari = Deno.env.get('EMAIL_PENGIRIM');
  if (!(url && token) && !(key && dari)) return console.warn('Rahasia pengirim email belum diisi');
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.toLowerCase()))))
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const sejak = new Date(Date.now() - 864e5).toISOString();
  const { count } = await db.from('email_log').select('id', { count: 'exact', head: true }).eq('email_hash', hash).gt('sent_at', sejak);
  if ((count ?? 0) >= batas) return;
  await db.from('email_log').insert({ email_hash: hash });
  if (url && token) {
    const res = await fetch(url, { method: 'POST', body: JSON.stringify({ token, to: email, subject: judul, text: isi }) });
    const balasan = (await res.text()).trim();
    if (balasan !== 'ok') console.error('Apps Script', res.status, balasan.slice(0, 200));
    return;
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender: { name: 'Obrol', email: dari }, to: [{ email }], subject: judul, textContent: isi }),
  });
  if (!res.ok) console.error('Brevo', res.status, await res.text());
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  try {
    const body = await req.json();
    const waktu = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB';

    if (body.aksi === 'daftar') {
      const email = String(body.email ?? '').trim().slice(0, 254);
      // jawaban selalu sama, supaya orang lain tidak bisa menebak email mana yang terdaftar
      const { data } = await db.rpc('email_registered', { e: email });
      if (data) await kirim(email, 'Ada yang mendaftar Obrol dengan email kamu',
        `Pada ${waktu} ada percobaan membuat akun Obrol baru memakai email ini.\n\nAkun kamu tidak berubah. Kalau itu bukan kamu, abaikan saja email ini. Kalau kamu lupa kata sandi, pakai menu "Lupa kata sandi".`, 1);
      return ok();
    }

    if (body.aksi === 'masuk') {
      const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
      const { data: { user } } = await db.auth.getUser(token);
      if (!user?.email) return new Response('unauthorized', { status: 401, headers: cors });
      const device_id = String(body.perangkat ?? '').slice(0, 64);
      const name = String(body.nama ?? '').replace(/[^\w .()-]/g, '').slice(0, 60);
      const { count } = await db.from('known_devices').select('device_id', { count: 'exact', head: true }).eq('user_id', user.id);
      const { error } = await db.from('known_devices').insert({ user_id: user.id, device_id, name });
      // error = perangkat sudah dikenal; perangkat pertama tidak perlu diberi tahu
      if (!error && count) await kirim(user.email, 'Login baru di akun Obrol kamu',
        `Akun kamu baru saja masuk di perangkat lain.\n\nWaktu: ${waktu}\nPerangkat: ${name || 'tidak diketahui'}\n\nKalau itu bukan kamu, segera ganti kata sandi.`, 5);
      return ok();
    }
    return new Response('aksi tidak dikenal', { status: 400, headers: cors });
  } catch (e) {
    console.error(e);
    return ok();
  }
});
