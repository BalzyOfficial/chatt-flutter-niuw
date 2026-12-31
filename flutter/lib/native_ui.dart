// Beranda versi Flutter. Daftar chat dari supabase_flutter;
// tab lain dan fitur yang belum pindah masih meminjam web di belakangnya.
import 'dart:convert';

import 'package:flutter/material.dart';

import 'data.dart';
import 'look.dart';
import 'people_ui.dart';
import 'settings_ui.dart';
import 'ui.dart';
import 'updates_ui.dart';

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

Color get green => look.value.palette.$2;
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
    required this.nav,
    required this.search,
    required this.newChat,
    required this.showWeb,
    required this.logout,
  });
  final Data data;
  final Map web;
  final int tab;
  final void Function(int) onTab;
  final Nav nav;
  final VoidCallback search, newChat, showWeb, logout;

  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  bool archived = false;
  String filter = 'semua';

  Data get data => widget.data;

  Future<void> chatMenu(ChatItem c) async {
    final choice = await showModalBottomSheet<String>(
        context: context,
        builder: (s) => SafeArea(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                ListTile(title: Text(c.title, style: const TextStyle(fontWeight: FontWeight.bold))),
                for (final (key, title) in [
                  ('mute', data.isMuted(c.id) ? 'Bunyikan notifikasi' : 'Bisukan notifikasi'),
                  ('pin', c.pinned ? 'Lepas sematan' : 'Sematkan chat'),
                  ('archive', c.archived ? 'Keluarkan dari arsip' : 'Arsipkan chat'),
                  ('info', data.isGroup(c.id) ? 'Info grup' : 'Info kontak'),
                ])
                  ListTile(title: Text(title), onTap: () => Navigator.pop(s, key)),
              ]),
            ));
    if (choice == null || !mounted) return;
    if (choice == 'mute') return muteMenu(context, data, c.id, widget.nav);
    if (choice == 'info') return push<void>(context, ProfilePage(data, c.id, widget.nav));
    await guard(context, () async {
      await data.setPref(c.id, choice == 'pin' ? {'pinned': !c.pinned} : {'archived': !c.archived, 'pinned': false});
      await widget.nav.run("typeof prefs !== 'undefined' && prefs.set('${c.id}', ${jsonEncode(data.prefs[c.id])})");
    });
  }

  Widget subtitle(ChatItem c) {
    final m = c.last;
    if (m == null) return const Text('Belum ada pesan', maxLines: 1);
    final mine = m['sender'] == data.me;
    final group = m['group_id'] != null;
    final type = m['type'] as String;
    final ticks = mine && type != 'system' && type != 'call' && c.id != data.me;
    final read = group ? data.allRead(m) : m['read_at'] != null;
    final who = group && type != 'system' && !mine ? '${data.name(m['sender'] as String)}: ' : '';
    return Row(children: [
      if (ticks) ...[
        Icon(read ? Icons.done_all : Icons.done, size: 16, color: read ? Colors.lightBlue : Colors.grey),
        const SizedBox(width: 3),
      ],
      Expanded(child: Text('$who${label(data, m)}', maxLines: 1, overflow: TextOverflow.ellipsis)),
    ]);
  }

  Widget chatRow(ChatItem c) {
    final m = c.last;
    final seen = data.stories[c.id];
    final story = data.storyList.where((s) => s['user_id'] == c.id).toList();
    return ListTile(
      key: ValueKey(c.id),
      leading: GestureDetector(
        onTap: () {
          if (story.isNotEmpty && c.id != data.me) {
            final first = story.indexWhere((s) => !data.viewed.contains(s['id']));
            push<void>(context, StoryViewer(data, story, first < 0 ? 0 : first));
          } else {
            push<void>(context, ProfilePage(data, c.id, widget.nav));
          }
        },
        child: chatAvatar(data, c.id, seen == null || c.id == data.me ? 0 : (seen ? 1 : 2)),
      ),
      title: Text(c.title, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: subtitle(c),
      trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
        if (m != null) Text(stamp(m['created_at'] as String), style: const TextStyle(fontSize: 11)),
        Row(mainAxisSize: MainAxisSize.min, children: [
          if (c.muted) const Icon(Icons.volume_off, size: 16),
          if (c.pinned) const Icon(Icons.push_pin, size: 16),
          if (c.unread > 0)
            Badge(label: Text(c.unread > 99 ? '99+' : '${c.unread}'), backgroundColor: c.muted ? Colors.grey : green),
        ]),
      ]),
      onTap: () => widget.nav.openChat(c.id),
      onLongPress: () => chatMenu(c),
    );
  }

  Widget chatList() {
    if (data.loading) return Center(child: CircularProgressIndicator(color: green));
    final all = data.chats();
    final hidden = all.where((c) => c.archived).length;
    final shown = all
        .where((c) => c.archived == (archived && hidden > 0))
        .where((c) => switch (filter) {
              'pribadi' => !data.isGroup(c.id),
              'grup' => data.isGroup(c.id),
              'belum' => c.unread > 0,
              _ => true,
            })
        .toList();
    return RefreshIndicator(
      onRefresh: data.reload,
      child: ListView(children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Row(children: [
            for (final (key, title) in const [('semua', 'Semua'), ('pribadi', 'Pribadi'), ('grup', 'Grup'), ('belum', 'Belum dibaca')])
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(label: Text(title), selected: filter == key, onSelected: (_) => setState(() => filter = key)),
              ),
          ]),
        ),
        if (data.error != null) ListTile(leading: const Icon(Icons.cloud_off), title: Text(data.error!), onTap: data.reload),
        if (hidden > 0)
          ListTile(
              leading: Icon(archived ? Icons.arrow_back : Icons.archive_outlined, color: green),
              title: Text(archived ? 'Kembali ke chat' : 'Diarsipkan ($hidden)'),
              onTap: () => setState(() => archived = !archived)),
        if (shown.isEmpty) const Padding(padding: EdgeInsets.all(32), child: Center(child: Text('Belum ada chat'))),
        for (final c in shown) chatRow(c),
      ]),
    );
  }

  /// Riwayat panggilan masih dibaca dari web sampai tahap panggilan.
  Widget callList() {
    if (widget.web['tab'] != 'calls') return Center(child: CircularProgressIndicator(color: green));
    final rows = widget.web['rows'] as List;
    if (rows.isEmpty) return const Center(child: Text('Belum ada isi'));
    return ListView.builder(
        itemCount: rows.length,
        itemBuilder: (_, n) {
          final r = rows[n] as Map<String, dynamic>;
          return ListTile(
            leading: avatar(r['title'] as String, r['photo'] as String),
            title: Text(r['title'] as String, maxLines: 1, overflow: TextOverflow.ellipsis),
            subtitle: Text(r['sub'] as String, maxLines: 1, overflow: TextOverflow.ellipsis),
            onTap: () => widget.nav.run("document.getElementById('calls').querySelectorAll('.row')[${r['i']}]?.click()"),
          );
        });
  }

  void swipe(DragEndDetails d) {
    final v = d.primaryVelocity ?? 0;
    final next = widget.tab + (v < 0 ? 1 : -1);
    if (v.abs() > 300 && next >= 0 && next < tabs.length) widget.onTab(next);
  }

  @override
  Widget build(BuildContext context) {
    final tab = tabs[widget.tab];
    return Scaffold(
      appBar: AppBar(
        title: Text('Obrol', style: TextStyle(color: green, fontWeight: FontWeight.bold)),
        actions: [
          IconButton(tooltip: 'Cari', icon: const Icon(Icons.search), onPressed: widget.search),
          IconButton(
              tooltip: 'Pengaturan',
              icon: const Icon(Icons.settings_outlined),
              onPressed: () => push<void>(context, SettingsPage(data, widget.nav, widget.logout))),
          IconButton(
              tooltip: 'Menu lainnya',
              icon: const Icon(Icons.more_vert),
              onPressed: () => homeMenu(context, data, widget.nav, widget.showWeb)),
        ],
      ),
      body: GestureDetector(
        onHorizontalDragEnd: swipe,
        child: switch (tab) {
          'list' => chatList(),
          'stories' => UpdatesTab(data),
          'contacts' => ContactsTab(data, widget.nav),
          _ => callList(),
        },
      ),
      floatingActionButton: tab == 'list'
          ? FloatingActionButton(
              backgroundColor: green, onPressed: widget.newChat, child: Icon(Icons.chat, color: Colors.white))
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
