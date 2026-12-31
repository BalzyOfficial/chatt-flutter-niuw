// Kontak, info kontak dan grup, grup baru, dan cari teman dari kontak HP.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import 'data.dart';
import 'native_ui.dart';
import 'search_ui.dart';
import 'ui.dart';
import 'viewers.dart';

Future<void> muteMenu(BuildContext context, Data data, String id, Nav nav) async {
  Future<void> set(String? until) => guard(context, () async {
        await data.setPref(id, {'muted_until': until});
        // web yang membunyikan nada dan banner pesan
        await nav.run(
            "typeof prefs !== 'undefined' && prefs.set(${jsonEncode(id)}, ${jsonEncode(data.prefs[id])})");
      });
  if (data.isMuted(id)) return set(null);
  final hours = await showModalBottomSheet<int>(
      context: context,
      builder: (c) => SafeArea(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              for (final (label, value) in const [('Bisukan 8 jam', 8), ('Bisukan 1 minggu', 168), ('Bisukan selalu', 0)])
                ListTile(title: Text(label), onTap: () => Navigator.pop(c, value)),
            ]),
          ));
  if (hours == null || !context.mounted) return;
  await set(hours == 0 ? '9999-01-01T00:00:00Z' : DateTime.now().toUtc().add(Duration(hours: hours)).toIso8601String());
}

Future<void> exportChat(BuildContext context, Data data, String id) async {
  var text = '';
  if (!await guard(context, () async => text = await data.exportChat(id)) || !context.mounted) return;
  await showModalBottomSheet<void>(
      context: context,
      builder: (c) => SafeArea(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              ListTile(
                  leading: const Icon(Icons.share),
                  title: const Text('Bagikan'),
                  onTap: () {
                    Navigator.pop(c);
                    SharePlus.instance.share(ShareParams(text: text));
                  }),
              ListTile(
                  leading: const Icon(Icons.copy),
                  title: const Text('Salin'),
                  onTap: () {
                    Navigator.pop(c);
                    Clipboard.setData(ClipboardData(text: text));
                  }),
            ]),
          ));
}

String _vcard(Data data, String id) {
  String esc(String s) => s.replaceAllMapped(RegExp(r'[\\,;]'), (m) => '\\${m[0]}').replaceAll(RegExp(r'[\r\n]+'), ' ');
  final c = data.contacts[id]!;
  final phone = c['phone'] as String? ?? '';
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:;${esc(c['name'] as String)};;;',
    'FN:${esc(c['name'] as String)}',
    if (phone.isNotEmpty) 'TEL;TYPE=CELL:${esc(phone)}',
    'NOTE:Obrol @${esc(data.profiles[id]?['username'] as String? ?? '')}',
    'END:VCARD',
  ].join('\r\n');
}

Future<void> shareVcf(BuildContext context, Data data, Iterable<String> ids) => guard(context, () async {
      final file = File('${(await getTemporaryDirectory()).path}/kontak-obrol.vcf');
      await file.writeAsString('${ids.map((id) => _vcard(data, id)).join('\r\n')}\r\n');
      await SharePlus.instance.share(ShareParams(files: [XFile(file.path, mimeType: 'text/vcard')]));
    });

class ContactsTab extends StatelessWidget {
  const ContactsTab(this.data, this.nav, {super.key});
  final Data data;
  final Nav nav;

  @override
  Widget build(BuildContext context) {
    final ids = data.contacts.keys.toList()
      ..sort((a, b) => data.name(a).toLowerCase().compareTo(data.name(b).toLowerCase()));
    return ListView(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
        child: Row(children: [
          Expanded(
              child: FilledButton(
                  onPressed: () => push<void>(context, PhoneContactsPage(data, nav)),
                  child: const Text('Cari dari kontak HP'))),
          const SizedBox(width: 8),
          Expanded(child: FilledButton.tonal(onPressed: () => myNumber(context, data), child: const Text('Nomor saya'))),
        ]),
      ),
      if (ids.isEmpty)
        const Padding(
            padding: EdgeInsets.all(32),
            child: Center(child: Text('Belum ada kontak. Buka info teman lalu tekan Simpan.')))
      else
        ListTile(
            leading: Icon(Icons.download, color: green),
            title: const Text('Bagikan semua kontak (.vcf)'),
            onTap: () => shareVcf(context, data, ids)),
      for (final id in ids)
        ListTile(
          leading: GestureDetector(
              onTap: () => push<void>(context, ProfilePage(data, id, nav)), child: chatAvatar(data, id)),
          title: Text(data.name(id)),
          subtitle: Text('@${data.profiles[id]?['username'] ?? ''}  ${data.contacts[id]?['phone'] ?? ''}'),
          onTap: () => nav.openChat(id),
        ),
    ]);
  }
}

