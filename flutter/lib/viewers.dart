// Foto dan video layar penuh, simpan ke HP, dan buka dokumen.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:video_player/video_player.dart';

import 'data.dart';
import 'native_ui.dart';

const _channel = MethodChannel('obrol');

Future<void> _native(String plugin, String method, Map<String, dynamic> args) =>
    _channel.invokeMethod<String>('native', {'plugin': plugin, 'method': method, 'args': jsonEncode(args)});

void say(BuildContext context, Object message) =>
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$message')));

String _safe(String name) {
  final clean = name.replaceAll(RegExp(r'[\\/:*?"<>|]'), '_');
  return clean.isEmpty || clean == '.' || clean == '..' ? 'berkas' : clean;
}

Future<File> _download(Json m, String name) async {
  final bytes = await sb.storage.from('media').download(m['body'] as String);
  final dir = Directory('${(await getTemporaryDirectory()).path}/buka/${m['id']}');
  await dir.create(recursive: true);
  return File('${dir.path}/${_safe(name)}')..writeAsBytesSync(bytes);
}

/// Simpan foto, video, audio, atau dokumen ke HP.
Future<void> saveToPhone(BuildContext context, Data data, Json m) async {
  final name = m['file_name'] as String? ?? 'obrol-${m['id']}';
  say(context, 'Menyimpan…');
  try {
    try {
      await _native('ObrolCall', 'save',
          {'url': await data.url(m['body'] as String), 'name': name, 'kind': m['type']});
      if (context.mounted) say(context, 'Tersimpan di HP');
    } on PlatformException {
      // Android lama: lewat menu bagikan
      final file = await _download(m, name);
      await SharePlus.instance.share(ShareParams(files: [XFile(file.path)]));
    }
  } catch (_) {
    if (context.mounted) say(context, 'Gagal menyimpan berkas.');
  }
}

Future<void> openDocument(BuildContext context, Json m) async {
  say(context, 'Membuka dokumen…');
  try {
    final file = await _download(m, m['file_name'] as String? ?? 'berkas');
    try {
      await _native('Buka', 'file', {'path': file.path});
    } on PlatformException {
      // tidak ada aplikasi yang bisa membuka: tawarkan bagikan
      await SharePlus.instance.share(ShareParams(files: [XFile(file.path)]));
    }
  } catch (_) {
    if (context.mounted) say(context, 'Dokumen tidak bisa diunduh.');
  }
}

class MediaViewer extends StatefulWidget {
  const MediaViewer(this.data, this.message, {super.key});
  final Data data;
  final Json message;

  @override
  State<MediaViewer> createState() => _MediaViewerState();
}

class _MediaViewerState extends State<MediaViewer> {
  VideoPlayerController? video;
  String url = '';
  bool failed = false;

  bool get isVideo => widget.message['type'] == 'video';

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final link = await widget.data.url(widget.message['body'] as String);
      if (!mounted) return;
      if (link.isEmpty) throw 'kosong';
      if (isVideo) {
        final v = video = VideoPlayerController.networkUrl(Uri.parse(link));
        await v.initialize();
        if (!mounted) return;
        await v.play();
      }
      setState(() => url = link);
    } catch (_) {
      if (mounted) setState(() => failed = true);
    }
  }

  @override
  void dispose() {
    video?.dispose();
    super.dispose();
  }

  Widget player(VideoPlayerController v) => GestureDetector(
        onTap: () => v.value.isPlaying ? v.pause() : v.play(),
        child: ValueListenableBuilder(
          valueListenable: v,
          builder: (_, value, __) => Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            Flexible(
              child: AspectRatio(
                aspectRatio: value.aspectRatio,
                child: Stack(alignment: Alignment.center, children: [
                  VideoPlayer(v),
                  if (!value.isPlaying) const Icon(Icons.play_circle, color: Colors.white70, size: 72),
                ]),
              ),
            ),
            VideoProgressIndicator(v, allowScrubbing: true, padding: const EdgeInsets.all(16)),
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        actions: [
          IconButton(
              tooltip: 'Simpan ke HP',
              icon: const Icon(Icons.download),
              onPressed: () => saveToPhone(context, widget.data, widget.message)),
        ],
      ),
      body: Center(
        child: failed
            ? const Text('Media tidak bisa dibuka', style: TextStyle(color: Colors.white))
            : url.isEmpty
                ? const CircularProgressIndicator(color: green)
                : isVideo
                    ? player(video!)
                    : InteractiveViewer(child: Image.network(url)),
      ),
    );
  }
}
