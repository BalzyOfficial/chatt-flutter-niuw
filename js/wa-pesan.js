// Diteruskan, pesan berbintang, pilih banyak, pratinjau tautan, dan simpan ke HP.
document.head.insertAdjacentHTML('beforeend', `<style>
.fwd{display:flex!important;align-items:center;gap:4px;font-size:12px;font-style:italic;opacity:.65}.fwd .i{width:14px;height:14px}
.msg small .i{display:inline;width:12px;height:12px;margin-right:4px;vertical-align:-1px;fill:currentColor}
.msg a.url{color:#027eb5}
.lp{display:flex;gap:8px;align-items:center;background:#8882;border-radius:8px;padding:6px;margin-bottom:4px;text-decoration:none;color:inherit;max-width:300px}
.lp img{width:64px;height:64px;object-fit:cover;border-radius:6px;flex:none}
.lp div{min-width:0;font-size:13px}.lp div>*{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lp small{margin:0;text-align:left}
#lpbar{display:flex;gap:8px;align-items:center;padding:6px 10px;background:var(--soft)}#lpbar .lp{flex:1;min-width:0;margin:0}
.msg.dipilih{outline:3px solid #00a884;filter:brightness(.92)}
#pilih{position:absolute;left:0;right:0;top:0;z-index:4;background:var(--bar);color:#fff;gap:2px}
#full>button.simpan{left:auto;right:10px}
</style>`);
const isNative = !!window.Capacitor?.isNativePlatform?.();

/* ---------- Simpan media dan file ke HP ---------- */
const canSave = m => ['image', 'video', 'audio', 'file'].includes(m.type) && !m.deleted_at && !m.view_once;
async function saveMedia(m) {
  if (!canSave(m)) return;
  const name = m.file_name || `obrol-${m.id}`;
  const { data } = await db.storage.from('media').createSignedUrl(m.body, 600, isNative ? undefined : { download: name });
  if (!data) return toast('File tidak bisa diunduh.');
  if (!isNative) return Object.assign(document.createElement('a'), { href: data.signedUrl }).click();
  try {
    toast('Menyimpan…', false);
    const { folder } = await Capacitor.Plugins.ObrolCall.save({ url: data.signedUrl, name, kind: m.type });
    toast('Tersimpan di ' + folder, false);
  } catch { saveFile_(data.signedUrl, name); } // Android lama: lewat menu bagikan
}
// saveFile_ diisi apk.js (menu bagikan Android)
var saveFile_ = window.saveFile_ || (() => toast('Gagal menyimpan file.'));
download_ = saveMedia;
$('log').addEventListener('click', e => {
  const d = e.target.closest('.msg'), m = d && msgs.find(x => String(x.id) === d.dataset.id);
  if (!m || !canSave(m) || !$('full') || $('full').querySelector('.simpan')) return;
  $('full').append(isiIkon(btn('', () => saveMedia(m), 'simpan'), 'download', 'Simpan'));
});

/* ---------- Teruskan ---------- */
const canForward = m => !['call', 'system'].includes(m.type) && !m.deleted_at && !m.view_once;
function forwardMany(list) {
  const items = list.filter(canForward);
  if (!items.length) return toast('Pesan ini tidak bisa diteruskan.', false);
  const ids = [...new Set([...msgs.map(partner), ...groups.keys(), ...saved.keys()])].filter(id => names[id]);
  menu(ids.map(id => ['Ke ' + names[id], async () => {
    for (const m of items) {
      let body = m.body;
      if (isMedia(m)) {
        const { data } = await db.storage.from('media').download(m.body);
        body = data && await put(id, data);
      }
      if (body) await send(m.type, body, id, { forwarded: true, ...(m.file_name && { file_name: m.file_name }), ...(m.preview && { preview: m.preview }) });
    }
    toast('Pesan diteruskan.', false);
  }]));
}
forward = m => forwardMany([m]);

/* ---------- Pesan berbintang ---------- */
const starred = new Set();
async function setStar(list, on) {
  const ids = list.map(m => m.id);
  const { error } = on
    ? await db.from('starred_messages').upsert(ids.map(message_id => ({ owner: me, message_id })), { onConflict: 'owner,message_id', ignoreDuplicates: true })
    : await db.from('starred_messages').delete().eq('owner', me).in('message_id', ids);
  if (error) return toast('Gagal menyimpan bintang.');
  ids.forEach(id => on ? starred.add(id) : starred.delete(id));
  redraw();
}
async function starPage() {
  if (!starred.size) return modal(el('b', '', 'Pesan berbintang'), el('p', '', 'Belum ada. Tahan sebuah pesan lalu pilih "Beri bintang".'));
  const { data, error } = await db.from('messages').select().in('id', [...starred]).order('id', { ascending: false });
  if (error) return toast('Gagal memuat.');
  const list = data.filter(m => !hidden.has(m.id) && !m.deleted_at);
  await loadNames(list.flatMap(m => [partner(m), m.sender]));
  modal(el('b', '', 'Pesan berbintang'), ...list.map(m => {
    const b = btn('', () => jump(m), 'hit');
    b.append(el('small', '', `${names[partner(m)] || '?'}, ${new Date(m.created_at).toLocaleDateString('id')}`),
      el('span', '', m.view_once ? 'Media sekali lihat' : m.type === 'text' ? m.body.slice(0, 80) : label(m)));
    return b;
  }));
}
{
  const moreStar = toggleMore;
  toggleMore = () => { moreStar(); moremenu.append(btn('Pesan berbintang', () => { closeMore(); starPage(); })); };
}
db.auth.getSession().then(async ({ data: { session } }) => {
  if (!session) return;
  const { data } = await db.from('starred_messages').select('message_id');
  (data || []).forEach(x => starred.add(x.message_id));
  if (starred.size) redraw();
});

