// Pengaturan, profil sendiri, tampilan, dan menu lainnya di beranda.
import 'dart:convert';

import 'package:flutter/material.dart';

import 'data.dart';
import 'look.dart';
import 'native_ui.dart';
import 'people_ui.dart';
import 'ui.dart';
import 'viewers.dart';

class SettingsPage extends StatelessWidget {
  const SettingsPage(this.data, this.nav, this.logout, {super.key});
  final Data data;
  final Nav nav;
  final VoidCallback logout;

  Widget item(IconData icon, String title, String sub, VoidCallback onTap) => ListTile(
        leading: Icon(icon, color: green),
        title: Text(title),
        subtitle: Text(sub),
        onTap: onTap,
      );

  @override
  Widget build(BuildContext context) => ListenableBuilder(
      listenable: data,
      builder: (context, _) {
        final bio = data.profiles[data.me]?['bio'] as String? ?? '';
        return Scaffold(
          appBar: AppBar(title: const Text('Pengaturan')),
          body: ListView(children: [
            ListTile(
              contentPadding: const EdgeInsets.all(16),
              leading: chatAvatar(data, data.me),
              title: Text(data.username, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
              subtitle: Text(bio.isEmpty ? 'Ketuk untuk ubah profil' : bio),
              onTap: () => push<void>(context, MyProfilePage(data)),
            ),
            const Divider(),
            item(Icons.lock_outline, 'Privasi', 'Online, terakhir dilihat, dan blokir',
                () => push<void>(context, PrivacyPage(data))),
            item(Icons.palette_outlined, 'Tampilan', 'Tema, warna, wallpaper, huruf',
                () => push<void>(context, AppearancePage(nav))),
            item(Icons.notifications_outlined, 'Notifikasi dan suara', 'Nada pesan dan nada dering',
                () => push<void>(context, SoundsPage(nav))),
            item(Icons.pin_outlined, 'Kunci PIN', 'Kunci layar aplikasi', () {
              popToRoot(context);
              nav.showWeb('aturPin()');
            }),
            item(Icons.phone_outlined, 'Nomor saya', 'Agar teman bisa menemukanmu', () => myNumber(context, data)),
            const Divider(),
            ListTile(
              leading: const Icon(Icons.logout, color: Colors.red),
              title: const Text('Keluar dari akun'),
              onTap: () async {
                if (!await confirm(context, 'Keluar dari akun?', 'Keluar') || !context.mounted) return;
                popToRoot(context);
                logout();
              },
            ),
          ]),
        );
      });
}

class MyProfilePage extends StatefulWidget {
  const MyProfilePage(this.data, {super.key});
  final Data data;

  @override
  State<MyProfilePage> createState() => _MyProfilePageState();
}

class _MyProfilePageState extends State<MyProfilePage> {
  late final bio = TextEditingController(text: widget.data.profiles[widget.data.me]?['bio'] as String? ?? '');

  Data get data => widget.data;

  @override
  void dispose() {
    bio.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
      listenable: data,
      builder: (context, _) => Scaffold(
            appBar: AppBar(title: const Text('Profil')),
            body: ListView(padding: const EdgeInsets.all(20), children: [
              const SizedBox(height: 20),
              Center(child: Transform.scale(scale: 2, child: chatAvatar(data, data.me))),
              const SizedBox(height: 36),
              Center(
                child: TextButton(
                  onPressed: () => guard(context, () async {
                    final picked = await pickImageBytes(320);
                    if (picked != null) await data.setAvatar(picked.$1, picked.$2);
                  }),
                  child: const Text('Ganti foto profil'),
                ),
              ),
              ListTile(title: const Text('Username'), subtitle: Text('@${data.username}')),
              TextField(controller: bio, maxLength: 140, decoration: const InputDecoration(labelText: 'Info / bio')),
              const SizedBox(height: 8),
              FilledButton(
                  onPressed: () => guard(context, () => data.updateProfile({'bio': bio.text.trim()}), 'Profil disimpan.'),
                  child: const Text('Simpan')),
            ]),
          ));
}

class PrivacyPage extends StatelessWidget {
  const PrivacyPage(this.data, {super.key});
  final Data data;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
      listenable: data,
      builder: (context, _) => Scaffold(
            appBar: AppBar(title: const Text('Privasi')),
            body: ListView(children: [
              SwitchListTile(
                title: const Text('Tampilkan online & terakhir dilihat'),
                value: data.showSeen,
                onChanged: (v) => guard(context, () => data.setShowSeen(v)),
              ),
              const Divider(),
              ListTile(title: Text('Diblokir (${data.blocked.length})')),
              for (final id in data.blocked)
                ListTile(
                  leading: chatAvatar(data, id),
                  title: Text(data.name(id)),
                  trailing: TextButton(
                      onPressed: () => guard(context, () => data.block(id, false)), child: const Text('Buka blokir')),
                ),
            ]),
          ));
}

