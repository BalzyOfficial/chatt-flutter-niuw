// Pengaturan dan profil sebagai halaman penuh (bukan pop-up)
document.head.insertAdjacentHTML('beforeend', `<style>
#settingspage,#halaman{position:fixed;inset:0;max-width:640px;margin:auto;display:flex;flex-direction:column;overflow:auto;background:var(--bg);color:var(--ink);padding-bottom:env(safe-area-inset-bottom)}
#halaman{z-index:11}
#settingspage header,#halaman header{flex:none;position:sticky;top:0;z-index:1;padding-top:calc(env(safe-area-inset-top) + 10px)}
.hal-back{background:none;color:#fff;font-size:30px;padding:0 10px}
.hal-kartu,.hal-item{flex:none;width:100%;justify-content:flex-start;text-align:left;background:none;border-radius:0;gap:16px;border-bottom:1px solid var(--line)}
.hal-kartu{padding:18px 16px}.hal-kartu .ava{width:66px;height:66px;font-size:28px;background-size:cover}
.hal-item{padding:16px 20px}.hal-item .hal-ikon{width:28px;display:grid;place-items:center}
.hal-kartu span,.hal-item span{min-width:0}.hal-kartu small,.hal-item small{display:block;opacity:.6;font-size:13px}
.hal-kartu b{display:block;font-size:20px}
.hal-isi{display:flex;flex-direction:column;gap:14px;padding:18px}
.hal-isi>*{flex:none}
.hal-isi .hal-foto{align-self:center;width:128px;height:128px;font-size:52px;background-size:cover}
.hal-isi .opt{padding:12px 0;border-bottom:1px solid var(--line)}
</style>`);
{
  const view = el('section');
  view.id = 'halaman';
  view.hidden = true;
  document.body.append(view);
  const toneRows = [...$('pdlg').querySelectorAll('.opt')].filter(x => x !== seenRow);

  const head = (title, close) => {
    const h = el('header');
    const back = isiIkon(btn('', close, 'hal-back'), 'back');
    back.setAttribute('aria-label', 'Kembali');
    h.append(back, el('b', '', title));
    return h;
  };
  const show_ = (title, ...nodes) => {
    const body = el('div', 'hal-isi');
    body.append(...nodes);
    view.replaceChildren(head(title, () => view.hidden = true), body);
    view.hidden = false;
  };
  const item = (icon, title, sub, fn) => {
    const b = btn('', fn, 'hal-item'), text = el('span');
    text.append(el('b', '', title), el('small', '', sub));
    b.append(isiIkon(el('span', 'hal-ikon'), icon), text);
    return b;
  };

  async function profilePageSelf() {
    await loadNames([me]);
    const photo = ava(me);
    photo.classList.add('hal-foto');
    const file = el('label', 'file', 'Ganti foto profil');
    const input = Object.assign(el('input'), { type: 'file', accept: 'image/*', hidden: true });
    file.append(input);
    input.onchange = async () => {
      const f = input.files[0];
      const path = f && await put('avatar', await shrink(f, 320));
      if (!path) return;
      await saveProfile({ avatar: path });
      profilePageSelf();
      if (!settingsPage.hidden) openSettings();
    };
    const bio = Object.assign(el('input'), { maxLength: 140, placeholder: 'Info / bio', value: profs[me]?.bio || '' });
    const user = (await db.auth.getSession()).data.session?.user;
    show_('Profil', photo, file, el('small', '', 'Username'), el('b', '', '@' + (user?.user_metadata?.username || '')),
      el('small', '', 'Bio'), bio, btn('Simpan', async () => {
        await saveProfile({ bio: bio.value.trim() });
        if (!settingsPage.hidden) openSettings();
      }, 'go'));
  }
  $('prof').onclick = profilePageSelf;

  const lookBefore = lookMenu;
  lookMenu = () => {
    const keep = modal;
    modal = (title, ...nodes) => show_('Tampilan', ...nodes);
    try { lookBefore(); } finally { modal = keep; }
  };

  openSettings = () => {
    const card = btn('', profilePageSelf, 'hal-kartu'), text = el('span'), photo = ava(me);
    const name = $('myname').textContent.replace(/^Obrol /, '');
    text.append(el('b', '', name), el('small', '', profs[me]?.bio || 'Ketuk untuk ubah profil'));
    card.append(photo, text);
    settingsPage.replaceChildren(head('Pengaturan', () => settingsPage.hidden = true), card,
      item('lock', 'Privasi', 'Online dan terakhir dilihat', () => show_('Privasi', seenRow)),
      item('palette', 'Tampilan', 'Tema, warna, wallpaper, huruf', () => lookMenu()),
      item('bell', 'Notifikasi dan suara', 'Nada pesan dan nada dering', () => show_('Notifikasi dan suara', ...toneRows)),
      item('smile', 'Stiker', 'Buka stiker di chat', () => { if (!other) return toast('Buka salah satu chat dulu.', false); settingsPage.hidden = true; $('stk').click(); }),
      item('out', 'Keluar dari akun', 'Akhiri sesi di HP ini', () => modal(el('b', '', 'Keluar dari akun?'), btn('Keluar', () => $('logout').click(), 'go'))));
    settingsPage.hidden = false;
  };
}