/* ---------- Pilih banyak pesan ---------- */
const picked = new Set();
const pickedList = () => msgs.filter(m => picked.has(m.id));
function endSelect() {
  picked.clear();
  $('pilih')?.remove();
  $('log').querySelectorAll('.dipilih').forEach(d => d.classList.remove('dipilih'));
}
async function deleteMine(list) {
  const { error } = await db.from('hidden_messages').upsert(list.map(m => ({ message_id: m.id })), { ignoreDuplicates: true });
  if (error) return toast(error.message);
  list.forEach(m => hidden.add(m.id));
  redraw();
}
async function deleteAll(list) {
  for (const m of list) {
    const file = (isMedia(m) || m.view_once) && m.body;
    const { error } = await db.rpc('delete_message', { mid: m.id });
    if (error) return toast(error.message);
    if (file) db.storage.from('media').remove([file]);
    updated({ ...m, type: 'text', body: 'Pesan ini dihapus', deleted_at: new Date().toISOString() });
  }
}
function paintSelect() {
  if (!picked.size) return endSelect();
  let bar_ = $('pilih');
  if (!bar_) { bar_ = el('header'); bar_.id = 'pilih'; $('room').append(bar_); }
  const list = pickedList();
  const act = (icon, title, fn) => { const b = isiIkon(btn('', fn), icon); b.setAttribute('aria-label', title); b.title = title; return b; };
  const done = fn => () => { const items = pickedList(); endSelect(); fn(items); };
  const nodes = [act('close', 'Batal', endSelect), el('b', '', String(picked.size)),
    act('star', 'Bintangi', done(items => setStar(items, !items.every(m => starred.has(m.id))))),
    act('trash', 'Hapus', done(items => {
      const options_ = [['Hapus untuk saya', () => deleteMine(items)]];
      if (items.every(m => m.sender === me && !m.deleted_at && m.type !== 'system')) options_.push(['Hapus untuk semua', () => deleteAll(items)]);
      menu(options_);
    }))];
  if (list.some(m => m.type === 'text' && !m.deleted_at)) nodes.push(act('copy', 'Salin', done(items => navigator.clipboard.writeText(items.filter(m => m.type === 'text' && !m.deleted_at).map(m => m.body).join('\n')).then(() => toast('Disalin.', false)))));
  if (list.some(canSave)) nodes.push(act('download', 'Simpan ke HP', done(async items => { for (const m of items.filter(canSave)) await saveMedia(m); })));
  if (list.some(canForward)) nodes.push(act('forward', 'Teruskan', done(forwardMany)));
  bar_.replaceChildren(...nodes);
}
function pick_(id) {
  picked.has(id) ? picked.delete(id) : picked.add(id);
  $('log').querySelector(`[data-id="${id}"]`)?.classList.toggle('dipilih', picked.has(id));
  paintSelect();
}
// selama memilih: ketukan hanya menandai, tidak membuka media atau menu
['pointerdown', 'touchstart', 'contextmenu', 'click'].forEach(type => $('log').addEventListener(type, e => {
  if (!picked.size) return;
  e.stopPropagation();
  if (type === 'contextmenu') e.preventDefault();
  if (type !== 'click') return;
  e.preventDefault();
  const d = e.target.closest('.msg');
  if (d) pick_(Number(d.dataset.id));
}, { capture: true, passive: type === 'touchstart' }));
{
  const openSel = open, backSel = $('back').onclick, optionsSel = options;
  open = id => { endSelect(); openSel(id); };
  $('back').onclick = () => picked.size ? endSelect() : backSel();
  options = m => {
    optionsSel(m);
    const add = (text, fn) => $('mdlg').firstChild.lastElementChild.before(btn(text, () => { $('mdlg').close(); fn(); }));
    add('Pilih', () => pick_(m.id));
    if (m.type !== 'system' && !m.deleted_at) add(starred.has(m.id) ? 'Hapus bintang' : 'Beri bintang', () => setStar([m], !starred.has(m.id)));
    if (canSave(m)) add('Simpan ke HP', () => saveMedia(m));
  };
}

