// Beranda versi Flutter. Daftar chat dari supabase_flutter;
// tab lain dan fitur yang belum pindah masih meminjam web di belakangnya.
import 'dart:convert';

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
    const call = vis(q('call')) || vis(q('gcall'));
    const room = vis(q('room')) && typeof other === 'string' ? other : '';
    const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    const page = document.querySelector('dialog[open]') || vis(q('call')) ? 'web'
      : top?.closest('#room, #home') ? 'home' : 'web';
    const toast = q('toasts').lastElementChild?.textContent || '';
    const tab = ['stories', 'calls', 'contacts'].find(t => vis(q(t)));
    if (page !== 'home' || !tab) return JSON.stringify({ page, toast, call, room });
    const foto = a => (a && getComputedStyle(a).backgroundImage.match(/url\("(https:[^"]+)"\)/)?.[1]) || '';
    const t = (r, s) => r.querySelector(s)?.textContent.trim() || '';
    const rows = [...q(tab).querySelectorAll('.row')].map((r, i) => ({ i, shown: vis(r),
      photo: foto(r.querySelector('.ava')),
      ring: r.querySelector('.ava.status') ? (r.querySelector('.ava.lihat') ? 1 : 2) : 0,
      title: t(r, 'b'), sub: t(r, 'small'), time: t(r, 'time'), badge: t(r, '.badge') }))
      .filter(r => r.shown && r.title);
    return JSON.stringify({ page, tab, rows, toast, call, room });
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
    required this.search,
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
  final VoidCallback search, newChat, showWeb, logout;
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
          IconButton(tooltip: 'Cari', icon: const Icon(Icons.search), onPressed: widget.search),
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