/// Info kontak atau grup.
class ProfilePage extends StatefulWidget {
  const ProfilePage(this.data, this.id, this.nav, {super.key});
  final Data data;
  final String id;
  final Nav nav;

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  DateTime? seen;

  Data get data => widget.data;
  String get id => widget.id;

  @override
  void initState() {
    super.initState();
    if (!data.isGroup(id)) load();
  }

  Future<void> load() async {
    try {
      await data.loadProfiles([id]);
      final at = await data.lastSeen(id);
      if (mounted) setState(() => seen = at);
    } catch (_) {}
  }

  void chat([String? button]) {
    popToRoot(context);
    widget.nav.openChat(id);
    if (button != null) widget.nav.openWeb(id, button);
  }

  Future<void> search() async {
    final result = await push<Object>(context, SearchPage(data, chat: id));
    if (result is! Map || !mounted) return;
    popToRoot(context);
    widget.nav.openChat(id, result['id'] as int);
  }

  Future<void> group(String fn, Map<String, dynamic> params) => guard(context, () async {
        await data.groupAction(fn, {'gid': id, ...params});
        await widget.nav.run("typeof loadGroups === 'function' && loadGroups()");
      });

  Future<void> contact() async {
    final c = data.contacts[id];
    final r = await askFields(context, 'Simpan kontak', [
      ('Nama kontak', (c?['name'] ?? data.profiles[id]?['username'] ?? '') as String, 50),
      ('Nomor HP (opsional)', (c?['phone'] ?? '') as String, 20),
    ]);
    if (r == null || !mounted) return;
    if (r[0].isEmpty) return say(context, 'Nama kontak wajib diisi.');
    await guard(context, () async {
      await data.saveContact(id, r[0], r[1]);
      await widget.nav.run("typeof loadContacts === 'function' && loadContacts()");
    }, 'Kontak disimpan.');
  }

  Future<void> report() async {
    final reason = await askText(context, 'Laporkan akun ini', max: 300);
    if (reason == null || reason.isEmpty || !mounted) return;
    await guard(context, () => sb.from('reports').insert({'target': id, 'reason': reason}), 'Laporan terkirim.');
  }

