const hidden = new Set();
document.head.insertAdjacentHTML('beforeend', `<style>.msg,#stickers button{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}#mdlg button,#mdlg input{flex:none}#canvas{width:100%;max-width:256px;margin:auto;background:#8883;border-radius:12px}</style>`);
document.body.insertAdjacentHTML('beforeend', `<dialog id="mdlg"><div class="card"></div></dialog>`);
function modal(...nodes) {
  const cancel = isiIkon(btn('', () => $('mdlg').close(), 'tutupx'), 'close');
  cancel.setAttribute('aria-label', 'Batal');
  $('mdlg').firstChild.replaceChildren(...nodes, cancel);
  if (!$('mdlg').open) $('mdlg').showModal();
}
const menu = items => modal(...items.map(([text, fn]) => btn(text, () => { $('mdlg').close(); fn(); })));
function hold(node, fn) {
  let timer, held;
  const fire = () => { clearTimeout(timer); held = true; fn(); };
  node.addEventListener('pointerdown', () => { held = false; timer = setTimeout(fire, 550); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => node.addEventListener(t, () => clearTimeout(timer)));
  node.addEventListener('contextmenu', e => { e.preventDefault(); fire(); });
  node.addEventListener('click', e => { if (held) { e.preventDefault(); e.stopImmediatePropagation(); held = false; } }, true);
}

function redraw() {
  renderList();
  if (!other) return;
  const top = $('log').scrollTop;
  gambarChat(other);
  $('log').scrollTop = top;
}
const isMedia = m => ['image', 'video', 'audio', 'file'].includes(m.type) || (m.type === 'sticker' && m.body.includes('/'));

function forward(m) {
  const ids = [...new Set([...msgs.map(partner), ...groups.keys(), ...saved.keys()])].filter(id => names[id]);
  menu(ids.map(id => ['Ke ' + names[id], async () => {
    let body = m.body;
    if (isMedia(m)) {
      const { data } = await db.storage.from('media').download(m.body);
      body = data && await put(id, data);
    }
    if (body) { await send(m.type, body, id, m.file_name ? { file_name: m.file_name } : undefined); toast('Pesan diteruskan.', false); }
  }]));
}
function editText(m) {
  const input = Object.assign(el('input'), { value: m.body, maxLength: 4000 });
  modal(el('b', '', 'Edit pesan'), input, btn('Simpan', async () => {
    const text = input.value.trim();
    if (!text) return toast('Pesan tidak boleh kosong.');
    const { error } = await db.rpc('edit_message', { mid: m.id, new_body: text });
    if (error) return toast(error.message);
    $('mdlg').close();
    updated({ ...m, body: text, edited_at: new Date().toISOString() });
  }, 'go'));
}
function options(m) {
  const items = [];
  if (!m.deleted_at) {
    if (m.type === 'text') items.push(['Salin', () => navigator.clipboard.writeText(m.body).then(() => toast('Disalin.', false))]);
    if (m.type !== 'call') items.push(['Teruskan', () => forward(m)]);
    if (m.type === 'text' && m.sender === me) items.push(['Edit', () => editText(m)]);
    if (m.type === 'sticker' && m.body.includes('/')) items.push(['Edit stiker', () => editSticker(m.body)]);
    if (m.sender === me) items.push(['Hapus untuk semua', async () => {
      const file = isMedia(m) && m.body;
      const { error } = await db.rpc('delete_message', { mid: m.id });
      if (error) return toast(error.message);
      if (file) db.storage.from('media').remove([file]);
      updated({ ...m, type: 'text', body: 'Pesan ini dihapus', deleted_at: new Date().toISOString() });
    }]);
  }
  items.push(['Hapus untuk saya', async () => {
    const { error } = await db.from('hidden_messages').insert({ message_id: m.id });
    if (error) return toast(error.message);
    hidden.add(m.id);
    redraw();
  }]);
  menu(items);
}

async function editSticker(path) {
  const { data } = await db.storage.from('media').download(path);
  if (!data) return toast('Stiker tidak bisa dibuka.');
  const img = await createImageBitmap(data);
  const canvas = Object.assign(el('canvas'), { id: 'canvas', width: 256, height: 256 });
  const input = Object.assign(el('input'), { placeholder: 'Teks stiker', maxLength: 24 });
  let angle = 0, flip = 1;
  const draw = () => {
    const c = canvas.getContext('2d'), k = 256 / Math.max(img.width, img.height);
    c.clearRect(0, 0, 256, 256);
    c.save(); c.translate(128, 128); c.rotate(angle); c.scale(flip, 1);
    c.drawImage(img, -img.width * k / 2, -img.height * k / 2, img.width * k, img.height * k);
    c.restore();
    c.font = 'bold 32px sans-serif'; c.textAlign = 'center'; c.lineJoin = 'round';
    c.lineWidth = 6; c.strokeStyle = '#000'; c.fillStyle = '#fff';
    c.strokeText(input.value, 128, 238, 244); c.fillText(input.value, 128, 238, 244);
  };
  input.oninput = draw;
  modal(el('b', '', 'Edit stiker'), canvas, input,
    btn('Putar', () => { angle += Math.PI / 2; draw(); }),
    btn('Balik', () => { flip = -flip; draw(); }),
    btn('Simpan stiker', () => canvas.toBlob(async blob => {
      const saved_ = await put('sticker', blob);
      if (!saved_) return;
      if (loaded) addSticker(saved_);
      $('mdlg').close();
      toast('Stiker baru disimpan.', false);
    }, 'image/webp', .9), 'go'));
  draw();
}

const prevBubble = bubble, prevUpdated = updated, prevList = renderList, prevAdd = addSticker;
bubble = m => {
  if (hidden.has(m.id)) return;
  prevBubble(m);
  const d = $('log').lastChild;
  if (m.edited_at && !m.deleted_at) d.querySelector('small').prepend('diedit ');
  hold(d, () => options(msgs.find(x => x.id === m.id) || m));
};
renderList = () => { msgs = msgs.filter(m => !hidden.has(m.id)); prevList(); };
updated = m => {
  prevUpdated(m);
  const old = msgs.find(x => x.id === m.id);
  if (!old || (old.edited_at === m.edited_at && old.deleted_at === m.deleted_at)) return;
  Object.assign(old, { type: m.type, body: m.body, edited_at: m.edited_at, deleted_at: m.deleted_at });
  redraw();
};
addSticker = path => {
  prevAdd(path);
  const b = mine.lastChild;
  hold(b, () => menu([['Edit stiker', () => editSticker(path)], ['Hapus stiker', async () => {
    const { error } = await db.storage.from('media').remove([path]);
    if (error) return toast(error.message);
    b.remove();
  }]]));
};
db.auth.getSession().then(async r => r.data.session ? db.from('hidden_messages').select() : {}).then(({ data }) => { (data || []).forEach(h => hidden.add(h.message_id)); if (hidden.size) redraw(); });
