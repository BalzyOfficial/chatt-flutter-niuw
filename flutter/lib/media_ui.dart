// Perekam suara (masih lewat web) dan pilih foto.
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
              ListTile(leading: Icon(Icons.photo_camera, color: green), title: Text('Kamera'),
                  onTap: () => Navigator.pop(c, ImageSource.camera)),
              ListTile(leading: Icon(Icons.photo, color: green), title: Text('Galeri'),
                  onTap: () => Navigator.pop(c, ImageSource.gallery)),
            ]),
          ));
  if (source == null) return null;
  if (source == ImageSource.camera && !await Permission.camera.request().isGranted) return null;
  final file = await ImagePicker().pickImage(source: source, maxWidth: 1600, imageQuality: 85);
  return file == null ? null : base64Encode(await file.readAsBytes());
}