  Future<void> memberMenu(String uid, bool admin) async {
    if (uid == data.me) return;
    final iAmAdmin = data.isAdmin(id);
    final choice = await showModalBottomSheet<String>(
        context: context,
        builder: (c) => SafeArea(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                for (final (key, title) in [
                  ('chat', 'Kirim pesan'),
                  ('info', 'Lihat info'),
                  if (iAmAdmin && !admin) ('admin', 'Jadikan admin'),
                  if (iAmAdmin && !admin) ('keluar', 'Keluarkan'),
                ])
                  ListTile(title: Text(title), onTap: () => Navigator.pop(c, key)),
              ]),
            ));
    if (choice == null || !mounted) return;
    if (choice == 'chat') {
      popToRoot(context);
      widget.nav.openChat(uid);
    } else if (choice == 'info') {
      await push<void>(context, ProfilePage(data, uid, widget.nav));
    } else if (choice == 'admin') {
      await group('make_admin', {'uid': uid});
    } else if (await confirm(context, 'Keluarkan ${data.name(uid)}?')) {
      if (mounted) await group('remove_member', {'uid': uid});
    }
  }

  Widget action(IconData icon, String title, VoidCallback onTap) => Expanded(
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(children: [Icon(icon, color: green), SizedBox(height: 4), Text(title)]),
          ),
        ),
      );

  Widget item(IconData icon, String title, VoidCallback onTap, [Color? color]) => ListTile(
      leading: Icon(icon, color: color), title: Text(title, style: TextStyle(color: color)), onTap: onTap);

  Widget body(BuildContext context) {
    final isGroup = data.isGroup(id);
    final members = data.members[id] ?? const <Json>[];
    final admin = data.isAdmin(id);
    final blocked = data.blocked.contains(id);
    final photo = data.avatarPath(id);
    final username = data.profiles[id]?['username'] as String? ?? '';
    final bio = data.profiles[id]?['bio'] as String? ?? '';
    return ListView(children: [
      const SizedBox(height: 24),
      Center(
        child: GestureDetector(
          onTap: photo.isEmpty
              ? null
              : () async {
                  final url = await data.url(photo);
                  if (!context.mounted || url.isEmpty) return;
                  await showDialog<void>(
                      context: context,
                      builder: (_) => Dialog(child: InteractiveViewer(child: Image.network(url))));
                },
          child: Transform.scale(scale: 2, child: chatAvatar(data, id)),
        ),
      ),
      const SizedBox(height: 40),
      Center(child: Text(data.name(id), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold))),
      Center(
          child: Text(isGroup
              ? 'Grup, ${members.length} anggota'
              : '@$username${data.online.contains(id) ? ' · online' : (seen == null ? '' : ' · terakhir ${stamp(seen!.toIso8601String())}')}')),
      if (!isGroup)
        Padding(
            padding: const EdgeInsets.all(12),
            child: Text(bio.isEmpty ? 'Belum ada info' : bio, textAlign: TextAlign.center)),
      Row(children: [
        action(Icons.chat, 'Chat', chat),
        action(Icons.call, 'Suara', () => chat('voice')),
        action(Icons.videocam, 'Video', () => chat('video')),
        action(Icons.search, 'Cari', search),
      ]),
      const Divider(),
      item(data.isMuted(id) ? Icons.notifications_active : Icons.notifications_off,
          data.isMuted(id) ? 'Bunyikan notifikasi' : 'Bisukan notifikasi',
          () => muteMenu(context, data, id, widget.nav)),
      item(Icons.upload_file, 'Ekspor chat', () => exportChat(context, data, id)),
      if (!isGroup && id != data.me) ...[
        item(Icons.person_add, data.contacts.containsKey(id) ? 'Edit kontak' : 'Simpan kontak', contact),
        if (data.contacts.containsKey(id)) ...[
          item(Icons.contact_page, 'Bagikan sebagai .vcf', () => shareVcf(context, data, [id])),
          item(Icons.person_remove, 'Hapus kontak', () async {
            if (!await confirm(context, 'Hapus kontak ini?') || !context.mounted) return;
            await guard(context, () async {
              await data.deleteContact(id);
              await widget.nav.run("typeof loadContacts === 'function' && loadContacts()");
            });
          }),
        ],
        item(blocked ? Icons.check_circle : Icons.block, blocked ? 'Buka blokir' : 'Blokir', () async {
          if (!await confirm(context, '${blocked ? 'Buka blokir' : 'Blokir'} ${data.name(id)}?')) return;
          if (context.mounted) await guard(context, () => data.block(id, !blocked));
        }, Colors.red),
        item(Icons.flag_outlined, 'Laporkan', report, Colors.red),
      ],
      if (isGroup) ...[
        if (admin) ...[
          item(Icons.edit, 'Ganti nama grup', () async {
            final name = await askText(context, 'Nama grup', initial: data.name(id));
            if (name != null && name.isNotEmpty && mounted) await group('update_group', {'gname': name});
          }),
          item(Icons.image, 'Ganti foto grup', () async {
            await guard(context, () async {
              final picked = await pickImageBytes(320);
              if (picked == null) return;
              await group('update_group', {'gavatar': await data.storeFile('avatar', picked.$1, picked.$2)});
            });
          }),
        ],
        const Divider(),
        ListTile(dense: true, title: Text('${members.length} anggota')),
        if (admin)
          item(Icons.person_add, 'Tambah anggota', () async {
            final name = await askText(context, 'Username anggota baru');
            if (name != null && name.isNotEmpty && mounted) {
              await group('add_member', {'uname': name.toLowerCase().replaceFirst('@', '')});
            }
          }),
        for (final m in members)
          ListTile(
            leading: chatAvatar(data, m['user_id'] as String),
            title: Text(m['user_id'] == data.me ? 'Kamu' : data.name(m['user_id'] as String)),
            trailing: m['admin'] == true ? Text('Admin', style: TextStyle(color: green)) : null,
            onTap: () => memberMenu(m['user_id'] as String, m['admin'] == true),
          ),
        const Divider(),
        item(Icons.logout, 'Keluar dari grup', () async {
          if (!await confirm(context, 'Keluar dari grup ${data.name(id)}?') || !context.mounted) return;
          final nav = widget.nav;
          final ok = await guard(context, () => data.groupAction('remove_member', {'gid': id, 'uid': data.me}));
          if (!ok || !context.mounted) return;
          popToRoot(context);
          await nav.run("typeof loadGroups === 'function' && loadGroups()");
        }, Colors.red),
      ],
      const SizedBox(height: 24),
    ]);
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
      listenable: data,
      builder: (context, _) => Scaffold(
          appBar: AppBar(title: Text(data.isGroup(id) ? 'Info grup' : 'Info kontak')), body: body(context)));
}

