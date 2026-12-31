// Layar chat versi Flutter: balas, reaksi, hapus, teruskan, stiker, video, dokumen, cari.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:audioplayers/audioplayers.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:url_launcher/url_launcher.dart';

import 'data.dart';
import 'look.dart';
import 'media_ui.dart';
import 'native_ui.dart';
import 'search_ui.dart';
import 'stickers.dart';
import 'viewers.dart';

/// Diisi chat yang sedang terbuka. true berarti tombol kembali sudah dipakai.
bool Function()? chatBack;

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
      if (mounted) say(context, 'Audio belum bisa diputar');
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

/// Teks pesan dengan tautan yang bisa diketuk dan @nama berwarna di grup.
class LinkText extends StatefulWidget {
  const LinkText(this.text, {super.key, this.mentions = false, this.size = 15.5});
  final double size;
  final String text;
  final bool mentions;

  @override
  State<LinkText> createState() => _LinkTextState();
}

class _LinkTextState extends State<LinkText> {
  static final pattern = RegExp(r'''(https?://[^\s<>"]+[^\s<>".,;:!?)\]])|(@[a-z0-9_]{3,20})''', caseSensitive: false);
  final taps = <TapGestureRecognizer>[];

  void clear() {
    for (final t in taps) {
      t.dispose();
    }
    taps.clear();
  }

  @override
  void dispose() {
    clear();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    clear();
    final spans = <InlineSpan>[];
    widget.text.splitMapJoin(pattern, onMatch: (m) {
      final link = m[1];
      if (link != null) {
        final tap = TapGestureRecognizer()
          ..onTap = () => launchUrl(Uri.parse(link), mode: LaunchMode.externalApplication);
        taps.add(tap);
        spans.add(TextSpan(text: link, recognizer: tap, style: const TextStyle(color: Color(0xFF027EB5))));
      } else {
        spans.add(TextSpan(
            text: m[0],
            style: widget.mentions ? const TextStyle(color: Color(0xFF027EB5), fontWeight: FontWeight.w600) : null));
      }
      return '';
    }, onNonMatch: (s) {
      spans.add(TextSpan(text: s));
      return '';
    });
    return Text.rich(TextSpan(children: spans), style: TextStyle(fontSize: widget.size));
  }
}

/// Geser gelembung ke kanan untuk membalas.
class SwipeReply extends StatefulWidget {
  const SwipeReply({super.key, required this.onReply, required this.child});
  final VoidCallback? onReply;
  final Widget child;

  @override
  State<SwipeReply> createState() => _SwipeReplyState();
}

class _SwipeReplyState extends State<SwipeReply> {
  double dx = 0;

  @override
  Widget build(BuildContext context) {
    if (widget.onReply == null) return widget.child;
    return GestureDetector(
      behavior: HitTestBehavior.translucent,
      onHorizontalDragUpdate: (d) => setState(() => dx = (dx + d.delta.dx).clamp(0, 80)),
      onHorizontalDragEnd: (_) {
        if (dx > 55) {
          HapticFeedback.selectionClick();
          widget.onReply!();
        }
        setState(() => dx = 0);
      },
      onHorizontalDragCancel: () => setState(() => dx = 0),
      child: Transform.translate(offset: Offset(dx, 0), child: widget.child),
    );
  }
}

class Chat extends StatefulWidget {
  const Chat({
    super.key,
    required this.data,
    required this.id,
    required this.close,
    required this.openChat,
    required this.openWeb,
    required this.run,
    required this.call,
    required this.info,
    this.jumpTo,
  });
  final Data data;
  final String id;
  final VoidCallback close;
  final void Function(String id) openChat;

  /// Buka chat ini di web; [button] diisi 'voice' atau 'video' untuk menelepon.
  final void Function([String? button]) openWeb;
  final void Function(String js) run;
  final CallJs call;

  /// Buka info kontak atau grup.
  final VoidCallback info;

  /// Pesan yang langsung ditampilkan (hasil pencarian dari beranda).
  final int? jumpTo;

