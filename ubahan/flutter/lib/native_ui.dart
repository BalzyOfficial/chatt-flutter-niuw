// Beranda, tab, dan chat versi Flutter. Data dan aksi tetap dari web di belakangnya.
import 'package:flutter/material.dart';

import 'media_ui.dart';

/// Potret keadaan web; dibaca berkala oleh Flutter.
const snapshotJs = r'''
(() => {
  try {
    const q = id => document.getElementById(id);
    const vis = e => !!e && e.getClientRects().length > 0;
    const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    const page = document.querySelector('dialog[open]') || vis(q('call')) ? 'web'
      : vis(q('auth')) ? 'auth' : vis(q('verify')) ? 'verify'
      : top?.closest('#room') ? 'room' : top?.closest('#home') ? 'home' : 'web';
    const foto = a => (a && getComputedStyle(a).backgroundImage.match(/url\("(https:[^"]+)"\)/)?.[1]) || '';
    const toast = q('toasts').lastElementChild?.textContent || '';
    if (page === 'auth' || page === 'verify') {
      return JSON.stringify({ page, info: q('vmail').textContent,
        toast });
    }
    if (page === 'home') {
      const tab = ['list', 'stories', 'calls', 'contacts'].find(t => vis(q(t))) || 'list';
      const t = (r, s) => r.querySelector(s)?.textContent.trim() || '';
      const rows = [...q(tab).querySelectorAll('.row')].map((r, i) => ({ i, shown: vis(r),
        photo: foto(r.querySelector('.ava')),
        ring: r.querySelector('.ava.status') ? (r.querySelector('.ava.lihat') ? 1 : 2) : 0,
        title: t(r, 'b'), sub: t(r, 'small'), time: t(r, 'time'), badge: t(r, '.badge') }))
        .filter(r => r.shown && r.title);
      return JSON.stringify({ page, tab, rows, toast, me: q('myname').textContent.trim() });
    }
    if (page === 'room') {
      const node = id => document.querySelector(`#log [data-id="${id}"]`);
      const items = msgs.filter(m => partner(m) === other).slice(-150).map(m => { const a = node(m.id)?.querySelector('audio'); return {
        img: m.type === 'image' ? node(m.id)?.querySelector('img[src^="https:"]')?.src || '' : '',
        audio: a ? { playing: !a.paused, part: a.duration > 0 && isFinite(a.duration) ? a.currentTime / a.duration : 0 } : null,
        id: m.id, mine: m.sender === me, type: m.type,
        text: m.type === 'text' ? m.body : label(m),
        who: m.group_id && m.sender !== me ? (names[m.sender] || '') : '',
        time: m.created_at, read: !!m.read_at, group: !!m.group_id }; });
      return JSON.stringify({ page, title: names[other] || '', photo: foto(document.querySelector('#room .ava')), items, toast });
    }
    return JSON.stringify({ page });
  } catch (e) { return JSON.stringify({ page: 'web' }); }
})()
''';

const green = Color(0xFF00A884);
const tabs = ['list', 'stories', 'calls', 'contacts'];

Widget avatar(String name, [String photo = '', int ring = 0]) {
  final hue = (name.codeUnits.fold(0, (a, b) => a + b) * 47 % 360).toDouble();
  final circle = CircleAvatar(
      foregroundImage: photo.isEmpty ? null : NetworkImage(photo),
      radius: 24,
      backgroundColor: HSLColor.fromAHSL(1, hue, .55, .42).toColor(),
      child: Text(name.isEmpty ? '?' : name.characters.first.toUpperCase(),
          style: const TextStyle(color: Colors.white, fontSize: 18)));
  if (ring == 0) return circle;
  return Container(
      padding: const EdgeInsets.all(2),
      decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: ring == 2 ? green : Colors.grey, width: 2)),
      child: circle);
}

class Home extends StatelessWidget {
  const Home(this.data, this.run, this.showWeb, this.call, {super.key});
  final CallJs call;
  final Map data;
  final void Function(String js) run;
  final VoidCallback showWeb;

  Future<void> story(BuildContext context, Map r) async {
    final items = await call(r'''
      const { data } = await db.from('stories').select().gt('created_at', new Date(Date.now() - 864e5).toISOString()).order('id');
      const list = (data || []).filter(s => names[s.user_id] === title);
      if (list.some(s => s.type !== 'image')) return [];
      return Promise.all(list.map(async s => ({ url: await sign(s.path), caption: s.caption })));
    ''', {'title': r['title']});
    if (!context.mounted) return;
    if (items is List && items.isNotEmpty && items.every((i) => i['url'] != null)) {
      await Navigator.push(context, MaterialPageRoute(builder: (_) => StatusViewer(r['title'] as String, items)));
    } else {
      run("document.getElementById('stories').querySelectorAll('.row')[${r['i']}]?.click()");
    }
  }

