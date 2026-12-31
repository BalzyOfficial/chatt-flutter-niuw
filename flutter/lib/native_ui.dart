// Beranda dan chat versi Flutter. Daftar chat dan pesan dari supabase_flutter;
// tab lain dan fitur yang belum pindah masih meminjam web di belakangnya.
import 'dart:convert';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';

import 'data.dart';
import 'media_ui.dart';

/// Potret keadaan web; dibaca berkala oleh Flutter.
const snapshotJs = r'''
(() => {
  try {
    const q = id => document.getElementById(id);
    if (typeof me === 'undefined' || !me || document.readyState !== 'complete') return JSON.stringify({ page: 'load' });
    const vis = e => !!e && e.getClientRects().length > 0;
    const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    const page = document.querySelector('dialog[open]') || vis(q('call')) ? 'web'
      : top?.closest('#room, #home') ? 'home' : 'web';
    const toast = q('toasts').lastElementChild?.textContent || '';
    const tab = ['stories', 'calls', 'contacts'].find(t => vis(q(t)));
    if (page !== 'home' || !tab) return JSON.stringify({ page, toast });
    const foto = a => (a && getComputedStyle(a).backgroundImage.match(/url\("(https:[^"]+)"\)/)?.[1]) || '';
    const t = (r, s) => r.querySelector(s)?.textContent.trim() || '';
    const rows = [...q(tab).querySelectorAll('.row')].map((r, i) => ({ i, shown: vis(r),
      photo: foto(r.querySelector('.ava')),
      ring: r.querySelector('.ava.status') ? (r.querySelector('.ava.lihat') ? 1 : 2) : 0,
      title: t(r, 'b'), sub: t(r, 'small'), time: t(r, 'time'), badge: t(r, '.badge') }))
      .filter(r => r.shown && r.title);
    return JSON.stringify({ page, tab, rows, toast });
  } catch (e) { return JSON.stringify({ page: 'load' }); }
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

Widget chatAvatar(Data data, String id, [int ring = 0]) {
  final path = data.avatarPath(id);
  if (path.isEmpty) return avatar(data.name(id), '', ring);
  return FutureBuilder<String>(
      future: data.url(path), builder: (_, s) => avatar(data.name(id), s.data ?? '', ring));
}

String two(int n) => n.toString().padLeft(2, '0');

String clock(String iso) {
  final d = DateTime.parse(iso).toLocal();
  return '${two(d.hour)}.${two(d.minute)}';
}

String stamp(String iso) {
  final d = DateTime.parse(iso).toLocal(), now = DateTime.now();
  return d.year == now.year && d.month == now.month && d.day == now.day ? clock(iso) : '${two(d.day)}/${two(d.month)}';
}

String label(Data data, Json m) {
  final body = m['body'] as String? ?? '';
  if (m['deleted_at'] != null) return body;
  if (m['view_once'] == true) return 'Media sekali lihat';
  switch (m['type']) {
    case 'image':
      return 'Foto';
    case 'video':
      return 'Video';
    case 'audio':
      return 'Pesan suara';
    case 'call':
      return 'Panggilan';
    case 'sticker':
      return 'Stiker';
    case 'file':
      return 'Dokumen: ${m['file_name'] ?? ''}';
    case 'location':
      return 'Lokasi';
    case 'contact':
      try {
        return 'Kontak: ${(jsonDecode(body) as Map)['name'] ?? ''}';
      } catch (_) {
        return 'Kontak';
      }
    case 'system':
      return '${m['sender'] == data.me ? 'Kamu' : data.name(m['sender'] as String)} $body';
    default:
      return body;
  }
}

class Home extends StatefulWidget {
  const Home({
    super.key,
    required this.data,
    required this.web,
    required this.tab,
    required this.onTab,
    required this.openChat,
    required this.newChat,
    required this.run,
    required this.call,
    required this.showWeb,
    required this.logout,
  });
  final Data data;
  final Map web;
  final int tab;
  final void Function(int) onTab;
  final void Function(String id) openChat;
  final VoidCallback newChat, showWeb, logout;
  final void Function(String js) run;
  final CallJs call;

  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  bool archived = false;

  Data get data => widget.data;

  Future<void> story(Json r) async {
    final items = await widget.call(r'''
      const { data } = await db.from('stories').select().gt('created_at', new Date(Date.now() - 864e5).toISOString()).order('id');
      const list = (data || []).filter(s => names[s.user_id] === title);
      if (list.some(s => s.type !== 'image')) return [];
      return Promise.all(list.map(async s => ({ url: await sign(s.path), caption: s.caption })));
    ''', {'title': r['title']});
    if (!mounted) return;
    if (items is List && items.isNotEmpty && items.every((i) => i['url'] != null)) {
      await Navigator.push(context, MaterialPageRoute(builder: (_) => StatusViewer(r['title'] as String, items)));
    } else {
      widget.run("document.getElementById('stories').querySelectorAll('.row')[${r['i']}]?.click()");
    }
  }

  Future<void> addStory() async {
    final b64 = await pickPhoto(context);
    if (b64 == null) return;
    await widget.call(r'''
      const path = await put('story', new File([await __foto(b64)], 'status.jpg', { type: 'image/jpeg' }));
      if (!path) return;
      const { error } = await db.from('stories').insert({ path, type: 'image', caption: '' });
      toast(error ? error.message : 'Status terkirim.', !!error);
    ''', {'b64': b64});
  }

  Widget chatRow(ChatItem c) {
    final m = c.last;
    final seen = data.stories[c.id];
    return ListTile(
      key: ValueKey(c.id),
      leading: chatAvatar(data, c.id, seen == null || c.id == data.me ? 0 : (seen ? 1 : 2)),
      title: Text(c.title, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: Text(m == null ? 'Belum ada pesan' : label(data, m), maxLines: 1, overflow: TextOverflow.ellipsis),
      trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
        if (m != null) Text(stamp(m['created_at'] as String), style: const TextStyle(fontSize: 11)),
        Row(mainAxisSize: MainAxisSize.min, children: [
          if (c.muted) const Icon(Icons.volume_off, size: 16),
          if (c.pinned) const Icon(Icons.push_pin, size: 16),
          if (c.unread > 0) Badge(label: Text(c.unread > 99 ? '99+' : '${c.unread}'), backgroundColor: green),
        ]),
      ]),
      onTap: () => widget.openChat(c.id),
    );
  }

  Widget chatList() {
    if (data.loading) return const Center(child: CircularProgressIndicator(color: green));
    final all = data.chats();
    final hidden = all.where((c) => c.archived).length;
    final shown = all.where((c) => c.archived == (archived && hidden > 0)).toList();
    return RefreshIndicator(
      onRefresh: data.reload,
      child: ListView(children: [
        if (data.error != null)
          ListTile(leading: const Icon(Icons.cloud_off), title: Text(data.error!), onTap: data.reload),
        if (hidden > 0)
          ListTile(
              leading: Icon(archived ? Icons.arrow_back : Icons.archive_outlined, color: green),
              title: Text(archived ? 'Kembali ke chat' : 'Diarsipkan ($hidden)'),
              onTap: () => setState(() => archived = !archived)),
        if (shown.isEmpty)
          const Padding(padding: EdgeInsets.all(32), child: Center(child: Text('Belum ada chat'))),
        for (final c in shown) chatRow(c),
      ]),
    );
  }

  Widget webList(String tab) {
    if (widget.web['tab'] != tab) return const Center(child: CircularProgressIndicator(color: green));
    final rows = widget.web['rows'] as List;
    if (rows.isEmpty) return const Center(child: Text('Belum ada isi'));
    return ListView.builder(
        itemCount: rows.length,
        itemBuilder: (_, n) {
          final r = rows[n] as Map<String, dynamic>;
          return ListTile(
            leading: avatar(r['title'] as String, r['photo'] as String, r['ring'] as int),
            title: Text(r['title'] as String, maxLines: 1, overflow: TextOverflow.ellipsis),
            subtitle: Text(r['sub'] as String, maxLines: 1, overflow: TextOverflow.ellipsis),
            trailing: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
              Text(r['time'] as String, style: const TextStyle(fontSize: 11)),
              if ((r['badge'] as String).isNotEmpty) Badge(label: Text(r['badge'] as String), backgroundColor: green),
            ]),
            onTap: () => tab == 'stories'
                ? story(r)
                : widget.run("document.getElementById('$tab').querySelectorAll('.row')[${r['i']}]?.click()"),
          );
        });
  }

  @override
  Widget build(BuildContext context) {
    final tab = tabs[widget.tab];
    return Scaffold(
      appBar: AppBar(
        title: const Text('Obrol', style: TextStyle(color: green, fontWeight: FontWeight.bold)),
        actions: [
          IconButton(
              tooltip: 'Pengaturan',
              icon: const Icon(Icons.settings_outlined),
              onPressed: () => Navigator.push(context,
                  MaterialPageRoute(builder: (_) => Settings(data.username, widget.run, widget.showWeb, widget.logout)))),
          IconButton(tooltip: 'Tampilan lengkap', icon: const Icon(Icons.more_vert), onPressed: widget.showWeb),
        ],
      ),
      body: tab == 'list' ? chatList() : webList(tab),
      floatingActionButton: tab == 'stories'
          ? FloatingActionButton(
              backgroundColor: green,
              onPressed: addStory,
              child: const Icon(Icons.add_a_photo, color: Colors.white))
          : tab == 'list'
              ? FloatingActionButton(
                  backgroundColor: green,
                  onPressed: widget.newChat,
                  child: const Icon(Icons.chat, color: Colors.white))
              : null,
      bottomNavigationBar: NavigationBar(
        selectedIndex: widget.tab,
        onDestinationSelected: widget.onTab,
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

/// Pemutar pesan suara. Hanya satu yang berbunyi pada satu waktu.
class Voice extends StatefulWidget {
  const Voice(this.data, this.path, {super.key});
  final Data data;
  final String path;

  @override
  State<Voice> createState() => _VoiceState();
}

class _VoiceState extends State<Voice> {
  static AudioPlayer? active;
  final player = AudioPlayer();
  bool playing = false;
  Duration at = Duration.zero, total = Duration.zero;

  @override
  void initState() {
    super.initState();
    player.onPlayerStateChanged.listen((s) {
      if (mounted) setState(() => playing = s == PlayerState.playing);
    });
    player.onPositionChanged.listen((p) {
      if (mounted) setState(() => at = p);
    });
    player.onDurationChanged.listen((d) {
      if (mounted) setState(() => total = d);
    });
  }

  @override
  void dispose() {
    if (active == player) active = null;
    player.dispose();
    super.dispose();
  }

  Future<void> toggle() async {
    try {
      if (playing) return await player.pause();
      if (active != player) await active?.pause();
      active = player;
      await player.play(UrlSource(await widget.data.url(widget.path)));
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Audio belum bisa diputar')));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final part = total.inMilliseconds > 0 ? (at.inMilliseconds / total.inMilliseconds).clamp(0.0, 1.0) : 0.0;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      IconButton(icon: Icon(playing ? Icons.pause_circle : Icons.play_circle, color: green, size: 36), onPressed: toggle),
      SizedBox(width: 130, child: LinearProgressIndicator(value: part, color: green)),
      const SizedBox(width: 6),
      const Icon(Icons.mic, size: 16),
    ]);
  }
}

class Chat extends StatefulWidget {
  const Chat({
    super.key,
    required this.data,
    required this.id,
    required this.close,
    required this.openWeb,
    required this.run,
    required this.call,
  });
  final Data data;
  final String id;
  final VoidCallback close;

  /// Buka chat ini di web; [button] diisi 'voice' atau 'video' untuk menelepon.
  final void Function([String? button]) openWeb;
  final void Function(String js) run;
  final CallJs call;

  @override
  State<Chat> createState() => _ChatState();
}

class _ChatState extends State<Chat> with WidgetsBindingObserver {
  final input = TextEditingController();
  bool recording = false, cancel = false;

  Data get data => widget.data;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    data.addListener(read);
    WidgetsBinding.instance.addPostFrameCallback((_) => read());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    data.removeListener(read);
    if (recording) widget.run('window.__rec.stop(false)');
    input.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) read();
  }

  void read() {
    final state = WidgetsBinding.instance.lifecycleState;
    if (mounted && (state == null || state == AppLifecycleState.resumed)) data.markRead(widget.id);
  }

  void fail(Object e) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
  }

  Future<void> submit() async {
    final text = input.text.trim();
    if (text.isEmpty) return;
    input.clear();
    try {
      await data.send(widget.id, 'text', text);
    } catch (e) {
      if (mounted && input.text.isEmpty) input.text = text;
      fail(e);
    }
  }

  Future<void> photo() async {
    final b64 = await pickPhoto(context);
    if (b64 == null) return;
    try {
      await data.upload(widget.id, 'image', base64Decode(b64), 'image/jpeg');
    } catch (e) {
      fail(e);
    }
  }

  Future<void> stopRec() async {
    if (!recording) return;
    final keep = !cancel;
    setState(() => recording = false);
    // simpan dulu: layar bisa sudah ditutup saat rekaman selesai dibaca
    final store = data, chat = widget.id;
    final r = await widget.call('return await window.__rec.stop(keep)', {'keep': keep});
    if (r is! Map) return;
    try {
      await store.upload(chat, 'audio', base64Decode(r['data'] as String), r['mime'] as String);
    } catch (e) {
      fail(e);
    }
  }

  Widget content(BuildContext context, Json m) {
    final type = m['type'] as String, body = m['body'] as String? ?? '';
    final plain = m['deleted_at'] == null && m['view_once'] != true;
    // stiker buatan sendiri disimpan sebagai berkas (body berisi path)
    if (plain && (type == 'image' || (type == 'sticker' && body.contains('/')))) {
      return FutureBuilder<String>(
          future: data.url(body),
          builder: (_, s) {
            final url = s.data ?? '';
            if (url.isEmpty) return const SizedBox(width: 230, height: 230, child: Center(child: CircularProgressIndicator()));
            return ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: GestureDetector(
                    onTap: () => showDialog<void>(
                        context: context,
                        builder: (_) => Dialog.fullscreen(
                            backgroundColor: Colors.black,
                            child: Stack(children: [
                              Center(child: InteractiveViewer(child: Image.network(url))),
                              const SafeArea(child: BackButton(color: Colors.white)),
                            ]))),
                    child: Image.network(url, width: 230, height: 230, fit: BoxFit.cover)));
          });
    }
    if (plain && type == 'audio') return Voice(data, body, key: ValueKey(body));
    final text = Text(label(data, m),
        style: TextStyle(fontSize: 15.5, fontStyle: m['deleted_at'] == null ? null : FontStyle.italic));
    // jenis lain dibuka di web sampai tahap chat lengkap
    if (type == 'text' || type == 'system' || m['deleted_at'] != null) return text;
    return InkWell(onTap: () => widget.openWeb(), child: text);
  }

  Widget bubble(BuildContext context, Json m) {
    final colors = Theme.of(context).colorScheme;
    final dark = colors.brightness == Brightness.dark;
    final mine = m['sender'] == data.me;
    final group = m['group_id'] != null;
    return Align(
      key: ValueKey(m['id']),
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: GestureDetector(
        // balas, reaksi, hapus, teruskan: masih di web
        onLongPress: () => widget.openWeb(),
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
            if (group && !mine)
              Text(data.name(m['sender'] as String), style: const TextStyle(color: green, fontSize: 12)),
            content(context, m),
            Row(mainAxisSize: MainAxisSize.min, children: [
              if (m['edited_at'] != null && m['deleted_at'] == null)
                const Text('diedit ', style: TextStyle(fontSize: 10.5)),
              Text(clock(m['created_at'] as String), style: const TextStyle(fontSize: 10.5)),
              if (mine && !group)
                Icon(m['read_at'] != null ? Icons.done_all : Icons.done,
                    size: 14, color: m['read_at'] != null ? Colors.lightBlue : null),
            ]),
          ]),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final title = data.name(widget.id);
    final items = data.chat(widget.id);
    return Scaffold(
      appBar: AppBar(
        leading: BackButton(onPressed: widget.close),
        titleSpacing: 0,
        title: Row(children: [
          chatAvatar(data, widget.id),
          const SizedBox(width: 10),
          Expanded(child: Text(title, overflow: TextOverflow.ellipsis)),
        ]),
        actions: [
          IconButton(icon: const Icon(Icons.videocam_outlined), onPressed: () => widget.openWeb('video')),
          IconButton(icon: const Icon(Icons.call_outlined), onPressed: () => widget.openWeb('voice')),
          IconButton(tooltip: 'Fitur lengkap', icon: const Icon(Icons.more_vert), onPressed: () => widget.openWeb()),
        ],
      ),
      body: Column(children: [
        Expanded(
          child: ListView.builder(
            reverse: true,
            padding: const EdgeInsets.all(8),
            itemCount: items.length,
            // supaya pemutar suara tidak terulang saat pesan baru masuk
            findChildIndexCallback: (key) {
              final i = items.indexWhere((m) => m['id'] == (key as ValueKey).value);
              return i < 0 ? null : i;
            },
            itemBuilder: (context, n) => bubble(context, items[n]),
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
                          onTap: () => fail('Tahan untuk merekam'),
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
