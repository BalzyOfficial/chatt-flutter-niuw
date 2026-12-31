// Geser kiri/kanan di beranda untuk pindah tab (berhenti di ujung).
document.head.insertAdjacentHTML('beforeend', `<style>
#home{touch-action:pan-y}
@media(prefers-reduced-motion:no-preference){
.dari-kanan{animation:dari-kanan .22s ease-out}.dari-kiri{animation:dari-kiri .22s ease-out}
}
@keyframes dari-kanan{from{opacity:.3;transform:translateX(40%)}}
@keyframes dari-kiri{from{opacity:.3;transform:translateX(-40%)}}
</style>`);
{
  const rumah = $('home');
  // bagian yang memang digeser ke samping (deretan filter, dsb.) tidak memindah tab
  const bisaGeserSamping = n => {
    for (; n && n !== rumah; n = n.parentElement)
      if (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true;
    return false;
  };
  let awal = null;
  rumah.addEventListener('touchstart', e => {
    const t = e.touches[0];
    awal = e.touches.length === 1 && !bisaGeserSamping(e.target) && !e.target.closest('input,textarea') ? { x: t.clientX, y: t.clientY, w: Date.now() } : null;
  }, { passive: true });
  rumah.addEventListener('touchcancel', () => { awal = null; }, { passive: true });
  rumah.addEventListener('touchend', e => {
    if (!awal) return;
    const t = e.changedTouches[0], dx = t.clientX - awal.x, dy = t.clientY - awal.y, lama = Date.now() - awal.w;
    awal = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || lama > 800) return;
    const tab = [...rumah.querySelectorAll(':scope>nav button[data-t]')];
    const i = tab.findIndex(b => b.classList.contains('on'));
    const tujuan = tab[i + (dx < 0 ? 1 : -1)]; // di ujung: tidak ada tab, diam saja
    if (i < 0 || !tujuan) return;
    e.preventDefault(); // jangan sampai dianggap ketukan pada baris chat
    tujuan.click();
    const halaman = $(tujuan.dataset.t);
    halaman.classList.remove('dari-kanan', 'dari-kiri');
    void halaman.offsetWidth;
    halaman.classList.add(dx < 0 ? 'dari-kanan' : 'dari-kiri');
  });
}