  Future<void> addStory(BuildContext context) async {
    final b64 = await pickPhoto(context);
    if (b64 == null) return;
    await call(r'''
      const path = await put('story', new File([await __foto(b64)], 'status.jpg', { type: 'image/jpeg' }));
      if (!path) return;
      const { error } = await db.from('stories').insert({ path, type: 'image', caption: '' });
      toast(error ? error.message : 'Status terkirim.', !!error);
    ''', {'b64': b64});
  }

  @override
  Widget build(BuildContext context) {
    final tab = data['tab'] as String;
    final rows = data['rows'] as List;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Obrol', style: TextStyle(color: green, fontWeight: FontWeight.bold)),
        actions: [
          IconButton(
              tooltip: 'Pengaturan',
              icon: const Icon(Icons.settings_outlined),
              onPressed: () => Navigator.push(context,
                  MaterialPageRoute(builder: (_) => Settings(data['me'] as String, run, showWeb)))),
          IconButton(tooltip: 'Tampilan lengkap', icon: const Icon(Icons.more_vert), onPressed: showWeb),
        ],
      ),
      body: rows.isEmpty
          ? const Center(child: Text('Belum ada isi'))
          : ListView.builder(
              itemCount: rows.length,
              itemBuilder: (_, n) {
                final r = rows[n] as Map;
                return ListTile(
                  leading: avatar(r['title'] as String, r['photo'] as String, r['ring'] as int),
                  title: Text(r['title'] as String, maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text(r['sub'] as String, maxLines: 1, overflow: TextOverflow.ellipsis),
                  trailing: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                    Text(r['time'] as String, style: const TextStyle(fontSize: 11)),
                    if ((r['badge'] as String).isNotEmpty)
                      Badge(label: Text(r['badge'] as String), backgroundColor: green),
                  ]),
                  onTap: () => tab == 'stories'
                      ? story(context, r)
                      : run("document.getElementById('$tab').querySelectorAll('.row')[${r['i']}]?.click()"),
                );
              }),
      floatingActionButton: tab == 'stories'
          ? FloatingActionButton(
              backgroundColor: green,
              onPressed: () => addStory(context),
              child: const Icon(Icons.add_a_photo, color: Colors.white))
          : tab == 'list'
          ? FloatingActionButton(
              backgroundColor: green,
              onPressed: () => run("document.getElementById('new').click()"),
              child: const Icon(Icons.chat, color: Colors.white))
          : null,
      bottomNavigationBar: NavigationBar(
        selectedIndex: tabs.indexOf(tab),
        onDestinationSelected: (i) => run("document.querySelector('nav button[data-t=\"${tabs[i]}\"]').click()"),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.chat_outlined), label: 'Chat'),
          NavigationDestination(icon: Icon(Icons.donut_large), label: 'Pembaruan'),
          NavigationDestination(icon: Icon(Icons.call_outlined), label: 'Panggilan'),
          NavigationDestination(icon: Icon(Icons.people_outline), label: 'Kontak'),
        ],
      ),
    );
  }
}

class Chat extends StatefulWidget {
  const Chat(this.data, this.run, this.send, this.showWeb, this.call, {super.key});
  final CallJs call;
  final Map data;
  final void Function(String js) run;
  final void Function(String text) send;
  final VoidCallback showWeb;

  @override
  State<Chat> createState() => _ChatState();
}

class _ChatState extends State<Chat> {
  final input = TextEditingController();
  bool recording = false, cancel = false;

  void stopRec() {
    if (!recording) return;
    widget.run('window.__rec.stop(${!cancel})');
    setState(() => recording = false);
  }

  Future<void> photo() async {
    final b64 = await pickPhoto(context);
    if (b64 != null) await widget.call('await upload(await __foto(b64))', {'b64': b64});
  }