class AppearancePage extends StatelessWidget {
  const AppearancePage(this.nav, {super.key});
  final Nav nav;

  Future<void> set(Look next) async {
    await saveLook(next);
    // layar web yang tersisa (panggilan, game) ikut berubah
    final j = jsonEncode(next.toJson());
    await nav.run(
        "typeof applyLook === 'function' && (Object.assign(look, $j), localStorage.setItem('look', JSON.stringify(look)), applyLook())");
  }

  Widget group<T>(String title, T current, List<(T, String)> options, void Function(T) pick) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title),
          Wrap(spacing: 8, children: [
            for (final (value, name) in options)
              ChoiceChip(label: Text(name), selected: value == current, onSelected: (_) => pick(value)),
          ]),
        ]),
      );

  @override
  Widget build(BuildContext context) => ValueListenableBuilder<Look>(
      valueListenable: look,
      builder: (context, l, _) => Scaffold(
            appBar: AppBar(title: const Text('Tampilan')),
            body: ListView(children: [
              group('Tema', l.theme, const [('auto', 'Ikut HP'), ('light', 'Terang'), ('dark', 'Gelap')],
                  (v) => set(l.copy(theme: v))),
              group('Warna', l.color, [for (final e in colorChoices.entries) (e.key, e.value.$1)], (v) => set(l.copy(color: v))),
              group('Wallpaper', l.photo.isEmpty ? l.wall : '', [for (final e in wallChoices.entries) (e.key, e.value)],
                  (v) => set(l.copy(wall: v, photo: ''))),
              Padding(
                padding: const EdgeInsets.all(16),
                child: OutlinedButton.icon(
                    onPressed: () => guard(context, () async {
                          final picked = await pickImageBytes(1200);
                          if (picked != null) await set(l.copy(photo: await saveWallpaper(picked.$1)));
                        }),
                    icon: const Icon(Icons.image),
                    label: const Text('Wallpaper dari foto')),
              ),
              group('Ukuran huruf', l.size, const [(14.0, 'Kecil'), (16.0, 'Sedang'), (19.0, 'Besar')], (v) => set(l.copy(size: v))),
              SizedBox(
                height: 150,
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: wallpaper(
                      context,
                      Center(
                        child: Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                              color: Theme.of(context).brightness == Brightness.dark ? l.palette.$4 : l.palette.$3,
                              borderRadius: BorderRadius.circular(10)),
                          child: Text('Contoh pesan', style: TextStyle(fontSize: l.size)),
                        ),
                      )),
                ),
              ),
            ]),
          ));
}

/// Nada dimainkan web di belakang layar, jadi pilihannya disimpan di sana.
class SoundsPage extends StatefulWidget {
  const SoundsPage(this.nav, {super.key});
  final Nav nav;

  @override
  State<SoundsPage> createState() => _SoundsPageState();
}

class _SoundsPageState extends State<SoundsPage> {
  Map? sounds;

  @override
  void initState() {
    super.initState();
    widget.nav.call('return { chat: sounds.chat, ring: sounds.ring }').then((v) {
      if (mounted && v is Map) setState(() => sounds = Map.of(v));
    });
  }

  Future<void> set(String key, bool value) async {
    setState(() => sounds![key] = value);
    await widget.nav.run(
        "sounds.$key = $value; localStorage.setItem('sounds', JSON.stringify(sounds)); ${key == 'chat' ? 'chatTone' : 'ringTone'}()");
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Notifikasi dan suara')),
        body: sounds == null
            ? Center(child: CircularProgressIndicator(color: green))
            : ListView(children: [
                for (final (key, title) in const [('chat', 'Nada pesan'), ('ring', 'Nada dering')])
                  SwitchListTile(title: Text(title), value: sounds![key] == true, onChanged: (v) => set(key, v)),
              ]),
      );
}

