// Alat bantu bersama: dialog singkat, pilih gambar, dan jalur kembali ke layar utama.
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import 'media_ui.dart';
import 'viewers.dart';

/// Yang bisa dilakukan halaman mana pun terhadap layar utama.
class Nav {
  const Nav({required this.openChat, required this.openWeb, required this.run, required this.showWeb, required this.call});
  final void Function(String id, [int? jump]) openChat;

  /// Buka chat di web; [button] 'voice' atau 'video' untuk menelepon.
  final Future<void> Function(String id, [String? button]) openWeb;
  final Future<void> Function(String js) run;

  /// Jalankan [js] di web lalu tampilkan web.
  final Future<void> Function(String js) showWeb;
  final CallJs call;
}

void popToRoot(BuildContext context) => Navigator.of(context).popUntil((r) => r.isFirst);

Future<T?> push<T>(BuildContext context, Widget page) =>
    Navigator.push<T>(context, MaterialPageRoute(builder: (_) => page));

Future<bool> confirm(BuildContext context, String title, [String yes = 'Ya']) async =>
    await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(title: Text(title), actions: [
              TextButton(onPressed: () => Navigator.pop(c), child: const Text('Batal')),
              FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(yes)),
            ])) ??
    false;

/// Minta satu atau beberapa isian. null kalau dibatalkan.
Future<List<String>?> askFields(BuildContext context, String title, List<(String, String, int)> fields) async {
  final values = [for (final f in fields) f.$2];
  return showDialog<List<String>>(
      context: context,
      builder: (c) => AlertDialog(
            title: Text(title),
            content: SingleChildScrollView(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                for (var i = 0; i < fields.length; i++)
                  TextFormField(
                      initialValue: fields[i].$2,
                      autofocus: i == 0,
                      maxLength: fields[i].$3,
                      minLines: 1,
                      maxLines: fields[i].$3 > 200 ? 6 : 1,
                      decoration: InputDecoration(labelText: fields[i].$1),
                      onChanged: (v) => values[i] = v),
              ]),
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(c), child: const Text('Batal')),
              FilledButton(onPressed: () => Navigator.pop(c, [for (final v in values) v.trim()]), child: const Text('Simpan')),
            ],
          ));
}

Future<String?> askText(BuildContext context, String title, {String initial = '', int max = 50}) async =>
    (await askFields(context, title, [('', initial, max)]))?.first;

/// Gambar dari galeri yang sudah diperkecil: (isi, jenis).
Future<(Uint8List, String)?> pickImageBytes(double size) async {
  final file = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: size, maxHeight: size, imageQuality: 85);
  if (file == null) return null;
  final mime = file.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
  return (await file.readAsBytes(), mime);
}

/// Jalankan aksi; kesalahan ditampilkan sebagai pesan singkat.
Future<bool> guard(BuildContext context, Future<void> Function() action, [String? done]) async {
  try {
    await action();
    if (done != null && context.mounted) say(context, done);
    return true;
  } catch (e) {
    if (context.mounted) say(context, e is String ? e : 'Gagal. Periksa internet.');
    return false;
  }
}
