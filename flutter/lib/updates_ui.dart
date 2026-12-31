// Tab Pembaruan: status (hilang setelah 24 jam) dan saluran.
import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:video_player/video_player.dart';

import 'chat_ui.dart' show LinkText;
import 'data.dart';
import 'native_ui.dart';
import 'stickers.dart';
import 'ui.dart';
import 'viewers.dart';

class UpdatesTab extends StatefulWidget {
  const UpdatesTab(this.data, {super.key});
  final Data data;

  @override
  State<UpdatesTab> createState() => _UpdatesTabState();
}

class _UpdatesTabState extends State<UpdatesTab> {
  List<Json>? channels;
  bool channelError = false;

  Data get data => widget.data;

  @override
  void initState() {
    super.initState();
    loadChannels();
  }

  Future<void> loadChannels() async {
    try {
      final list = await fetchChannels('');
      if (mounted) {
        setState(() {
          channels = list;
          channelError = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => channelError = true);
    }
  }

  Future<void> refresh() async {
    await data.reload();
    await loadChannels();
  }

  void view(List<Json> list) {
    final first = list.indexWhere((s) => !data.viewed.contains(s['id']));
    push<void>(context, StoryViewer(data, list, first < 0 ? 0 : first));
  }

  Future<void> compose() async {
    final kind = await showModalBottomSheet<String>(
        context: context,
        builder: (c) => SafeArea(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                for (final (key, icon, title) in const [
                  ('image', Icons.photo, 'Foto'),
                  ('video', Icons.videocam, 'Video'),
                  ('text', Icons.edit, 'Teks'),
                  ('link', Icons.link, 'Tautan'),
                ])
                  ListTile(leading: Icon(icon, color: green), title: Text(title), onTap: () => Navigator.pop(c, key)),
              ]),
            ));
    if (kind != null && mounted) await push<void>(context, StoryComposer(data, kind));
  }

  Future<void> createChannel() async {
    final r = await askFields(context, 'Saluran baru', [('Nama saluran', '', 50), ('Keterangan (opsional)', '', 300)]);
    if (r == null || !mounted) return;
    if (r[0].isEmpty) return say(context, 'Isi nama saluran.');
    await guard(context, () => sb.from('channels').insert({'name': r[0], 'description': r[1]}), 'Saluran dibuat.');
    await loadChannels();
  }

  Widget channelRow(Json c) => ChannelRow(data, c, loadChannels);

  @override
  Widget build(BuildContext context) {
    final byUser = <String, List<Json>>{};
    for (final s in data.storyList) {
      (byUser[s['user_id'] as String] ??= []).add(s);
    }
    final mine = byUser.remove(data.me);
    bool seen(String id) => data.stories[id] ?? false;
    final others = byUser.keys.toList()
      ..sort((a, b) {
        if (seen(a) != seen(b)) return seen(a) ? 1 : -1;
        return (byUser[b]!.last['id'] as int).compareTo(byUser[a]!.last['id'] as int);
      });
    final all = channels ?? const <Json>[];
    final followed = all.where((c) => c['owner'] == data.me || c['followed'] == true).toList();
    final suggested = all.where((c) => !followed.contains(c)).take(5).toList();
    return RefreshIndicator(
      onRefresh: refresh,
      child: ListView(padding: const EdgeInsets.only(bottom: 90), children: [
        ListTile(
          leading: chatAvatar(data, data.me, mine == null ? 0 : 2),
          title: const Text('Status saya'),
          subtitle: Text(mine == null
              ? 'Ketuk untuk menambahkan'
              : '${mine.length} status, ${stamp(mine.last['created_at'] as String)}'),
          trailing: IconButton(tooltip: 'Tambah status', icon: Icon(Icons.add_circle, color: green), onPressed: compose),
          onTap: mine == null ? compose : () => view(mine),
        ),
        if (others.isNotEmpty) const ListTile(dense: true, title: Text('Pembaruan terbaru')),
        for (final id in others)
          ListTile(
            leading: chatAvatar(data, id, seen(id) ? 1 : 2),
            title: Text(data.name(id)),
            subtitle: Text(stamp(byUser[id]!.last['created_at'] as String)),
            onTap: () => view(byUser[id]!),
          ),
        const Divider(),
        ListTile(
          title: const Text('Saluran', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 17)),
          trailing: Row(mainAxisSize: MainAxisSize.min, children: [
            IconButton(
                tooltip: 'Cari saluran',
                icon: const Icon(Icons.search),
                onPressed: () async {
                  await push<void>(context, ChannelSearch(data));
                  await loadChannels();
                }),
            IconButton(tooltip: 'Buat saluran', icon: const Icon(Icons.add), onPressed: createChannel),
          ]),
        ),
        if (channelError)
          ListTile(title: const Text('Saluran gagal dimuat. Ketuk untuk coba lagi.'), onTap: loadChannels)
        else if (channels == null)
          Center(child: CircularProgressIndicator(color: green))
        else ...[
          if (followed.isEmpty) const ListTile(title: Text('Kamu belum mengikuti saluran.')),
          for (final c in followed) channelRow(c),
          if (suggested.isNotEmpty) const ListTile(dense: true, title: Text('Bisa kamu ikuti')),
          for (final c in suggested) channelRow(c),
        ],
      ]),
    );
  }
}