  @override
  State<Chat> createState() => _ChatState();
}

class _ChatState extends State<Chat> with WidgetsBindingObserver {
  final input = TextEditingController();
  final focus = FocusNode();
  bool recording = false, cancel = false, stickers = false, loadingOld = false;
  int sending = 0;
  Json? reply;
  int? anchor, flash;
  Timer? flashTimer;

  Data get data => widget.data;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    data.addListener(read);
    chatBack = back;
    focus.addListener(() {
      if (focus.hasFocus && stickers) setState(() => stickers = false);
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      read();
      final target = widget.jumpTo;
      if (target != null) jump(target);
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    data.removeListener(read);
    if (chatBack == back) chatBack = null;
    if (recording) widget.run('window.__rec.stop(false)');
    flashTimer?.cancel();
    focus.dispose();
    input.dispose();
    super.dispose();
  }

  bool back() {
    if (stickers) {
      setState(() => stickers = false);
    } else if (reply != null) {
      setState(() => reply = null);
    } else {
      return false;
    }
    return true;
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
    if (mounted) say(context, e);
  }

  /// Jalankan pengiriman dengan penanda "sedang mengirim". Mengembalikan false kalau gagal.
  Future<bool> deliver(Future<void> Function(Json extra) action) async {
    final quoted = reply;
    setState(() {
      sending++;
      reply = null;
      anchor = null; // kembali ke bawah supaya pesan baru terlihat
    });
    try {
      await action(quoted == null ? const {} : {'reply_to': quoted['id']});
      return true;
    } catch (e) {
      if (mounted && reply == null) setState(() => reply = quoted);
      fail(e);
      return false;
    } finally {
      if (mounted) setState(() => sending--);
    }
  }

  Future<void> submit() async {
    final text = input.text.trim();
    if (text.isEmpty) return;
    input.clear();
    final chat = widget.id, store = data;
    final ok = await deliver((extra) => store.send(chat, 'text', text, extra));
    if (!ok && mounted && input.text.isEmpty) input.text = text;
  }

  Future<void> media(ImageSource source, {required bool video}) async {
    if (source == ImageSource.camera && !await Permission.camera.request().isGranted) return;
    final picker = ImagePicker();
    final XFile? file;
    try {
      file = video
          ? await picker.pickVideo(source: source, maxDuration: const Duration(minutes: 1))
          : await picker.pickImage(source: source, maxWidth: 1600, imageQuality: 85);
    } catch (e) {
      return fail('Tidak bisa membuka kamera atau galeri.');
    }
    if (file == null || !mounted) return;
    final picked = file, chat = widget.id, store = data;
    await deliver((extra) async {
      if (await picked.length() > 25 * 1024 * 1024) throw 'Ukuran file lebih dari 25 MB.';
      final ext = picked.name.split('.').last.toLowerCase();
      final mime = video
          ? (ext == 'webm' ? 'video/webm' : ext == '3gp' ? 'video/3gpp' : ext == 'mov' ? 'video/quicktime' : 'video/mp4')
          : 'image/jpeg';
      await store.upload(chat, video ? 'video' : 'image', await picked.readAsBytes(), mime, extra);
    });
  }

  Future<void> document() async {
    final picked = (await FilePicker.platform.pickFiles())?.files.single;
    final path = picked?.path;
    if (picked == null || path == null || !mounted) return;
    final chat = widget.id, store = data;
    await deliver((extra) async {
      if (picked.size > 25 * 1024 * 1024) throw 'Ukuran file lebih dari 25 MB.';
      final name = picked.name.length > 200 ? picked.name.substring(picked.name.length - 200) : picked.name;
      await store.upload(chat, 'file', await File(path).readAsBytes(), 'application/octet-stream',
          {...extra, 'file_name': name});
    });
  }

  Future<void> attach() async {
    FocusScope.of(context).unfocus();
    final choice = await showModalBottomSheet<VoidCallback>(
        context: context,
        isScrollControlled: true,
        builder: (c) {
          Widget item(IconData icon, String title, VoidCallback action) => ListTile(
              leading: Icon(icon, color: green), title: Text(title), onTap: () => Navigator.pop(c, action));
          return SafeArea(
              child: SingleChildScrollView(
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
            item(Icons.photo_camera, 'Ambil foto', () => media(ImageSource.camera, video: false)),
            item(Icons.videocam, 'Rekam video', () => media(ImageSource.camera, video: true)),
            item(Icons.photo, 'Foto dari galeri', () => media(ImageSource.gallery, video: false)),
            item(Icons.video_library, 'Video dari galeri', () => media(ImageSource.gallery, video: true)),
            item(Icons.description, 'Dokumen', document),
            item(Icons.more_horiz, 'Lokasi, kontak, sekali lihat', () => widget.openWeb()),
          ])));
        });
    choice?.call();
  }

  Future<void> stopRec() async {
    if (!recording) return;
    final keep = !cancel;
    setState(() => recording = false);
    // simpan dulu: layar bisa sudah ditutup saat rekaman selesai dibaca
    final store = data, chat = widget.id;
    final r = await widget.call('return await window.__rec.stop(keep)', {'keep': keep});
    if (r is! Map) return;
    if (mounted) {
      await deliver((extra) =>
          store.upload(chat, 'audio', base64Decode(r['data'] as String), r['mime'] as String, extra));
    } else {
      try {
        await store.upload(chat, 'audio', base64Decode(r['data'] as String), r['mime'] as String);
      } catch (_) {}
    }
  }

  void replyTo(Json m) {
    setState(() {
      reply = m;
      stickers = false;
    });
    focus.requestFocus();
  }

  /// Tampilkan pesan [target], memuatnya dulu kalau perlu.
  Future<void> jump(int target) async {
    try {
      await data.loadUntil(widget.id, target);
    } catch (_) {
      return fail('Pesan tidak bisa dimuat.');
    }
    if (!mounted) return;
    if (!data.chat(widget.id).any((m) => m['id'] == target)) return fail('Pesan sudah tidak ada.');
    FocusScope.of(context).unfocus();
    setState(() {
      anchor = target;
      flash = target;
    });
    flashTimer?.cancel();
    flashTimer = Timer(const Duration(seconds: 2), () {
      if (mounted) setState(() => flash = null);
    });
  }

  Future<void> search() async {
    final result = await Navigator.push<Object>(
        context, MaterialPageRoute(builder: (_) => SearchPage(data, chat: widget.id)));
    if (result is Map && mounted) await jump(result['id'] as int);
  }

  Future<void> loadOlder() async {
    setState(() => loadingOld = true);
    try {
      await data.loadOlder(widget.id);
    } catch (_) {
      fail('Gagal memuat pesan lama.');
    }
    if (mounted) setState(() => loadingOld = false);
  }

  /// Menjalankan perubahan pada pesan; web di belakang ikut diberi tahu lewat [js].
  Future<void> change(Future<void> Function() action, [String? js]) async {
    final run = widget.run;
    try {
      await action();
      if (js != null) run(js);
    } catch (e) {
      fail(e);
    }
  }

  Future<bool> confirm(String title) async =>
      await showDialog<bool>(
          context: context,
          builder: (c) => AlertDialog(title: Text(title), actions: [
                TextButton(onPressed: () => Navigator.pop(c), child: const Text('Batal')),
                FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Hapus')),
              ])) ??
      false;

  Future<void> editText(Json m) async {
    var text = m['body'] as String;
    final result = await showDialog<String>(
        context: context,
        builder: (c) => AlertDialog(
              title: const Text('Edit pesan'),
              content: TextFormField(
                  initialValue: text, autofocus: true, maxLength: 4000, minLines: 1, maxLines: 6,
                  onChanged: (v) => text = v),
              actions: [
                TextButton(onPressed: () => Navigator.pop(c), child: const Text('Batal')),
                FilledButton(onPressed: () => Navigator.pop(c, text), child: const Text('Simpan')),
              ],
            ));
    final clean = result?.trim() ?? '';
    if (clean.isEmpty || clean == m['body']) return;
    await change(() => data.edit(m['id'] as int, clean));
  }

  Future<void> forward(Json m) async {
    final ids = {...data.chats().map((c) => c.id), ...data.contacts.keys}.toList();
    final to = await showModalBottomSheet<String>(
        context: context,
        builder: (c) => SafeArea(
              child: ListView(children: [
                const ListTile(title: Text('Teruskan ke', style: TextStyle(fontWeight: FontWeight.bold))),
                for (final id in ids)
                  ListTile(
                      leading: chatAvatar(data, id), title: Text(data.name(id)), onTap: () => Navigator.pop(c, id)),
              ]),
            ));
    if (to == null) return;
    await change(() async {
      await data.forward(m, to);
      if (mounted) say(context, 'Pesan diteruskan.');
    });
  }

  Future<void> options(Json m) async {
    HapticFeedback.mediumImpact();
    FocusScope.of(context).unfocus();
    final id = m['id'] as int, type = m['type'] as String;
    final mine = m['sender'] == data.me;
    final alive = m['deleted_at'] == null;
    final open = alive && m['view_once'] != true;
    final starred = data.starred.contains(id);
    final action = await showModalBottomSheet<VoidCallback>(
        context: context,
        isScrollControlled: true,
        builder: (c) {
          Widget item(IconData icon, String title, VoidCallback run) =>
              ListTile(dense: true, leading: Icon(icon), title: Text(title), onTap: () => Navigator.pop(c, run));
          return SafeArea(
              child: SingleChildScrollView(
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
            if (open && type != 'system')
              SizedBox(
                height: 56,
                child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.all(6), children: [
                  for (final name in [...builtinStickers, for (final k in premiumStickers) 'prem-$k'])
                    InkWell(
                        onTap: () => Navigator.pop(c, () {
                              change(() => data.react(id, name));
                            }),
                        child: Padding(padding: const EdgeInsets.all(5), child: stickerImage(name, 34))),
                ]),
              ),
            if (open && type != 'system') item(Icons.reply, 'Balas', () => replyTo(m)),
            if (open && type == 'text')
              item(Icons.copy, 'Salin', () => Clipboard.setData(ClipboardData(text: m['body'] as String))),
            if (open && type != 'call' && type != 'system') item(Icons.forward, 'Teruskan', () => forward(m)),
            if (open && type == 'text' && mine) item(Icons.edit, 'Edit', () => editText(m)),
            if (alive && type != 'system')
              item(starred ? Icons.star : Icons.star_border, starred ? 'Hapus bintang' : 'Beri bintang', () {
                change(() => data.star(id, !starred),
                    "typeof starred !== 'undefined' && (starred.${starred ? 'delete' : 'add'}($id), redraw())");
              }),
            if (open && const ['image', 'video', 'audio', 'file'].contains(type))
              item(Icons.download, 'Simpan ke HP', () => saveToPhone(context, data, m)),
            item(Icons.delete_outline, 'Hapus untuk saya', () async {
              if (!await confirm('Hapus pesan ini untuk kamu?')) return;
              await change(() => data.deleteForMe(id), "typeof hidden !== 'undefined' && (hidden.add($id), redraw())");
            }),
            if (alive && mine && type != 'system')
              item(Icons.delete_forever, 'Hapus untuk semua', () async {
                if (!await confirm('Hapus pesan ini untuk semua orang?')) return;
                await change(() => data.deleteForAll(m));
              }),
            item(Icons.more_horiz, 'Lainnya di tampilan lengkap', () => widget.openWeb()),
          ])));
        });
    if (mounted) action?.call();
  }

  void openViewer(Json m) {
    FocusScope.of(context).unfocus();
    Navigator.push(context, MaterialPageRoute(builder: (_) => MediaViewer(data, m)));
  }

  Widget card(IconData icon, String title, String sub, VoidCallback onTap) => InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Icon(icon, color: green, size: 30),
            const SizedBox(width: 8),
            Flexible(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, maxLines: 2, overflow: TextOverflow.ellipsis),
              Text(sub, style: const TextStyle(fontSize: 11, color: Colors.grey)),
            ])),
          ]),
        ),
      );

  Future<void> openContact(String username) async {
    final openChat = widget.openChat;
    try {
      final id = await data.findUser(username);
      if (id != null) return openChat(id);
    } catch (_) {}
    fail('Akun tidak ditemukan.');
  }

  Widget content(Json m) {
    final type = m['type'] as String, body = m['body'] as String? ?? '';
    if (m['deleted_at'] != null) {
      return Text(body, style: const TextStyle(fontSize: 15.5, fontStyle: FontStyle.italic));
    }
    // media sekali lihat masih dibuka di web
    if (m['view_once'] == true) {
      return card(Icons.filter_1, 'Media sekali lihat', 'Ketuk untuk membuka', () => widget.openWeb());
    }
    switch (type) {
      case 'text':
        return LinkText(body, mentions: m['group_id'] != null, size: look.value.size);
      case 'image':
        return ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: GestureDetector(
                onTap: () => openViewer(m), child: storedImage(data, body, 230, fit: BoxFit.cover)));
      case 'video':
        return GestureDetector(
            onTap: () => openViewer(m),
            child: Container(
                width: 230,
                height: 170,
                decoration: BoxDecoration(color: const Color(0xFF202C33), borderRadius: BorderRadius.circular(8)),
                child: const Icon(Icons.play_circle, color: Colors.white, size: 56)));
      case 'audio':
        return Voice(data, body, key: ValueKey(body));
      case 'sticker':
        if (body.contains('/')) return storedImage(data, body, 130);
        return isSticker(body) ? stickerImage(body, 130) : Text(body);
      case 'file':
        final name = m['file_name'] as String? ?? 'Dokumen';
        return card(Icons.description, name, 'Ketuk untuk membuka', () => openDocument(context, m));
      case 'location':
        return card(Icons.location_on, 'Lokasi', body, () {
          launchUrl(Uri.https('www.google.com', '/maps', {'q': body}), mode: LaunchMode.externalApplication);
        });
      case 'contact':
        try {
          final c = jsonDecode(body) as Map;
          final username = c['username'] as String;
          return card(Icons.person, (c['name'] ?? username) as String, '@$username', () => openContact(username));
        } catch (_) {
          return Text(label(data, m));
        }
      default:
        return Text(label(data, m), style: const TextStyle(fontSize: 15.5));
    }
  }

  Widget quote(Json q) => GestureDetector(
        onTap: () => jump(q['id'] as int),
        child: Container(
          margin: const EdgeInsets.only(bottom: 4),
          padding: const EdgeInsets.fromLTRB(8, 4, 8, 4),
          decoration: BoxDecoration(
              color: Colors.grey.withValues(alpha: .18),
              border: Border(left: BorderSide(color: green, width: 4))),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Text(data.name(q['sender'] as String), style: TextStyle(color: green, fontSize: 12)),
            Text(label(data, q), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13)),
          ]),
        ),
      );

  Widget preview(Map p, String url) {
    final image = p['image'];
    Widget? picture;
    if (image is String && image.startsWith('data:image/')) {
      try {
        picture = Image.memory(base64Decode(image.substring(image.indexOf(',') + 1)),
            width: 56, height: 56, fit: BoxFit.cover, gaplessPlayback: true,
            errorBuilder: (_, __, ___) => const SizedBox.shrink());
      } catch (_) {}
    }
    return InkWell(
      onTap: () => launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication),
      child: Container(
        margin: const EdgeInsets.only(bottom: 4),
        padding: const EdgeInsets.all(6),
        color: Colors.grey.withValues(alpha: .18),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (picture != null) ...[picture, const SizedBox(width: 8)],
          Flexible(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${p['title']}', maxLines: 1, overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
            Text('${p['description'] ?? ''}', maxLines: 2, overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 12)),
          ])),
        ]),
      ),
    );
  }

  Widget bubble(Json m, Map<int, Json> loaded) {
    final colors = Theme.of(context).colorScheme;
    final dark = colors.brightness == Brightness.dark;
    final id = m['id'] as int;
    final mine = m['sender'] == data.me;
    final group = m['group_id'] != null;
    final alive = m['deleted_at'] == null;
    final sticker = alive && m['type'] == 'sticker';
    final quoted = alive ? loaded[m['reply_to']] : null;
    final p = m['preview'];
    final url = p is Map ? p['url'] : null;
    final reactions = [
      if (alive && m['reactions'] is Map)
        for (final r in (m['reactions'] as Map).values)
          if (r is String && isSticker(r)) r
    ];
    final box = Container(
      padding: const EdgeInsets.fromLTRB(10, 6, 10, 4),
      constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * .8),
      decoration: BoxDecoration(
          color: sticker && quoted == null
              ? Colors.transparent
              : mine
                  ? (dark ? look.value.palette.$4 : look.value.palette.$3)
                  : colors.surfaceContainerHighest,
          borderRadius: BorderRadius.circular(10)),
      child: IntrinsicWidth(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (group && !mine)
            Text(data.name(m['sender'] as String), style: TextStyle(color: green, fontSize: 12)),
          if (alive && m['forwarded'] == true)
            const Text('↪ Diteruskan', style: TextStyle(fontSize: 12, fontStyle: FontStyle.italic, color: Colors.grey)),
          if (quoted != null && !data.hidden.contains(quoted['id'])) quote(quoted),
          if (alive && url is String && url.startsWith('http') && '${m['body']}'.contains(url)) preview(p as Map, url),
          content(m),
          Align(
            alignment: Alignment.centerRight,
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              if (data.starred.contains(id)) const Icon(Icons.star, size: 12),
              if (m['edited_at'] != null && alive) const Text(' diedit ', style: TextStyle(fontSize: 10.5)),
              Text(' ${clock(m['created_at'] as String)}', style: const TextStyle(fontSize: 10.5)),
              if (mine && !group)
                Icon(m['read_at'] != null ? Icons.done_all : Icons.done,
                    size: 14, color: m['read_at'] != null ? Colors.lightBlue : null),
            ]),
          ),
        ]),
      ),
    );
    return SwipeReply(
      key: ValueKey(id),
      onReply: alive && m['view_once'] != true && m['type'] != 'system' ? () => replyTo(m) : null,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 300),
        color: flash == id ? green.withValues(alpha: .25) : green.withValues(alpha: 0),
        padding: const EdgeInsets.symmetric(vertical: 2),
        alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
        child: GestureDetector(
          onLongPress: () => options(m),
          child: Column(crossAxisAlignment: mine ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
            box,
            if (reactions.isNotEmpty)
              GestureDetector(
                onTap: () => options(m),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                      color: colors.surfaceContainerHigh, borderRadius: BorderRadius.circular(12)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    for (final r in reactions.take(8)) stickerImage(r, 18),
                    if (reactions.length > 1) Text(' ${reactions.length}', style: const TextStyle(fontSize: 11)),
                  ]),
                ),
              ),
          ]),
        ),
      ),
    );
  }

  /// Daftar pesan, terbaru di bawah. Saat meloncat ke pesan lama, pesan itu jadi titik tumpu.
  Widget messages(List<Json> items) {
    final loaded = {for (final m in data.messages.values) m['id'] as int: m};
    var at = anchor == null ? 0 : items.indexWhere((m) => m['id'] == anchor);
    if (at < 0) at = 0;
    final older = items.sublist(at), newer = items.sublist(0, at).reversed.toList();
    const center = ValueKey('tumpu');

    // supaya pemutar suara tidak terulang saat pesan baru masuk
    SliverList list(List<Json> part, {Key? key}) => SliverList(
        key: key,
        delegate: SliverChildBuilderDelegate((_, n) => bubble(part[n], loaded),
            childCount: part.length, findChildIndexCallback: (k) {
          final i = part.indexWhere((m) => m['id'] == (k as ValueKey).value);
          return i < 0 ? null : i;
        }));

    final top = SliverToBoxAdapter(
        child: data.allLoaded.contains(widget.id) || items.length < 20
            ? const SizedBox.shrink()
            : Center(
                child: loadingOld
                    ? Padding(padding: EdgeInsets.all(12), child: CircularProgressIndicator(color: green))
                    : TextButton(onPressed: loadOlder, child: const Text('Lihat pesan lama'))));

    return CustomScrollView(
      key: ValueKey('gulir-$anchor'),
      reverse: true,
      center: center,
      slivers: [
        SliverPadding(padding: const EdgeInsets.symmetric(horizontal: 8), sliver: list(newer)),
        SliverPadding(key: center, padding: const EdgeInsets.symmetric(horizontal: 8), sliver: list(older)),
        top,
      ],
    );
  }

  Widget replyBar(Json m) => Container(
        color: Theme.of(context).colorScheme.surfaceContainer,
        padding: const EdgeInsets.only(left: 12),
        child: Row(children: [
          Icon(Icons.reply, color: green),
          const SizedBox(width: 8),
          Expanded(
              child: Text('${data.name(m['sender'] as String)}: ${label(data, m)}',
                  maxLines: 1, overflow: TextOverflow.ellipsis)),
          IconButton(icon: const Icon(Icons.close), onPressed: () => setState(() => reply = null)),
        ]),
      );

  Widget composer() {
    return Padding(
      padding: const EdgeInsets.all(6),
      child: Row(children: [
        IconButton(
            tooltip: 'Stiker',
            icon: Icon(stickers ? Icons.keyboard : Icons.emoji_emotions_outlined),
            onPressed: () {
              if (stickers) {
                setState(() => stickers = false);
                focus.requestFocus();
              } else {
                focus.unfocus();
                setState(() => stickers = true);
              }
            }),
        Expanded(
          child: recording
              ? Text(cancel ? 'Lepas untuk batal' : '🔴 Merekam… geser ke kiri untuk batal', textAlign: TextAlign.center)
              : TextField(
                  controller: input,
                  focusNode: focus,
                  minLines: 1,
                  maxLines: 5,
                  decoration: InputDecoration(
                      hintText: 'Ketik pesan',
                      isDense: true,
                      suffixIcon: IconButton(tooltip: 'Lampirkan', icon: const Icon(Icons.attach_file), onPressed: attach),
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
        title: InkWell(
          onTap: widget.info,
          child: Row(children: [
            chatAvatar(data, widget.id),
            const SizedBox(width: 10),
            Expanded(child: Text(title, overflow: TextOverflow.ellipsis)),
          ]),
        ),
        actions: [
          IconButton(tooltip: 'Cari', icon: const Icon(Icons.search), onPressed: search),
          IconButton(icon: const Icon(Icons.videocam_outlined), onPressed: () => widget.openWeb('video')),
          IconButton(icon: const Icon(Icons.call_outlined), onPressed: () => widget.openWeb('voice')),
          IconButton(tooltip: 'Fitur lengkap', icon: const Icon(Icons.more_vert), onPressed: () => widget.openWeb()),
        ],
      ),
      floatingActionButton: anchor == null
          ? null
          : Padding(
              padding: const EdgeInsets.only(bottom: 64),
              child: FloatingActionButton.small(
                  tooltip: 'Ke pesan terbaru',
                  onPressed: () => setState(() => anchor = null),
                  child: const Icon(Icons.keyboard_double_arrow_down))),
      body: Column(children: [
        Expanded(child: wallpaper(context, messages(items))),
        if (sending > 0) LinearProgressIndicator(color: green, minHeight: 2),
        if (reply != null) replyBar(reply!),
        composer(),
        if (stickers)
          StickerPanel(
              data: data,
              fail: fail,
              onPick: (name) {
                final chat = widget.id, store = data;
                deliver((extra) => store.send(chat, 'sticker', name, extra));
              },
              onPickOwn: (path) {
                final chat = widget.id, store = data;
                deliver((extra) => store.sendOwnSticker(chat, path, extra));
              }),
      ]),
    );
  }
}