class NewGroupPage extends StatefulWidget {
  const NewGroupPage(this.data, this.nav, {super.key});
  final Data data;
  final Nav nav;

  @override
  State<NewGroupPage> createState() => _NewGroupPageState();
}

class _NewGroupPageState extends State<NewGroupPage> {
  final name = TextEditingController(), others = TextEditingController();
  final picked = <String>{};
  bool busy = false;

  Data get data => widget.data;

  @override
  void dispose() {
    name.dispose();
    others.dispose();
    super.dispose();
  }

  Future<void> create() async {
    final usernames = <String>{
      for (final id in picked) data.profiles[id]?['username'] as String? ?? '',
      ...others.text.toLowerCase().split(RegExp(r'[\s,@]+')),
    }..removeWhere((u) => u.isEmpty || u == data.username);
    if (name.text.trim().isEmpty || usernames.isEmpty) return say(context, 'Isi nama grup dan minimal satu anggota.');
    setState(() => busy = true);
    var id = '';
    final nav = widget.nav;
    final ok = await guard(context, () async => id = await data.createGroup(name.text.trim(), usernames.toList()));
    if (!mounted) return;
    if (!ok) return setState(() => busy = false);
    popToRoot(context);
    await nav.run("typeof loadGroups === 'function' && loadGroups()");
    nav.openChat(id);
  }

  @override
  Widget build(BuildContext context) {
    final people = {...data.contacts.keys, ...data.chats().map((c) => c.id).where((id) => !data.isGroup(id))}
        .where((id) => id != data.me)
        .toList()
      ..sort((a, b) => data.name(a).toLowerCase().compareTo(data.name(b).toLowerCase()));
    return Scaffold(
      appBar: AppBar(title: const Text('Grup baru')),
      floatingActionButton: FloatingActionButton.extended(
          onPressed: busy ? null : create, icon: const Icon(Icons.check), label: const Text('Buat grup')),
      body: ListView(padding: const EdgeInsets.only(bottom: 90), children: [
        Padding(
            padding: const EdgeInsets.all(12),
            child: TextField(controller: name, maxLength: 50, decoration: const InputDecoration(labelText: 'Nama grup'))),
        Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: TextField(
                controller: others,
                autocorrect: false,
                decoration: const InputDecoration(labelText: 'Username lain, pisahkan koma (opsional)'))),
        for (final id in people)
          CheckboxListTile(
              secondary: chatAvatar(data, id),
              title: Text(data.name(id)),
              value: picked.contains(id),
              onChanged: (v) => setState(() => v == true ? picked.add(id) : picked.remove(id))),
      ]),
    );
  }
}

// 0812… / +62 812… / 812… menjadi 62812…
String tidyNumber(String n) {
  final plus = n.trim().startsWith('+');
  var d = n.replaceAll(RegExp(r'\D'), '');
  if (!plus) {
    if (d.startsWith('00')) {
      d = d.substring(2);
    } else if (d.startsWith('0')) {
      d = '62${d.substring(1)}';
    } else if (d.startsWith('8')) {
      d = '62$d';
    }
  }
  return d.length >= 8 && d.length <= 15 ? d : '';
}