class StoryComposer extends StatefulWidget {
  const StoryComposer(this.data, this.kind, {super.key});
  final Data data;
  final String kind; // image, video, text, link

  @override
  State<StoryComposer> createState() => _StoryComposerState();
}

class _StoryComposerState extends State<StoryComposer> {
  final caption = TextEditingController(), link = TextEditingController();
  XFile? file;
  Uint8List? preview;
  bool busy = false;

  bool get media => widget.kind == 'image' || widget.kind == 'video';

  @override
  void initState() {
    super.initState();
    if (media) pick(ImageSource.gallery);
  }

  @override
  void dispose() {
    caption.dispose();
    link.dispose();
    super.dispose();
  }

  Future<void> pick(ImageSource source) async {
    try {
      final picker = ImagePicker();
      final picked = widget.kind == 'video'
          ? await picker.pickVideo(source: source, maxDuration: const Duration(seconds: 30))
          : await picker.pickImage(source: source, maxWidth: 1600, imageQuality: 85);
      if (picked == null) return;
      final bytes = widget.kind == 'image' ? await picked.readAsBytes() : null;
      if (mounted) {
        setState(() {
          file = picked;
          preview = bytes;
        });
      }
    } catch (_) {
      if (mounted) say(context, 'Tidak bisa membuka kamera atau galeri.');
    }
  }

  Future<void> send() async {
    var text = caption.text.trim();
    if (media && file == null) return say(context, 'Pilih media terlebih dahulu.');
    if (widget.kind == 'link') {
      final url = link.text.trim();
      if (!RegExp(r'^https?://\S+$', caseSensitive: false).hasMatch(url)) return say(context, 'Tautan tidak valid.');
      text = text.isEmpty ? url : '$url\n$text';
    } else if (!media && text.isEmpty) {
      return say(context, 'Tulis status terlebih dahulu.');
    }
    setState(() => busy = true);
    final ok = await guard(context, () async {
      if (!media) return widget.data.addStory(widget.kind, text);
      if (await file!.length() > 25 * 1024 * 1024) throw 'Ukuran maksimal 25 MB.';
      final mime = widget.kind == 'video' ? 'video/mp4' : 'image/jpeg';
      await widget.data.addStory(widget.kind, text, await file!.readAsBytes(), mime);
    }, 'Status dibagikan.');
    if (!mounted) return;
    if (ok) return Navigator.pop(context);
    setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Status baru')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (media) ...[
          if (preview != null)
            SizedBox(height: 280, child: Image.memory(preview!, fit: BoxFit.contain))
          else
            ListTile(
                leading: const Icon(Icons.attach_file),
                title: Text(file?.name ?? 'Belum ada yang dipilih')),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            TextButton.icon(
                onPressed: () => pick(ImageSource.camera), icon: const Icon(Icons.photo_camera), label: const Text('Kamera')),
            TextButton.icon(
                onPressed: () => pick(ImageSource.gallery), icon: const Icon(Icons.photo_library), label: const Text('Galeri')),
          ]),
        ],
        if (widget.kind == 'link')
          TextField(controller: link, keyboardType: TextInputType.url, decoration: const InputDecoration(labelText: 'https://…')),
        TextField(
            controller: caption,
            minLines: widget.kind == 'text' ? 4 : 1,
            maxLines: 8,
            maxLength: 700,
            decoration: InputDecoration(labelText: widget.kind == 'text' ? 'Tulis status kamu…' : 'Keterangan (opsional)')),
        const SizedBox(height: 12),
        FilledButton(onPressed: busy ? null : send, child: Text(busy ? 'Mengirim…' : 'Bagikan status')),
      ]),
    );
  }
}

