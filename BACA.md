# Obrol
Urutan <script> di index.html penting: file belakang menambah/menimpa fungsi file depan.

- js/inti.js
- js/profil-status.js
- js/kontak.js
- js/menu-pesan.js
- js/balas-reaksi.js
- js/push.js
- js/grup.js
- js/grup-lanjutan.js
- js/panggilan-grup.js
- js/layar-panggilan.js
- js/nada-notif.js
- js/ekstra.js
- js/menu-atas.js
- js/stiker-vektor.js
- js/pengaturan.js
- js/media-kamera.js
- js/sekali-lihat.js
- js/turn.js
- js/lupa-sandi.js
- js/rapi.js
- js/suara.js
- js/update.js
- js/sinkron.js
- js/halaman.js
- js/apk.js
- js/notif-bersih.js
- js/wa-tampilan.js
- js/wa-pesan.js
- js/baru.js

gabung.html = halaman tamu untuk tautan panggilan. Ikutkan di hosting web dan di dalam APK.
- js/layar.js (dimuat sebelum js/baru.js; dipakai juga oleh gabung.html)
- js/media.js (setelah js/baru.js)
- js/fitur.js (setelah js/media.js)
- js/profil.js (setelah js/fitur.js)
- js/ulang.js (setelah js/profil.js)
- js/admin2.js (setelah js/ulang.js)
- js/admin3.js (setelah js/admin2.js)
- js/suara-layar.js (setelah js/admin3.js)
- js/campur.js lalu js/suara-hp.js (setelah js/suara-layar.js): tombol "Suara HP". campur.js juga dimuat VoiceService, jadi wajib ikut di APK.
- js/admin4.js (setelah js/suara-hp.js)
- js/beranda.js (setelah js/admin4.js)
- js/saluran.js, js/kontak-hp.js, js/notif-email.js (paling akhir)

Server untuk saluran, kontak HP, dan email: jalankan sql/fitur-sedang.sql, lalu deploy supabase/functions/notif-email (verify_jwt=false) dengan rahasia SKRIP_EMAIL_URL dan SKRIP_EMAIL_TOKEN (skrip: supabase/google-apps-script.gs), atau BREVO_API_KEY dan EMAIL_PENGIRIM.
- js/perbaikan.js (paling akhir): panggilan macet, penonton status, foto bot. Jalankan sql/penonton-saluran-bot.sql.

Berkas di native/ dan engine.js ikut terbungkus di APK: setelah diubah, APK harus di-build ulang.
- js/nobar.js (setelah js/tambahan.js): ruang nonton YouTube dan musik bersama. Cukup deploy web; tidak perlu SQL atau build ulang APK. Realtime harus mengizinkan channel publik.
- js/game.js (setelah js/nobar.js): game suit dan dadu di menu titik tiga. Koin disimpan di HP.
- js/coret.js (setelah js/game.js): papan coret bareng.
- js/ikon-app.js + native/IkonPlugin.java + native/pasang_ikon.py: ganti ikon. apk.yml harus menjalankan pasang_ikon.py.
- sql/skor-game.sql: jalankan sekali untuk peringkat koin game.
- js/premium.js (setelah js/ikon-app.js): stiker bergerak (gambar dari internet).
- js/mewah.js (setelah js/premium.js): tema, animasi, toko bingkai/gelembung, efek layar. sql/hiasan.sql supaya hiasan terlihat orang lain.
- font/noto-emoji.woff2: emoji Noto Color Emoji (OFL). Ikut dibundel ke APK.
- js/geser.js: geser antar tab di beranda.

- js/mabar.js (paling akhir): mabar onmic Tebak Kata & Adu Hitung, hadiah koin, streak api. Streak butuh sql/streak-api.sql (jalankan sekali).
- main.html: Empat Sejajar dan Kotak-kotak 2 pemain, bisa dibuka tamu tanpa akun. Ikutkan di hosting web.
- perang.html: Zona Terakhir (battle royale 2D, sampai 6 pemain + bot). Ikutkan di hosting web.
- js/hub.js: halaman Game (semua game jadi satu), dimuat setelah mabar.js.
- Pencarian YouTube Music: deploy supabase/functions/yt-musik (index.ts + baca.js, verify_jwt=false), lalu deploy web. Tidak perlu build ulang APK.

## Playlist YouTube Music (js/playlist.js)
1. Deploy supabase/functions/yt-playlist (index.ts + baca.js, verify_jwt=false). Tautan playlist langsung jalan.
2. Untuk "Sambungkan akun", di https://console.cloud.google.com:
   - buat project, aktifkan "YouTube Data API v3";
   - Google Auth Platform: isi layar persetujuan (External), tambahkan akunmu di Audience > Test users;
   - Clients > Create client > "TVs and Limited Input devices".
3. Supabase > Edge Functions > Secrets: isi YT_CLIENT_ID dan YT_CLIENT_SECRET.
Selama status aplikasi Google masih "Testing", hanya test user yang bisa menyambung, dan sambungan habis tiap 7 hari.
- js/auvalys.js (sebelum js/playlist.js): impor/ekspor cadangan Auvalys. Cukup deploy web.
