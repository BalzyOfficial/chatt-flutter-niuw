// Gulir ala WhatsApp, pesan tetap terlihat saat keyboard muncul, dan centang di daftar chat
document.head.insertAdjacentHTML('beforeend', `<style>
#room{height:min(100%,calc(var(--app-height,100dvh) - env(safe-area-inset-top) - env(safe-area-inset-bottom)))!important}
#down{position:absolute;right:14px;z-index:3;width:44px;height:44px;padding:0;border-radius:50%;background:var(--card);box-shadow:0 2px 8px #0005;font-size:22px}
#down b{position:absolute;top:-6px;right:-4px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#00a884;color:#fff;font-size:12px;line-height:20px}
.row small .tick{margin:0 4px 0 0}
</style>`);
{
  const log = $('log'), down = Object.assign(el('button'), { id: 'down', type: 'button', hidden: true });
  down.setAttribute('aria-label', 'Ke pesan terbaru');
  $('room').append(down);
  let stick = true, fresh = 0, incoming = null;

  const paintDown = () => {
    down.hidden = stick;
    if (stick) { fresh = 0; return; }
    isiIkon(down, 'down');
    if (fresh) down.append(el('b', '', fresh > 99 ? '99+' : String(fresh)));
    down.style.bottom = ($('room').clientHeight - log.offsetTop - log.offsetHeight + 12) + 'px';
  };
  const toBottom = () => { stick = true; log.scrollTop = log.scrollHeight; paintDown(); };
  log.addEventListener('scroll', () => { stick = log.scrollHeight - log.scrollTop - log.clientHeight < 80; paintDown(); }, { passive: true });
  down.onclick = toBottom;
  // keyboard muncul / kotak ketik membesar: tinggi daftar berubah, tetap tempel di bawah
  new ResizeObserver(() => { if (stick) log.scrollTop = log.scrollHeight; else paintDown(); }).observe(log);
  // foto/video yang baru termuat menambah tinggi
  ['load', 'loadedmetadata'].forEach(n => log.addEventListener(n, () => { if (stick) log.scrollTop = log.scrollHeight; }, true));

  const receiveScroll = receive;
  receive = async m => {
    if (m.sender !== me && !msgs.some(x => x.id === m.id)) incoming = m.id;
    await receiveScroll(m);
  };
  const bubbleScroll = bubble;
  bubble = m => {
    const top = log.scrollTop, isNew = m.id === incoming;
    bubbleScroll(m);
    if (!isNew) return;
    incoming = null;
    if (stick) return;
    log.scrollTop = top;
    fresh++;
    paintDown();
  };
  const openScroll = open;
  open = id => { openScroll(id); toBottom(); };

  // centang pesan terakhir langsung terlihat di daftar chat
  const listTicks = renderList;
  renderList = () => {
    listTicks();
    const last = new Map();
    msgs.forEach(m => { if (!hidden.has(m.id) && !(last.get(partner(m))?.id > m.id)) last.set(partner(m), m); });
    $('list').querySelectorAll('[data-chat]').forEach(r => {
      const m = last.get(r.dataset.chat);
      if (!m || m.sender !== me || r.dataset.chat === me || ['system', 'call'].includes(m.type)) return;
      r.querySelector('small').insertAdjacentHTML('afterbegin', tickSvg(m.group_id ? allRead(m) : !!m.read_at));
    });
  };
  const updatedList = updated;
  updated = m => { updatedList(m); renderList(); };
}