class StoryViewer extends StatefulWidget {
  const StoryViewer(this.data, this.list, this.start, {super.key});
  final Data data;
  final List<Json> list;
  final int start;

  @override
  State<StoryViewer> createState() => _StoryViewerState();
}

class _StoryViewerState extends State<StoryViewer> with SingleTickerProviderStateMixin {
  late int at = widget.start;
  late final progress = AnimationController(vsync: this)
    ..addStatusListener((s) {
      if (s == AnimationStatus.completed) go(at + 1);
    });
  final reply = TextEditingController();
  final focus = FocusNode();
  VideoPlayerController? video;
  String url = '';
  bool liked = false;
  int? likes, views;

  Data get data => widget.data;
  Json get story => widget.list[at];
  bool get mine => story['user_id'] == data.me;

  @override
  void initState() {
    super.initState();
    focus.addListener(() => focus.hasFocus ? pause() : resume());
    load();
  }

  @override
  void dispose() {
    progress.dispose();
    video?.dispose();
    reply.dispose();
    focus.dispose();
    super.dispose();
  }

  void pause() {
    progress.stop();
    video?.pause();
  }

  void resume() {
    if (!mounted || focus.hasFocus || (ModalRoute.of(context)?.isCurrent == false)) return;
    if (url.isEmpty && (story['type'] == 'image' || story['type'] == 'video')) return;
    progress.forward();
    video?.play();
  }

  Future<void> load() async {
    final s = story, id = s['id'] as int;
    final old = video;
    video = null;
    old?.dispose();
    progress.stop();
    progress.value = 0;
    setState(() {
      url = '';
      liked = false;
      likes = views = null;
    });
    unawaited(data.viewStory(s));
    unawaited(counts(id));
    final type = s['type'] as String;
    if (type != 'image' && type != 'video') {
      progress.duration = const Duration(seconds: 6);
      progress.forward();
      return;
    }
    try {
      final link = await data.url(s['path'] as String);
      if (!mounted || story['id'] != id) return;
      if (type == 'video') {
        final v = VideoPlayerController.networkUrl(Uri.parse(link));
        await v.initialize();
        if (!mounted || story['id'] != id) return v.dispose();
        video = v;
        progress.duration = v.value.duration > Duration.zero ? v.value.duration : const Duration(seconds: 30);
      } else {
        await precacheImage(NetworkImage(link), context);
        if (!mounted || story['id'] != id) return;
        progress.duration = const Duration(seconds: 6);
      }
      setState(() => url = link);
      resume();
    } catch (_) {
      if (mounted) say(context, 'Status tidak bisa dibuka.');
    }
  }

  Future<void> counts(int id) async {
    try {
      final l = await sb.from('story_likes').select('user_id').eq('story_id', id);
      final v = mine ? await sb.from('story_views').select('user_id').eq('story_id', id) : null;
      if (!mounted || story['id'] != id) return;
      setState(() {
        likes = l.length;
        liked = l.any((r) => r['user_id'] == data.me);
        views = v?.length;
      });
    } catch (_) {}
  }

