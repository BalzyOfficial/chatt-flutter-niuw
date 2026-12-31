// Stiker bergerak (Noto Animated Emoji, CC BY 4.0).
document.head.insertAdjacentHTML('beforeend', `<style>
img.prem{width:130px;height:130px;max-width:100%;object-fit:contain;pointer-events:none}
#stickers button img.prem{width:56px;height:56px}
#stickers .prem-judul{width:100%;font-size:12px;opacity:.7;padding:6px 2px 0}
</style>`);

{
  /* ---------- Stiker premium ---------- */
  const PREMIUM = ['1f602', '1f923', '1f970', '1f60d', '1f618', '1f60e', '1f973', '1f62d', '1f97a', '1f621', '1f92f', '1f914',
    '1f644', '1f634', '1f631', '1f480', '1f921', '1f47b', '2764_fe0f', '1f494', '1f525', '1f389', '1f44d', '1f44f', '1f64f', '1f680'];
  const judul = el('small', 'prem-judul', 'Premium bergerak');
  $('stickers').append(judul);
  for (const kode of PREMIUM) {
    const nama = 'prem-' + kode;
    // cukup didaftarkan ke STICKERS: tampilan pesan stiker yang lama ikut memakainya
    STICKERS[nama] = `<img class="prem" src="https://fonts.gstatic.com/s/e/notoemoji/latest/${kode}/512.webp" alt="Stiker" loading="lazy">`;
    const b = btn('', () => { if (!other) return; send('sticker', nama); $('stickers').hidden = true; });
    b.innerHTML = STICKERS[nama];
    b.setAttribute('aria-label', 'Stiker premium');
    b.querySelector('img').onerror = () => { b.hidden = true; };
    $('stickers').append(b);
  }
}