class StarredPage extends StatelessWidget {
  const StarredPage(this.data, this.nav, {super.key});
  final Data data;
  final Nav nav;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Pesan berbintang')),
        body: FutureBuilder<List<Json>>(
            future: data.starredMessages(),
            builder: (_, s) {
              if (s.hasError) return const Center(child: Text('Gagal memuat.'));
              final list = s.data;
              if (list == null) return Center(child: CircularProgressIndicator(color: green));
              if (list.isEmpty) {
                return const Center(child: Text('Belum ada. Tahan sebuah pesan lalu pilih "Beri bintang".'));
              }
              return ListView(children: [
                for (final m in list)
                  ListTile(
                    title: Text('${data.name(data.partner(m))}  ·  ${stamp(m['created_at'] as String)}',
                        style: const TextStyle(fontSize: 12, color: Colors.grey)),
                    subtitle: Text(label(data, m), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15)),
                    onTap: () {
                      popToRoot(context);
                      nav.openChat(data.partner(m), m['id'] as int);
                    },
                  ),
              ]);
            }),
      );
}

/// Satu pesan ke banyak kontak, masing-masing lewat chat pribadi.
class BroadcastPage extends StatefulWidget {
  const BroadcastPage(this.data, {super.key});
  final Data data;

  @override
  State<BroadcastPage> createState() => _BroadcastPageState();
}

class _BroadcastPageState extends State<BroadcastPage> {
  final input = TextEditingController();
  final picked = <String>{};
  bool busy = false;

  Data get data => widget.data;

  @override
  void dispose() {
    input.dispose();
    super.dispose();
  }

  Future<void> send() async {
    final text = input.text.trim();
    if (picked.isEmpty || text.isEmpty) return say(context, 'Pilih kontak dan tulis pesannya.');
    setState(() => busy = true);
    var failed = 0;
    for (final id in picked.toList()) {
      try {
        await data.send(id, 'text', text);
        picked.remove(id);
      } catch (_) {
        failed++;
      }
    }
    if (!mounted) return;
    say(context, failed == 0 ? 'Siaran terkirim.' : '$failed pesan gagal terkirim.');
    if (failed == 0) return Navigator.pop(context);
    setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final ids = {...data.chats().map((c) => c.id).where((id) => !data.isGroup(id)), ...data.contacts.keys}
        .where((id) => id != data.me)
        .toList();
    return Scaffold(
      appBar: AppBar(title: const Text('Pesan siaran')),
      body: SafeArea(
        child: Column(children: [
          Expanded(
            child: ListView(children: [
              for (final id in ids)
                CheckboxListTile(
                    secondary: chatAvatar(data, id),
                    title: Text(data.name(id)),
                    value: picked.contains(id),
                    onChanged: (v) => setState(() => v == true ? picked.add(id) : picked.remove(id))),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.all(8),
            child: TextField(
                controller: input,
                minLines: 1,
                maxLines: 5,
                maxLength: 4000,
                decoration: InputDecoration(
                    counterText: '',
                    hintText: 'Tulis pesan siaran…',
                    suffixIcon: IconButton(icon: const Icon(Icons.send), onPressed: busy ? null : send))),
          ),
        ]),
      ),
    );
  }
}

Future<void> homeMenu(BuildContext context, Data data, Nav nav, VoidCallback showWeb) async {
  final choice = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (c) => SafeArea(
            child: SingleChildScrollView(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                for (final (key, icon, title) in const [
                  ('bintang', Icons.star_outline, 'Pesan berbintang'),
                  ('siaran', Icons.campaign_outlined, 'Pesan siaran'),
                  ('ekspor', Icons.upload_file, 'Ekspor chat'),
                  ('tautan', Icons.link, 'Buat tautan panggilan'),
                  ('game', Icons.sports_esports_outlined, 'Game'),
                  ('web', Icons.web, 'Tampilan lengkap'),
                ])
                  ListTile(leading: Icon(icon), title: Text(title), onTap: () => Navigator.pop(c, key)),
              ]),
            ),
          ));
  if (choice == null || !context.mounted) return;
  switch (choice) {
    case 'bintang':
      await push<void>(context, StarredPage(data, nav));
    case 'siaran':
      await push<void>(context, BroadcastPage(data));
    case 'ekspor':
      final id = await showModalBottomSheet<String>(
          context: context,
          builder: (c) => SafeArea(
                child: ListView(children: [
                  for (final chat in data.chats())
                    ListTile(title: Text(chat.title), onTap: () => Navigator.pop(c, chat.id)),
                ]),
              ));
      if (id != null && context.mounted) await exportChat(context, data, id);
    case 'tautan':
      await nav.showWeb('buatTautan()');
    case 'game':
      await nav.showWeb(
          "toggleMore(); [...document.getElementById('moremenu').querySelectorAll('button')].find(b => b.textContent.includes('Game'))?.click()");
    default:
      showWeb();
  }
}