  void go(int next) {
    if (next >= widget.list.length) return Navigator.pop(context);
    at = next < 0 ? 0 : next;
    load();
  }

  Future<void> like() async {
    final id = story['id'] as int, was = liked;
    await guard(context, () async {
      if (was) {
        await sb.from('story_likes').delete().eq('story_id', id).eq('user_id', data.me);
      } else {
        await sb.from('story_likes').insert({'story_id': id});
      }
      if (mounted && story['id'] == id) setState(() => liked = !was);
    });
  }

  Future<void> answer() async {
    final text = reply.text.trim();
    if (text.isEmpty) return;
    final to = story['user_id'] as String;
    reply.clear();
    focus.unfocus();
    await guard(context, () => data.send(to, 'text', '↩️ Balasan status: $text'), 'Balasan terkirim.');
  }

  Future<void> sheet(Widget child) async {
    pause();
    await showModalBottomSheet<void>(context: context, isScrollControlled: true, builder: (_) => child);
    resume();
  }

  Future<void> remove() async {
    pause();
    if (!await confirm(context, 'Hapus status ini?', 'Hapus') || !mounted) return resume();
    final ok = await guard(context, () => data.deleteStory(story));
    if (ok && mounted) Navigator.pop(context);
  }

  Widget content() {
    final s = story, type = s['type'] as String, caption = s['caption'] as String? ?? '';
    if (type != 'image' && type != 'video') {
      return Container(
          color: const Color(0xFF5B3FA0),
          alignment: Alignment.center,
          padding: const EdgeInsets.all(24),
          child: Theme(
              data: ThemeData.dark(),
              child: DefaultTextStyle.merge(style: const TextStyle(fontSize: 26), child: LinkText(caption, size: 26))));
    }
    if (url.isEmpty) return Center(child: CircularProgressIndicator(color: green));
    final v = video;
    return Center(
        child: type == 'video' && v != null
            ? AspectRatio(aspectRatio: v.value.aspectRatio, child: VideoPlayer(v))
            : Image.network(url, fit: BoxFit.contain, width: double.infinity, height: double.infinity));
  }

