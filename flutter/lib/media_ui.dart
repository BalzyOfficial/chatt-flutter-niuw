// Rekam suara, kirim foto, status, dan pengaturan.
import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:permission_handler/permission_handler.dart';

import 'native_ui.dart';

typedef CallJs = Future<dynamic> Function(String body, [Map<String, dynamic> args]);

/// Fungsi pembantu di sisi web (perekam dan konversi foto).
const mediaJs = '''
window.__foto ||= async b64 => (await fetch('data:image/jpeg;base64,' + b64)).blob();
window.__rec ||= {
  async start() {
    this.batal = false;
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (this.batal) return s.getTracks().forEach(t => t.stop());
    const r = this.r = new MediaRecorder(s), chunks = this.chunks = [];
    r.ondataavailable = e => chunks.push(e.data);
    r.start();
  },
  // hasilnya { data: base64, mime } supaya Flutter yang mengunggah
  stop(kirim) {
    this.batal = true;
    const r = this.r, chunks = this.chunks;
    this.r = null;
    if (r?.state !== 'recording') return Promise.resolve(null);
    return new Promise(ok => {
      r.onstop = () => {
        r.stream.getTracks().forEach(t => t.stop());
        if (!kirim) return ok(null);
        const f = new FileReader();
        f.onload = () => ok({ data: f.result.split(',')[1], mime: r.mimeType });
        f.readAsDataURL(new Blob(chunks, { type: r.mimeType }));
      };
      r.stop();
    });
  }
};
''';

/// Ambil foto dari kamera atau galeri, hasilnya base64.
Future<String?> pickPhoto(BuildContext context) async {
  final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (c) => SafeArea(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              ListTile(leading: const Icon(Icons.photo_camera, color: green), title: const Text('Kamera'),
                  onTap: () => Navigator.pop(c, ImageSource.camera)),
              ListTile(leading: const Icon(Icons.photo, color: green), title: const Text('Galeri'),
                  onTap: () => Navigator.pop(c, ImageSource.gallery)),
            ]),
          ));
  if (source == null) return null;
  if (source == ImageSource.camera && !await Permission.camera.request().isGranted) return null;
  final file = await ImagePicker().pickImage(source: source, maxWidth: 1600, imageQuality: 85);
  return file == null ? null : base64Encode(await file.readAsBytes());
}

class StatusViewer extends StatefulWidget {
  const StatusViewer(this.name, this.items, {super.key});
  final String name;
  final List items;

  @override
  State<StatusViewer> createState() => _StatusViewerState();
}

class _StatusViewerState extends State<StatusViewer> with SingleTickerProviderStateMixin {
  late final progress = AnimationController(vsync: this, duration: const Duration(seconds: 5))
    ..addStatusListener((s) {
      if (s == AnimationStatus.completed) next();
    })
    ..forward();
  int at = 0;

  void next() {
    if (at + 1 >= widget.items.length) return Navigator.pop(context);
    setState(() => at++);
    progress.forward(from: 0);
  }

  @override
  void dispose() {
    progress.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final item = widget.items[at] as Map;
    return Scaffold(
      backgroundColor: Colors.black,
      body: SafeArea(
        child: GestureDetector(
          onTap: next,
          onLongPressStart: (_) => progress.stop(),
          onLongPressEnd: (_) => progress.forward(),
          child: Column(children: [
            AnimatedBuilder(
              animation: progress,
              builder: (_, __) => Row(children: [
                for (var i = 0; i < widget.items.length; i++)
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.all(2),
                      child: LinearProgressIndicator(value: i < at ? 1 : (i == at ? progress.value : 0), color: green),
                    ),
                  ),
              ]),
            ),
            ListTile(
              leading: const BackButton(color: Colors.white),
              title: Text(widget.name, style: const TextStyle(color: Colors.white)),
            ),
            Expanded(child: Center(child: Image.network(item['url'] as String))),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(item['caption'] as String? ?? '', style: const TextStyle(color: Colors.white)),
            ),
          ]),
        ),
      ),
    );
  }
}

class Settings extends StatelessWidget {
  const Settings(this.name, this.run, this.showWeb, this.logout, {super.key});
  final String name;
  final void Function(String js) run;
  final VoidCallback showWeb, logout;
  void open(BuildContext context, String js) {
    Navigator.pop(context);
    run(js);
    showWeb();
  }

  @override
  Widget build(BuildContext context) {
    Widget item(IconData icon, String title, String label) => ListTile(
          leading: CircleAvatar(backgroundColor: green.withValues(alpha: .15), child: Icon(icon, color: green)),
          title: Text(title),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => open(context,
              "openSettings();[...settingsPage.querySelectorAll('button')].find(b=>b.textContent.trim()===${jsonEncode(label)})?.click()"),
        );
    return Scaffold(
      appBar: AppBar(title: const Text('Pengaturan')),
      body: ListView(children: [
        ListTile(
          contentPadding: const EdgeInsets.all(16),
          leading: avatar(name),
          title: Text(name, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
          subtitle: const Text('Ketuk untuk ubah profil dan foto'),
          onTap: () => open(context, "document.getElementById('prof').click()"),
        ),
        const Divider(),
        item(Icons.lock_outline, 'Privasi', 'Privasi dan terakhir dilihat'),
        item(Icons.wallpaper, 'Tampilan dan wallpaper', 'Tampilan dan wallpaper'),
        item(Icons.notifications_outlined, 'Notifikasi dan suara', 'Notifikasi dan suara'),
        item(Icons.emoji_emotions_outlined, 'Stiker', 'Stiker'),
        const Divider(),
        ListTile(
          leading: const Icon(Icons.logout, color: Colors.red),
          title: const Text('Keluar'),
          onTap: () {
            Navigator.pop(context);
            logout();
          },
        ),
      ]),
    );
  }
}
