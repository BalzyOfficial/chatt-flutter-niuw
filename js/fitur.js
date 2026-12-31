// Format teks, pesan siaran, ekspor chat, dan kunci PIN.
gaya(`
#kunci{position:fixed;inset:0;z-index:100;background:var(--bg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px}
body:has(#call:not([hidden])) #kunci{display:none}
#kunci input{text-align:center;font-size:24px;letter-spacing:8px;width:200px}
.pilih{display:flex;gap:10px;align-items:center;width:100%;padding:8px 4px}.pilih input{width:20px;height:20px;flex:none}
`);

/* *tebal* _miring_ ~coret~ */
{
  const pola = /(?<![\p{L}\p{N}])([*_~])(?=\S)([^\n]*?\S)\1(?![\p{L}\p{N}])/u, tag = { '*': 'b', '_': 'i', '~': 's' };
  const format = teks => {
    const m = teks.match(pola);
    if (!m) return [teks];
    const x = el(tag[m[1]]);
    x.append(...format(m[2]));
    return [teks.slice(0, m.index), x, ...format(teks.slice(m.index + m[0].length))];
  };
  const lama = bubble;
  bubble = m => {
    if (hidden.has(m.id)) return;
    lama(m);
    const d = $('log').querySelector(`[data-id="${m.id}"]`);
    if (!d || m.type !== 'text' || m.deleted_at) return;
    const w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT), daftar = [];
    while (w.nextNode()) if (!w.currentNode.parentElement.closest('a,small,button,.who') && pola.test(w.currentNode.textContent)) daftar.push(w.currentNode);
    daftar.forEach(n => n.replaceWith(...format(n.textContent)));
  };
}

const daftarChat = () => [...new Set([...$('list').querySelectorAll('.row[data-chat]')].map(r => r.dataset.chat))].filter(id => id !== me);

/* Pesan siaran: satu pesan ke banyak kontak, masing-masing lewat chat pribadi */
function siaran() {
  const baris = daftarChat().filter(id => !groups.has(id)).map(id => {
    const l = el('label', 'pilih'), c = Object.assign(el('input'), { type: 'checkbox', value: id });
    l.append(c, el('span', '', names[id] || '?'));
    return l;
  });
  const teks = Object.assign(el('textarea'), { placeholder: 'Tulis pesan siaran…', maxLength: 4000 });
  const kirimSemua = btn('Kirim', async () => {
    const tujuan = baris.map(l => l.firstChild).filter(c => c.checked).map(c => c.value), isi = teks.value.trim();
    if (!tujuan.length || !isi) return toast('Pilih kontak dan tulis pesannya.');
    $('mdlg').close();
    for (const id of tujuan) await send('text', isi, id);
    toast(`Siaran ke ${tujuan.length} kontak selesai.`, false);
  }, 'go');
  modal(el('b', '', 'Pesan siaran'), ...baris, teks, kirimSemua);
}

/* Ekspor chat sebagai teks (1000 pesan terakhir) */
async function ekspor(id) {
  const q = db.from('messages').select().order('id', { ascending: false }).limit(1000);
  const { data, error } = await (groups.has(id) ? q.eq('group_id', id) : q.or(`and(sender.eq.${me},receiver.eq.${id}),and(sender.eq.${id},receiver.eq.${me})`));
  if (error) return toast('Gagal mengambil chat.');
  await loadNames(data.map(m => m.sender));
  const teks = data.reverse().filter(m => !hidden.has(m.id) && !m.deleted_at && !m.view_once)
    .map(m => `[${new Date(m.created_at).toLocaleString('id-ID')}] ${m.sender === me ? 'Saya' : names[m.sender] || '?'}: ${m.type === 'text' ? m.body : `<${m.type}>`}`).join('\n');
  const share = window.Capacitor?.Plugins?.Share;
  modal(el('b', '', `${data.length} pesan siap diekspor`),
    btn('Bagikan', () => (share ? share.share({ text: teks }) : navigator.share ? navigator.share({ text: teks }) : Promise.reject()).catch(() => toast('Tidak bisa dibagikan, pakai Salin.'))),
    btn('Salin', () => navigator.clipboard.writeText(teks).then(() => toast('Disalin.', false))));
}

/* Kunci PIN (mengunci layar aplikasi, bukan mengenkripsi data) */
const KUNCI = 'obrolPin';
const acak = async pin => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('obrol:' + pin))), x => x.toString(16).padStart(2, '0')).join('');
const simpanan = () => { try { return localStorage.getItem(KUNCI); } catch { return null; } };
const inputPin = () => Object.assign(el('input'), { type: 'password', inputMode: 'numeric', maxLength: 6, placeholder: 'PIN' });
function kunci() {
  if (!simpanan() || $('kunci')) return;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  document.activeElement?.blur();
  const layar = el('div'), input = inputPin();
  layar.id = 'kunci';
  input.oninput = async () => {
    if (input.value.length >= 4 && await acak(input.value) === simpanan()) layar.remove();
    else if (input.value.length === 6) { input.value = ''; toast('PIN salah.'); }
  };
  layar.append(el('b', '', '🔒 Obrol terkunci'), input, btn('Lupa PIN (keluar akun)', async () => {
    await db.auth.signOut();
    localStorage.removeItem(KUNCI);
    location.reload();
  }));
  document.body.append(layar);
}
function aturPin() {
  if (simpanan()) return menu([['Matikan kunci PIN', () => { localStorage.removeItem(KUNCI); toast('Kunci PIN dimatikan.', false); }]]);
  const input = inputPin();
  modal(el('b', '', 'Buat PIN (4–6 angka)'), input, btn('Aktifkan', async () => {
    if (!/^\d{4,6}$/.test(input.value)) return toast('PIN harus 4–6 angka.');
    localStorage.setItem(KUNCI, await acak(input.value));
    $('mdlg').close();
    toast('Kunci PIN aktif.', false);
  }, 'go'));
}
{
  let pergi = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pergi = Date.now();
    else if (pergi && Date.now() - pergi > 60000 && !call) kunci();
  });
  kunci();
  const menuLama = toggleMore;
  toggleMore = () => {
    menuLama();
    const item = (nama, fn) => btn(nama, () => { closeMore(); fn(); });
    moremenu.append(item('Pesan siaran', siaran),
      item('Ekspor chat', () => menu(daftarChat().map(id => [names[id] || '?', () => ekspor(id)]))),
      item('Kunci PIN', aturPin));
  };
}