  @override
  Widget build(BuildContext context) {
    final s = story, user = s['user_id'] as String, caption = s['caption'] as String? ?? '';
    final hasMedia = s['type'] == 'image' || s['type'] == 'video';
    const white = TextStyle(color: Colors.white);
    return Scaffold(
      backgroundColor: Colors.black,
      body: SafeArea(
        child: Column(children: [
          AnimatedBuilder(
            animation: progress,
            builder: (_, __) => Row(children: [
              for (var i = 0; i < widget.list.length; i++)
                Expanded(
                    child: Padding(
                        padding: const EdgeInsets.all(2),
                        child: LinearProgressIndicator(
                            value: i < at ? 1 : (i == at ? progress.value : 0), color: green))),
            ]),
          ),
          ListTile(
            leading: Row(mainAxisSize: MainAxisSize.min, children: [const BackButton(color: Colors.white), chatAvatar(data, user)]),
            title: Text(mine ? 'Status saya' : data.name(user), style: white),
            subtitle: Text(stamp(s['created_at'] as String), style: const TextStyle(color: Colors.white70)),
            trailing: mine
                ? IconButton(tooltip: 'Hapus status', icon: const Icon(Icons.delete, color: Colors.white), onPressed: remove)
                : null,
          ),
          Expanded(
            child: LayoutBuilder(
              builder: (context, box) => GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTapUp: (d) => go(d.localPosition.dx < box.maxWidth / 3 ? at - 1 : at + 1),
                onLongPressStart: (_) => pause(),
                onLongPressEnd: (_) => resume(),
                child: content(),
              ),
            ),
          ),
          if (hasMedia && caption.isNotEmpty)
            Padding(padding: const EdgeInsets.all(10), child: Text(caption, style: white, textAlign: TextAlign.center)),
          Padding(
            padding: const EdgeInsets.all(8),
            child: Row(children: [
              if (mine) ...[
                TextButton.icon(
                    onPressed: () => sheet(StoryPeople(data, s, views: true)),
                    icon: const Icon(Icons.visibility, color: Colors.white),
                    label: Text('${views ?? '…'} dilihat', style: white)),
                TextButton.icon(
                    onPressed: () => sheet(StoryPeople(data, s, views: false)),
                    icon: const Icon(Icons.favorite, color: Colors.white),
                    label: Text('${likes ?? '…'} suka', style: white)),
                const Spacer(),
              ] else ...[
                Expanded(
                  child: TextField(
                    controller: reply,
                    focusNode: focus,
                    maxLength: 500,
                    style: white,
                    onSubmitted: (_) => answer(),
                    decoration: InputDecoration(
                        counterText: '',
                        isDense: true,
                        hintText: 'Balas pribadi…',
                        hintStyle: const TextStyle(color: Colors.white54),
                        suffixIcon: IconButton(icon: const Icon(Icons.send, color: Colors.white), onPressed: answer),
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(24))),
                  ),
                ),
                IconButton(
                    tooltip: 'Suka',
                    icon: Icon(liked ? Icons.favorite : Icons.favorite_border, color: liked ? Colors.pinkAccent : Colors.white),
                    onPressed: like),
              ],
              IconButton(
                  tooltip: 'Komentar',
                  icon: const Icon(Icons.comment, color: Colors.white),
                  onPressed: () => sheet(StoryComments(data, s))),
            ]),
          ),
        ]),
      ),
    );
  }
}

/// Daftar penonton atau penyuka status sendiri.
class StoryPeople extends StatelessWidget {
  const StoryPeople(this.data, this.story, {super.key, required this.views});
  final Data data;
  final Json story;
  final bool views;

  Future<List<String>> load() async {
    final rows = await sb.from(views ? 'story_views' : 'story_likes').select('user_id').eq('story_id', story['id'] as int);
    final ids = [for (final r in rows) r['user_id'] as String];
    await data.loadProfiles(ids);
    return ids;
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<String>>(
      future: load(),
      builder: (_, s) {
        final ids = s.data;
        return SafeArea(
          child: ListView(shrinkWrap: true, children: [
            ListTile(title: Text(views ? 'Dilihat oleh ${ids?.length ?? '…'}' : 'Disukai oleh')),
            if (ids != null && ids.isEmpty) const ListTile(title: Text('Belum ada.')),
            for (final id in ids ?? const <String>[]) ListTile(leading: chatAvatar(data, id), title: Text(data.name(id))),
          ]),
        );
      });
}

class StoryComments extends StatefulWidget {
  const StoryComments(this.data, this.story, {super.key});
  final Data data;
  final Json story;

  @override
  State<StoryComments> createState() => _StoryCommentsState();
}

class _StoryCommentsState extends State<StoryComments> {
  final input = TextEditingController();
  List<Json>? list;

  Data get data => widget.data;

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    input.dispose();
    super.dispose();
  }

  Future<void> load() => guard(context, () async {
        final rows = await sb.from('story_comments').select().eq('story_id', widget.story['id'] as int).order('id', ascending: true);
        await data.loadProfiles(rows.map((r) => r['user_id'] as String));
        if (mounted) setState(() => list = rows);
      });

