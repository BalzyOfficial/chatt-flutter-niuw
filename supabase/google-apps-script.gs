// Tempel di script.google.com, ganti TOKEN, lalu Deploy > Web app (Execute as: Me, Who has access: Anyone).
// Jangan ikut-kan TOKEN asli di APK atau repositori.
const TOKEN = 'ganti-dengan-teks-acak-panjang';

function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  if (TOKEN.indexOf('ganti-') === 0 || d.token !== TOKEN) return ContentService.createTextOutput('ditolak');
  MailApp.sendEmail(d.to, d.subject, d.text, { name: 'Obrol' });
  return ContentService.createTextOutput('ok');
}