  Widget voice(Map m) {
    final a = m['audio'] as Map;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      IconButton(
          icon: Icon(a['playing'] as bool ? Icons.pause_circle : Icons.play_circle, color: green, size: 36),
          onPressed: () => widget.run(
              "{const a=document.querySelector('#log [data-id=\"${m['id']}\"] audio');a&&(a.paused?a.play():a.pause())}")),
      SizedBox(width: 130, child: LinearProgressIndicator(value: (a['part'] as num).toDouble(), color: green)),
      const SizedBox(width: 6),
      const Icon(Icons.mic, size: 16),
    ]);
  }

  @override
  void dispose() {
    input.dispose();
    super.dispose();
  }

  void submit() {
    final text = input.text.trim();
    if (text.isEmpty) return;
    widget.send(text);
    input.clear();
  }

  String clock(String iso) {
    final d = DateTime.parse(iso).toLocal();
    return '${d.hour.toString().padLeft(2, '0')}.${d.minute.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    final title = widget.data['title'] as String;
    final items = (widget.data['items'] as List).reversed.toList();
    final colors = Theme.of(context).colorScheme;
    final dark = colors.brightness == Brightness.dark;
    return Scaffold(
      appBar: AppBar(
        leading: BackButton(onPressed: () => widget.run("document.getElementById('back').click()")),
        titleSpacing: 0,
        title: Row(children: [avatar(title, widget.data['photo'] as String), const SizedBox(width: 10), Expanded(child: Text(title, overflow: TextOverflow.ellipsis))]),
        actions: [
          IconButton(icon: const Icon(Icons.videocam_outlined), onPressed: () => widget.run("document.getElementById('video').click()")),
          IconButton(icon: const Icon(Icons.call_outlined), onPressed: () => widget.run("document.getElementById('voice').click()")),
          IconButton(tooltip: 'Fitur lengkap', icon: const Icon(Icons.more_vert), onPressed: widget.showWeb),
        ],
      ),
      body: Column(children: [
        Expanded(
          child: ListView.builder(
            reverse: true,
            padding: const EdgeInsets.all(8),
            itemCount: items.length,
            itemBuilder: (_, n) {
              final m = items[n] as Map;
              final mine = m['mine'] as bool;
              return Align(
                alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
                child: GestureDetector(
                  onTap: m['type'] == 'text' || m['audio'] != null ? null : widget.showWeb,
                  child: Container(
                    margin: const EdgeInsets.symmetric(vertical: 2),
                    padding: const EdgeInsets.fromLTRB(10, 6, 10, 4),
                    constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * .8),
                    decoration: BoxDecoration(
                        color: mine
                            ? (dark ? const Color(0xFF005C4B) : const Color(0xFFD9FDD3))
                            : colors.surfaceContainerHighest,
                        borderRadius: BorderRadius.circular(10)),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                      if ((m['who'] as String).isNotEmpty)
                        Text(m['who'] as String, style: const TextStyle(color: green, fontSize: 12)),
                      if ((m['img'] as String).isNotEmpty)
                        ClipRRect(
                            borderRadius: BorderRadius.circular(8),
                            child: GestureDetector(
                                onTap: () => showDialog<void>(
                                    context: context,
                                    builder: (_) => Dialog.fullscreen(
                                        backgroundColor: Colors.black,
                                        child: Stack(children: [
                                          Center(child: InteractiveViewer(child: Image.network(m['img'] as String))),
                                          const SafeArea(child: BackButton(color: Colors.white)),
                                        ]))),
                                child: Image.network(m['img'] as String, width: 230, height: 230, fit: BoxFit.cover)))
                      else if (m['audio'] != null)
                        voice(m)
                      else
                        Text(m['text'] as String, style: const TextStyle(fontSize: 15.5)),
                      Row(mainAxisSize: MainAxisSize.min, children: [
                        Text(clock(m['time'] as String), style: const TextStyle(fontSize: 10.5)),
                        if (mine && !(m['group'] as bool))
                          Icon(m['read'] as bool ? Icons.done_all : Icons.done,
                              size: 14, color: m['read'] as bool ? Colors.lightBlue : null),
                      ]),
                    ]),
                  ),
                ),
              );
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(6),
          child: Row(children: [
            IconButton(tooltip: 'Kirim foto', icon: const Icon(Icons.photo_camera_outlined), onPressed: photo),
            Expanded(
              child: recording
                  ? Text(cancel ? 'Lepas untuk batal' : '🔴 Merekam… geser ke kiri untuk batal', textAlign: TextAlign.center)
                  : TextField(
                controller: input,
                minLines: 1,
                maxLines: 5,
                decoration: InputDecoration(
                    hintText: 'Ketik pesan',
                    isDense: true,
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(24))),
              ),
            ),
            const SizedBox(width: 6),
            ValueListenableBuilder(
              valueListenable: input,
              builder: (_, value, __) {
                final typing = value.text.trim().isNotEmpty;
                return AnimatedSwitcher(
                  duration: const Duration(milliseconds: 180),
                  transitionBuilder: (child, a) => ScaleTransition(scale: a, child: child),
                  child: typing
                      ? IconButton.filled(
                          key: const ValueKey('send'),
                          style: IconButton.styleFrom(backgroundColor: green),
                          onPressed: submit,
                          icon: const Icon(Icons.send, color: Colors.white))
                      : GestureDetector(
                          key: const ValueKey('mic'),
                          onTap: () => ScaffoldMessenger.of(context)
                              .showSnackBar(const SnackBar(content: Text('Tahan untuk merekam'))),
                          onLongPressStart: (_) {
                            setState(() {
                              recording = true;
                              cancel = false;
                            });
                            widget.run('window.__rec.start()');
                          },
                          onLongPressMoveUpdate: (d) => setState(() => cancel = d.offsetFromOrigin.dx < -80),
                          onLongPressEnd: (_) => stopRec(),
                          onLongPressCancel: () {
                            cancel = true;
                            stopRec();
                          },
                          child: CircleAvatar(
                              radius: recording ? 28 : 20,
                              backgroundColor: cancel && recording ? Colors.red : green,
                              child: const Icon(Icons.mic, color: Colors.white)),
                        ),
                );
              },
            ),
          ]),
        ),
      ]),
    );
  }
}