  Future<void> send() async {
    final body = input.text.trim();
    if (body.isEmpty) return;
    input.clear();
    final ok = await guard(context, () => sb.from('story_comments').insert({'story_id': widget.story['id'], 'body': body}));
    if (!ok) input.text = body;
    await load();
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SizedBox(
        height: MediaQuery.sizeOf(context).height * .5,
        child: Column(children: [
          ListTile(title: Text('Komentar (${list?.length ?? '…'})')),
          Expanded(
            child: ListView(children: [
              for (final k in list ?? const <Json>[])
                ListTile(
                  leading: chatAvatar(data, k['user_id'] as String),
                  title: Text(data.name(k['user_id'] as String), style: const TextStyle(fontSize: 13)),
                  subtitle: Text(k['body'] as String),
                  trailing: k['user_id'] == data.me || widget.story['user_id'] == data.me
                      ? IconButton(
                          icon: const Icon(Icons.delete_outline),
                          onPressed: () async {
                            await guard(context, () => sb.from('story_comments').delete().eq('id', k['id'] as int));
                            await load();
                          })
                      : null,
                ),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.all(8),
            child: TextField(
                controller: input,
                maxLength: 500,
                onSubmitted: (_) => send(),
                decoration: InputDecoration(
                    counterText: '',
                    hintText: 'Tulis komentar…',
                    suffixIcon: IconButton(icon: const Icon(Icons.send), onPressed: send))),
          ),
        ]),
      ),
    );
  }
}

/* ---------- Saluran ---------- */

Future<List<Json>> fetchChannels(String q) async {
  final list = List<Json>.from(await sb.rpc('list_channels', params: {'q': q}) as List);
  if (list.isNotEmpty) {
    // foto dan tanggal dibuat tidak ikut di list_channels
    final extra = await sb.from('channels').select().inFilter('id', [for (final c in list) c['id'] as String]);
    for (final c in list) {
      for (final e in extra) {
        if (e['id'] == c['id']) c.addAll(e);
      }
    }
  }
  return list;
}

Widget channelAvatar(Data data, Json c) {
  final path = c['avatar'] as String? ?? '';
  if (path.isEmpty) return avatar(c['name'] as String);
  return FutureBuilder<String>(future: data.url(path), builder: (_, s) => avatar(c['name'] as String, s.data ?? ''));
}

Future<bool> follow(BuildContext context, Data data, Json c) => guard(context, () async {
      final on = c['followed'] != true;
      if (on) {
        await sb.from('channel_followers').insert({'channel_id': c['id']});
      } else {
        await sb.from('channel_followers').delete().eq('channel_id', c['id'] as String).eq('user_id', data.me);
      }
      c['followed'] = on;
      c['followers'] = (c['followers'] as num? ?? 0) + (on ? 1 : -1);
    });

class ChannelRow extends StatelessWidget {
  const ChannelRow(this.data, this.channel, this.changed, {super.key});
  final Data data;
  final Json channel;
  final Future<void> Function() changed;

  @override
  Widget build(BuildContext context) {
    final c = channel;
    final description = c['description'] as String? ?? '';
    return ListTile(
      leading: channelAvatar(data, c),
      title: Text(c['name'] as String, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: Text('${c['followers'] ?? 0} pengikut${description.isEmpty ? '' : ' · $description'}',
          maxLines: 1, overflow: TextOverflow.ellipsis),
      trailing: c['owner'] != data.me && c['followed'] != true
          ? FilledButton.tonal(
              onPressed: () async {
                await follow(context, data, c);
                await changed();
              },
              child: const Text('Ikuti'))
          : null,
      onTap: () async {
        await push<void>(context, ChannelPage(data, c));
        await changed();
      },
    );
  }
}

class ChannelSearch extends StatefulWidget {
  const ChannelSearch(this.data, {super.key});
  final Data data;

  @override
  State<ChannelSearch> createState() => _ChannelSearchState();
}

class _ChannelSearchState extends State<ChannelSearch> {
  Timer? timer;
  String query = '';
  List<Json> found = [];

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  Future<void> load() async {
    final q = query;
    try {
      final list = await fetchChannels(q);
      if (mounted && q == query) setState(() => found = list);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(
            title: TextField(
                autofocus: true,
                decoration: const InputDecoration(hintText: 'Cari saluran', border: InputBorder.none),
                onChanged: (v) {
                  query = v.trim();
                  timer?.cancel();
                  timer = Timer(const Duration(milliseconds: 300), load);
                })),
        body: ListView(children: [
          if (found.isEmpty) const ListTile(title: Text('Tidak ditemukan.')),
          for (final c in found) ChannelRow(widget.data, c, load),
        ]),
      );
}

class ChannelPage extends StatefulWidget {
  const ChannelPage(this.data, this.channel, {super.key});
  final Data data;
  final Json channel;