/* ---------- Pratinjau tautan ---------- */
const URL_RE = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]]/i;
function card(p) {
  const a = Object.assign(el('a', 'lp'), { href: p.url, target: '_blank', rel: 'noopener' }), text = el('div');
  if (typeof p.image === 'string' && p.image.startsWith('data:image/')) a.append(Object.assign(el('img', 'st'), { src: p.image, alt: '' }));
  text.append(el('b', '', p.title), el('small', '', p.description || ''), el('small', '', new URL(p.url).hostname));
  a.append(text);
  return a;
}
// hanya di APK: browser biasa tidak boleh membaca situs lain
async function fetchPreview(url) {
  const http = Capacitor.Plugins.CapacitorHttp;
  const opt = { connectTimeout: 4000, readTimeout: 4000 };
  const page_ = await http.get({ ...opt, url, responseType: 'text', headers: { Accept: 'text/html' } });
  if (page_.status !== 200 || typeof page_.data !== 'string') return null;
  const doc = new DOMParser().parseFromString(page_.data.slice(0, 300000), 'text/html');
  const meta = key => doc.querySelector(`meta[property="${key}"],meta[name="${key}"]`)?.content?.trim() || '';
  const title = (meta('og:title') || doc.title || '').trim().slice(0, 150);
  if (!title) return null;
  const preview = { url, title, description: (meta('og:description') || meta('description')).slice(0, 200) };
  try {
    const src = meta('og:image') && new URL(meta('og:image'), page_.url || url).href;
    if (src?.startsWith('https://')) {
      const img = await http.get({ ...opt, url: src, responseType: 'blob' });
      const blob = await (await fetch('data:image/jpeg;base64,' + img.data)).blob();
      const small = await shrink(blob, 160);
      const data = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(small); });
      if (data.length < 24000) preview.image = data;
    }
  } catch {} // tanpa gambar pun tidak apa-apa
  return preview;
}
{
  $('bar').insertAdjacentHTML('beforebegin', '<div id="lpbar" hidden></div>');
  let draft = null, wanted = '', skipped = '', timer;
  const clear = () => { draft = null; wanted = ''; clearTimeout(timer); $('lpbar').hidden = true; };
  $('text').addEventListener('input', () => {
    const url = $('text').value.match(URL_RE)?.[0] || '';
    if (!isNative || !url || url === skipped) return clear();
    if (url === wanted) return;
    clear();
    wanted = url;
    timer = setTimeout(async () => {
      const p = await fetchPreview(url).catch(() => null);
      if (!p || wanted !== url) return;
      draft = p;
      const shown = card(p);
      shown.removeAttribute('href');
      const x = isiIkon(btn('', () => { skipped = url; clear(); }), 'close');
      x.setAttribute('aria-label', 'Hapus pratinjau');
      $('lpbar').replaceChildren(shown, x);
      $('lpbar').hidden = false;
    }, 600);
  });
  const sendPreview = send, openPreview = open;
  send = (type, body, to = other, extra) => {
    if (type === 'text' && draft && body.includes(draft.url)) { extra = { ...extra, preview: draft }; clear(); }
    return sendPreview(type, body, to, extra);
  };
  $('bar').addEventListener('submit', () => { clear(); skipped = ''; });
  open = id => { clear(); openPreview(id); };
}

/* ---------- Tampilan di gelembung ---------- */
function linkify(node) {
  [...node.childNodes].forEach(n => {
    if (n.nodeType === 1 && n.tagName !== 'A') return linkify(n);
    if (n.nodeType !== 3 || !URL_RE.test(n.textContent)) return;
    const parts = n.textContent.split(new RegExp(`(${URL_RE.source})`, 'i'));
    n.replaceWith(...parts.map((part, i) => i % 2 ? Object.assign(el('a', 'url', part), { href: part, target: '_blank', rel: 'noopener' }) : part));
  });
}
{
  const bubbleWa = bubble;
  bubble = m => {
    if (hidden.has(m.id)) return;
    bubbleWa(m);
    const d = $('log').lastChild;
    if (picked.has(m.id)) d.classList.add('dipilih');
    if (starred.has(m.id)) d.querySelector(':scope>small')?.insertAdjacentHTML('afterbegin', ikon('star'));
    if (m.deleted_at) return;
    if (m.type === 'text') {
      const span = d.querySelector(':scope>span:not(.who,.quote)');
      if (span) linkify(span);
      const p = m.preview;
      if (span && p?.title && /^https?:\/\//i.test(p.url) && m.body.includes(p.url)) span.before(card(p));
    }
    if (m.forwarded) {
      const tag = isiIkon(el('span', 'fwd'), 'forward', 'Diteruskan');
      d.querySelector(':scope>.who') ? d.querySelector(':scope>.who').after(tag) : d.prepend(tag);
    }
  };
}
