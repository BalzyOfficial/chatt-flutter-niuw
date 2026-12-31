// Tombol inline di bawah pesan bot
{
  const pasang = () => $('log').querySelectorAll('[data-id]').forEach(d => {
    const m = msgs.find(x => String(x.id) === d.dataset.id);
    const tanda = JSON.stringify(m?.buttons || null);
    if (!m || (d.dataset.tombol || 'null') === tanda) return;
    d.dataset.tombol = tanda;
    d.querySelector('.kb')?.remove();
    if (!m.buttons) return;
    const kb = el('div', 'kb');
    m.buttons.forEach(baris => {
      const r = el('div');
      r.style.cssText = 'display:flex;gap:4px;margin-top:4px';
      baris.forEach(t => r.append(btn(t.text, () => {
        if (t.url) return /^https:\/\//.test(t.url) && window.open(t.url, '_blank', 'noopener');
        db.functions.invoke('bot', { body: { aksi: 'tekan', pesan: m.id, data: t.callback_data } })
          .then(({ error }) => error && toast('Tombol gagal.'));
      })));
      kb.append(r);
    });
    d.append(kb);
  });
  new MutationObserver(pasang).observe($('log'), { childList: true, subtree: true });
}

// Editor script bot: jalan di Web Worker selama aplikasi terbuka
{
  const inti = (api, berkas, utama) => {
    const h = [], kirim = (m, body) => fetch(api + m, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).then(r => { if (!r.ok) throw Error(r.description); return r.result; });
    const kb = t => t && { inline_keyboard: t.map(b => b.map(([text, v]) => /^https:/.test(v) ? { text, url: v } : { text, callback_data: v })) };
    const bot = {
      command: (c, f) => h.push([u => u.message?.text?.split(/[ @]/)[0] === '/' + c, f]),
      on: (_, f) => h.push([u => u.message, f]),
      action: (d, f) => h.push([u => u.callback_query?.data === d, f])
    };
    (async () => {
      const modul = {};
      const muat = nama => {
        if (modul[nama]) return modul[nama].exports;
        const m = modul[nama] = { exports: {} };
        if (nama.endsWith('.json')) return m.exports = JSON.parse(berkas[nama]);
        const require = tujuan => {
          if (!tujuan.startsWith('.')) throw Error('Library "' + tujuan + '" tidak didukung');
          const jalur = new URL(tujuan, 'file:///' + nama).pathname.slice(1);
          const ada = [jalur, jalur + '.js', jalur + '.json', jalur + '/index.js'].find(x => x in berkas);
          if (!ada) throw Error('File tidak ada: ' + tujuan);
          return muat(ada);
        };
        new Function('bot', 'require', 'module', 'exports', berkas[nama])(bot, require, m, m.exports);
        return m.exports;
      };
      muat(utama);
      await kirim('deleteWebhook', {});
      postMessage('Bot jalan.');
      let offset = 0;
      for (;;) {
        for (const u of await kirim('getUpdates', { offset, timeout: 20 })) {
          offset = u.update_id + 1;
          const m = u.message || u.callback_query.message, chat_id = m.chat.id;
          const ctx = { ...m, from: (u.message || u.callback_query).from,
            reply: (text, t) => kirim('sendMessage', { chat_id, text, reply_markup: kb(t) }),
            photo: (photo, caption) => kirim('sendPhoto', { chat_id, photo, caption }),
            document: (document, caption) => kirim('sendDocument', { chat_id, document, caption }) };
          const cocok = h.find(([uji]) => uji(u));
          if (cocok) await Promise.resolve(cocok[1](ctx)).catch(e => postMessage(e.message));
        }
      }
    })().catch(e => postMessage('Berhenti: ' + e.message));
  };
  const contoh = "bot.command('start', p => p.reply('Halo!', [[['Ping', 'ping']]]));\nbot.action('ping', p => p.reply('pong'));\nbot.on('text', p => p.reply('Kamu bilang: ' + p.text));";
  let pekerja;
  const dlg = el('dialog');
  dlg.style.cssText = 'width:94vw;max-width:560px;border:0;border-radius:14px;padding:14px;background:var(--card);color:var(--ink)';
  const token = el('input'), kode = el('textarea'), status = el('small', '', 'Berhenti.');
  token.type = 'password';
  token.placeholder = 'Token bot';
  kode.rows = 12;
  kode.spellcheck = false;
  kode.style.cssText = 'width:100%;font-family:monospace';
  try { kode.value = localStorage.getItem('script-bot') || contoh; } catch { kode.value = contoh; }
  const stop = () => { pekerja?.terminate(); pekerja = null; status.textContent = 'Berhenti.'; };
  let paket = null; // { berkas, utama } dari zip
  const pilih = el('input'), info = el('small', '', 'Pilih file .zip atau .js, atau tulis di kotak.');
  pilih.type = 'file';
  pilih.accept = '.zip,.js,application/zip';
  const jszip = () => window.JSZip ? Promise.resolve() : new Promise((ya, tidak) => document.head.append(Object.assign(document.createElement('script'), { src: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', onload: ya, onerror: tidak })));
  pilih.onchange = async () => {
    const f = pilih.files[0];
    if (!f) return;
    paket = null; kode.hidden = false;
    try {
      if (f.size > 2e6) throw Error('File maksimal 2 MB.');
      if (!/\.zip$/i.test(f.name)) { kode.value = await f.text(); info.textContent = f.name; return; }
      await jszip();
      const zip = await JSZip.loadAsync(f);
      const daftar = Object.values(zip.files).filter(x => !x.dir && /\.(js|json)$/.test(x.name) && !/node_modules|__MACOSX/.test(x.name));
      const berkas = {};
      let total = 0;
      for (const x of daftar) { const t = await x.async('string'); if ((total += t.length) > 1e6) throw Error('Isi zip terlalu besar.'); berkas[x.name] = t; }
      const js = Object.keys(berkas).filter(n => n.endsWith('.js')).sort((x, y) => x.split('/').length - y.split('/').length);
      const utama = js.find(n => /(^|\/)(main|index|bot)\.js$/.test(n)) || (js.length === 1 ? js[0] : null);
      if (!utama) throw Error('Zip harus berisi main.js, index.js, atau bot.js.');
      paket = { berkas, utama };
      kode.hidden = true;
      info.textContent = f.name + ': ' + daftar.length + ' file, mulai dari ' + utama;
    } catch (e) { info.textContent = e.message || 'Zip tidak bisa dibaca.'; }
    pilih.value = '';
  };
  dlg.append(el('b', '', 'Script bot'), token, pilih, info, kode, status,
    btn('Jalankan', () => {
      stop();
      try { localStorage.setItem('script-bot', kode.value); } catch {}
      const api = SUPABASE_URL + '/functions/v1/bot/bot' + token.value.trim() + '/';
      pekerja = new Worker(URL.createObjectURL(new Blob([`(${inti})(${JSON.stringify(api)},${JSON.stringify(paket?.berkas || { 'main.js': kode.value })},${JSON.stringify(paket?.utama || 'main.js')})`], { type: 'text/javascript' })));
      pekerja.onmessage = e => status.textContent = e.data;
    }, 'go'),
    btn('Stop', stop), btn('Tutup', () => dlg.close()));
  document.body.append(dlg);
  // tombol Script hanya muncul di chat ObrolBot
  const tombol = btn('Jalankan script bot', () => dlg.showModal(), 'go');
  tombol.hidden = true;
  $('bar').before(tombol);
  new MutationObserver(() => { tombol.hidden = $('peername').textContent !== 'obrolbot'; })
    .observe($('peername'), { childList: true, characterData: true, subtree: true });
}

// Perintah /contoh di pesan jadi biru; ditekan langsung terkirim
{
  const pola = /(?<=^|[\s(])\/[a-zA-Z]\w{0,31}(?:@\w+)?(?![\w\/])/g;
  const kirim = perintah => {
    const draf = $('text').value;
    $('text').value = perintah;
    $('bar').requestSubmit();
    setTimeout(() => { $('text').value = draf; }, 0);
  };
  const warnai = () => {
    const jalan = document.createTreeWalker($('log'), NodeFilter.SHOW_TEXT);
    const daftar = [];
    for (let n; (n = jalan.nextNode());)
      if (n.parentElement.closest('[data-id]') && !n.parentElement.closest('.cmd,a,button,textarea,input') && n.data.match(pola)) daftar.push(n);
    daftar.forEach(n => {
      const isi = document.createDocumentFragment();
      let akhir = 0;
      for (const c of n.data.matchAll(pola)) {
        const s = el('span', 'cmd', c[0]);
        s.style.cssText = 'color:#3390ec;cursor:pointer';
        s.onclick = e => { e.preventDefault(); e.stopPropagation(); kirim(c[0]); };
        isi.append(n.data.slice(akhir, c.index), s);
        akhir = c.index + c[0].length;
      }
      isi.append(n.data.slice(akhir));
      n.replaceWith(isi);
    });
  };
  new MutationObserver(warnai).observe($('log'), { childList: true, subtree: true, characterData: true });
}