  @override
  State<ChannelPage> createState() => _ChannelPageState();
}

class _ChannelPageState extends State<ChannelPage> {
  final input = TextEditingController();
  List<Json>? posts;
  (Uint8List, String)? photo;
  bool busy = false;

  Data get data => widget.data;
  Json get c => widget.channel;
  bool get mine => c['owner'] == data.me;

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    input.dispose();
    super.dispose();
  }

  Future<void> load() => guard(context, () async {
        final rows = await sb.from('channel_posts').select().eq('channel_id', c['id'] as String).order('id', ascending: false).limit(100);
        if (mounted) setState(() => posts = rows);
      });

  Future<void> send() async {
    final body = input.text.trim(), picked = photo;
    if (body.isEmpty && picked == null) return;
    setState(() => busy = true);
    final ok = await guard(context, () async {
      final path = picked == null ? null : await data.storeFile('channel', picked.$1, picked.$2);
      await sb.from('channel_posts').insert({'channel_id': c['id'], 'body': body, 'path': path});
    });
    if (!mounted) return;
    setState(() {
      busy = false;
      if (ok) photo = null;
    });
    if (ok) input.clear();
    await load();
  }

  Future<void> remove(Json p) async {
    if (!await confirm(context, 'Hapus kiriman ini?', 'Hapus') || !mounted) return;
    await guard(context, () async {
      await sb.from('channel_posts').delete().eq('id', p['id'] as int);
      final path = p['path'] as String?;
      if (path != null) await data.removeFile(path);
    });
    await load();
  }

  @override
  Widget build(BuildContext context) {
    final list = posts;
    return Scaffold(
      appBar: AppBar(
        titleSpacing: 0,
        title: InkWell(
          onTap: info,
          child: Row(children: [
            channelAvatar(data, c),
            const SizedBox(width: 10),
            Expanded(child: Text(c['name'] as String, overflow: TextOverflow.ellipsis)),
          ]),
        ),
        actions: [IconButton(tooltip: 'Info', icon: const Icon(Icons.info_outline), onPressed: info)],
      ),
      body: SafeArea(
        child: Column(children: [
          Expanded(
            child: list == null
                ? Center(child: CircularProgressIndicator(color: green))
                : list.isEmpty
                    ? Center(child: Text(mine ? 'Tulis kiriman pertamamu.' : 'Belum ada kiriman.'))
                    : ListView.builder(
                        reverse: true,
                        padding: const EdgeInsets.all(10),
                        itemCount: list.length,
                        itemBuilder: (_, i) {
                          final p = list[i];
                          final path = p['path'] as String?, body = p['body'] as String? ?? '';
                          return Align(
                            alignment: Alignment.centerLeft,
                            child: GestureDetector(
                              onLongPress: mine ? () => remove(p) : null,
                              child: Card(
                                child: Padding(
                                  padding: const EdgeInsets.all(10),
                                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                    if (path != null) storedImage(data, path, 240, fit: BoxFit.cover),
                                    if (body.isNotEmpty) LinkText(body),
                                    Text(stamp(p['created_at'] as String), style: const TextStyle(fontSize: 11, color: Colors.grey)),
                                  ]),
                                ),
                              ),
                            ),
                          );
                        }),
          ),
          if (mine)
            Padding(
              padding: const EdgeInsets.all(6),
              child: Row(children: [
                IconButton(
                    tooltip: 'Pilih foto',
                    icon: Icon(photo == null ? Icons.photo_camera_outlined : Icons.check_circle, color: photo == null ? null : green),
                    onPressed: () async {
                      final picked = await pickImageBytes(1280);
                      if (mounted) setState(() => photo = picked);
                    }),
                Expanded(
                    child: TextField(
                        controller: input,
                        minLines: 1,
                        maxLines: 5,
                        maxLength: 4000,
                        decoration: const InputDecoration(hintText: 'Tulis kiriman', counterText: ''))),
                IconButton(icon: Icon(Icons.send, color: green), onPressed: busy ? null : send),
              ]),
            ),
        ]),
      ),
    );
  }