Future<void> myNumber(BuildContext context, Data data) async {
  Json? row;
  if (!await guard(context, () async => row = await sb.from('phones').select().eq('user_id', data.me).maybeSingle())) {
    return;
  }
  if (!context.mounted) return;
  final value = await askText(context, 'Nomor saya (kosongkan untuk menghapus)',
      initial: row == null ? '' : '+${row!['phone']}', max: 20);
  if (value == null || !context.mounted) return;
  if (value.isEmpty) {
    await guard(context, () => sb.from('phones').delete().eq('user_id', data.me), 'Nomor dihapus.');
    return;
  }
  final phone = tidyNumber(value);
  if (phone.isEmpty) return say(context, 'Nomor tidak valid.');
  await guard(context, () => sb.from('phones').upsert({'user_id': data.me, 'phone': phone}), 'Nomor disimpan.');
}

class PhoneContactsPage extends StatefulWidget {
  const PhoneContactsPage(this.data, this.nav, {super.key});
  final Data data;
  final Nav nav;

  @override
  State<PhoneContactsPage> createState() => _PhoneContactsPageState();
}

class _PhoneContactsPageState extends State<PhoneContactsPage> {
  static const channel = MethodChannel('obrol');
  bool started = false, busy = false;
  String? error;
  final names = <String, String>{};
  List<Json> found = [];

  Future<void> match() async {
    setState(() {
      started = busy = true;
      error = null;
    });
    try {
      final raw = await channel.invokeMethod<String>(
          'native', {'plugin': 'ObrolCall', 'method': 'contacts', 'args': '{}'});
      for (final c in (jsonDecode(raw ?? '{}') as Map)['contacts'] as List) {
        final n = tidyNumber((c as Map)['phone'] as String? ?? '');
        final name = c['name'] as String? ?? '';
        if (n.isNotEmpty) names.putIfAbsent(n, () => name.isEmpty ? '+$n' : name);
      }
      final numbers = names.keys.take(2000).toList();
      if (numbers.isNotEmpty) {
        final rows = await sb.rpc('find_contacts', params: {'numbers': numbers});
        found = List<Json>.from(rows as List);
        await widget.data.loadProfiles(found.map((f) => f['user_id'] as String));
      }
    } on PlatformException {
      error = 'Kontak tidak bisa dibaca. Izinkan akses Kontak di pengaturan Android.';
    } catch (_) {
      error = 'Belum bisa mencocokkan. Periksa internet.';
    }
    if (mounted) setState(() => busy = false);
  }

  void open(String url) => launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);

  @override
  Widget build(BuildContext context) {
    final used = found.map((f) => f['phone']).toSet();
    final rest = names.keys.where((n) => !used.contains(n)).toList()..sort((a, b) => names[a]!.compareTo(names[b]!));
    final invite = Uri.encodeComponent('Yuk chat di Obrol: $webUrl');
    Widget body;
    if (!started) {
      body = Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Text(
                'Nomor di kontak HP dikirim ke server Obrol untuk dicocokkan. Nama kontak tidak dikirim dan nomornya tidak disimpan.',
                textAlign: TextAlign.center),
            const SizedBox(height: 16),
            FilledButton(onPressed: match, child: const Text('Lanjutkan')),
          ]),
        ),
      );
    } else if (busy) {
      body = Center(child: CircularProgressIndicator(color: green));
    } else if (error != null) {
      body = Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(error!)));
    } else {
      body = ListView(children: [
        ListTile(title: Text('Di Obrol (${found.length})')),
        for (final f in found)
          ListTile(
            title: Text(names[f['phone']] ?? '+${f['phone']}'),
            subtitle: Text('@${widget.data.profiles[f['user_id']]?['username'] ?? '?'} · nomor belum diverifikasi'),
            trailing: FilledButton.tonal(
                onPressed: () {
                  popToRoot(context);
                  widget.nav.openChat(f['user_id'] as String);
                },
                child: const Text('Chat')),
          ),
        const ListTile(title: Text('Undang teman')),
        for (final n in rest.take(200))
          ListTile(
            title: Text(names[n]!),
            subtitle: Text('+$n'),
            trailing: Row(mainAxisSize: MainAxisSize.min, children: [
              TextButton(onPressed: () => open('https://wa.me/$n'), child: const Text('WhatsApp')),
              TextButton(onPressed: () => open('https://wa.me/$n?text=$invite'), child: const Text('Undang')),
            ]),
          ),
      ]);
    }
    return Scaffold(appBar: AppBar(title: const Text('Cari teman dari kontak')), body: body);
  }
}