  Future<void> info() async {
    final gone = await push<bool>(context, ChannelInfo(data, c));
    if (!mounted) return;
    if (gone == true) return Navigator.pop(context);
    setState(() {});
  }
}

class ChannelInfo extends StatefulWidget {
  const ChannelInfo(this.data, this.channel, {super.key});
  final Data data;
  final Json channel;

  @override
  State<ChannelInfo> createState() => _ChannelInfoState();
}

class _ChannelInfoState extends State<ChannelInfo> {
  Data get data => widget.data;
  Json get c => widget.channel;

  Future<void> save(Json change) async {
    await guard(context, () async {
      final rows = await sb.from('channels').update(change).eq('id', c['id'] as String).select();
      if (rows.isEmpty) throw 'Gagal menyimpan.';
      c.addAll(change);
    }, 'Tersimpan.');
    if (mounted) setState(() {});
  }

  Future<void> edit(String title, String column, int max, {bool needed = false}) async {
    final value = await askText(context, title, initial: c[column] as String? ?? '', max: max);
    if (value == null || !mounted) return;
    if (needed && value.isEmpty) return say(context, 'Masih kosong.');
    await save({column: value});
  }

  @override
  Widget build(BuildContext context) {
    final mine = c['owner'] == data.me;
    final description = c['description'] as String? ?? '';
    return Scaffold(
      appBar: AppBar(title: const Text('Info saluran')),
      body: ListView(children: [
        const SizedBox(height: 24),
        Center(child: Transform.scale(scale: 2, child: channelAvatar(data, c))),
        const SizedBox(height: 40),
        Center(child: Text(c['name'] as String, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold))),
        Center(child: Text('Saluran, ${c['followers'] ?? 0} pengikut')),
        ListTile(title: const Text('Keterangan'), subtitle: Text(description.isEmpty ? 'Belum ada keterangan' : description)),
        const Divider(),
        if (mine) ...[
          ListTile(
              leading: const Icon(Icons.image),
              title: const Text('Ganti foto saluran'),
              onTap: () async {
                await guard(context, () async {
                  final picked = await pickImageBytes(320);
                  if (picked != null) await save({'avatar': await data.storeFile('avatar', picked.$1, picked.$2)});
                });
              }),
          ListTile(leading: const Icon(Icons.edit), title: const Text('Ganti nama'), onTap: () => edit('Nama saluran', 'name', 50, needed: true)),
          ListTile(
              leading: const Icon(Icons.notes),
              title: const Text('Ubah keterangan'),
              onTap: () => edit('Keterangan saluran', 'description', 300)),
          ListTile(
              leading: const Icon(Icons.delete, color: Colors.red),
              title: const Text('Hapus saluran', style: TextStyle(color: Colors.red)),
              onTap: () async {
                if (!await confirm(context, 'Hapus saluran ${c['name']} beserta isinya?', 'Hapus') || !context.mounted) return;
                final ok = await guard(context, () => sb.from('channels').delete().eq('id', c['id'] as String));
                if (ok && context.mounted) Navigator.pop(context, true);
              }),
        ] else
          ListTile(
              leading: Icon(c['followed'] == true ? Icons.notifications_off : Icons.add),
              title: Text(c['followed'] == true ? 'Berhenti ikuti' : 'Ikuti saluran'),
              onTap: () async {
                await follow(context, data, c);
                if (mounted) setState(() {});
              }),
      ]),
    );
  }
}
