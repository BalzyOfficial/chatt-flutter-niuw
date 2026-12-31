// Tampilan: tema, warna, wallpaper, dan ukuran huruf. Disimpan di HP ini.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

const colorChoices = {
  'hijau': ('Hijau', Color(0xFF00A884), Color(0xFFD9FDD3), Color(0xFF005C4B)),
  'biru': ('Biru', Color(0xFF2A9DDB), Color(0xFFDCEFFF), Color(0xFF1F4E73)),
  'ungu': ('Ungu', Color(0xFF8A63D2), Color(0xFFECE3FF), Color(0xFF4A367C)),
  'merah': ('Merah', Color(0xFFD9487A), Color(0xFFFFE0EA), Color(0xFF7A2845)),
};
const wallChoices = {'titik': 'Titik', 'polos': 'Polos', 'garis': 'Garis', 'senja': 'Senja', 'laut': 'Laut'};

class Look {
  const Look({this.theme = 'auto', this.color = 'hijau', this.wall = 'titik', this.size = 16, this.photo = ''});
  final String theme, color, wall, photo;
  final double size;

  (String, Color, Color, Color) get palette => colorChoices[color] ?? colorChoices['hijau']!;
  ThemeMode get mode => theme == 'light' ? ThemeMode.light : (theme == 'dark' ? ThemeMode.dark : ThemeMode.system);

  Look copy({String? theme, String? color, String? wall, double? size, String? photo}) => Look(
      theme: theme ?? this.theme,
      color: color ?? this.color,
      wall: wall ?? this.wall,
      size: size ?? this.size,
      photo: photo ?? this.photo);

  Map<String, dynamic> toJson() => {'theme': theme, 'color': color, 'wall': wall, 'size': size.round()};
}

final look = ValueNotifier(const Look());

Future<void> loadLook() async {
  final p = await SharedPreferences.getInstance();
  look.value = Look(
      theme: p.getString('theme') ?? 'auto',
      color: p.getString('color') ?? 'hijau',
      wall: p.getString('wall') ?? 'titik',
      size: p.getDouble('size') ?? 16,
      photo: p.getString('photo') ?? '');
}

Future<void> saveLook(Look next) async {
  look.value = next;
  final p = await SharedPreferences.getInstance();
  await p.setString('theme', next.theme);
  await p.setString('color', next.color);
  await p.setString('wall', next.wall);
  await p.setDouble('size', next.size);
  await p.setString('photo', next.photo);
}

Future<String> saveWallpaper(List<int> bytes) async {
  final dir = await getApplicationDocumentsDirectory();
  final file = File('${dir.path}/wallpaper-${DateTime.now().millisecondsSinceEpoch}.jpg');
  await file.writeAsBytes(bytes);
  return file.path;
}

/// Pertama kali: ambil pengaturan tampilan lama dari web.
Future<void> importWebLook(String raw) async {
  final p = await SharedPreferences.getInstance();
  if (p.containsKey('theme')) return;
  try {
    final j = jsonDecode(raw) as Map;
    var photo = '';
    final data = j['photo'] as String? ?? '';
    if (data.startsWith('data:image/')) photo = await saveWallpaper(base64Decode(data.substring(data.indexOf(',') + 1)));
    await saveLook(Look(
        theme: j['theme'] as String? ?? 'auto',
        color: j['color'] as String? ?? 'hijau',
        wall: j['wall'] as String? ?? 'titik',
        size: (j['size'] as num?)?.toDouble() ?? 16,
        photo: photo));
  } catch (_) {}
}

class _Pattern extends CustomPainter {
  _Pattern(this.stripes);
  final bool stripes;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = const Color(0x33888888);
    if (stripes) {
      paint.strokeWidth = 2;
      for (var x = -size.height; x < size.width; x += 20) {
        canvas.drawLine(Offset(x, size.height), Offset(x + size.height, 0), paint);
      }
    } else {
      for (var x = 9.0; x < size.width; x += 18) {
        for (var y = 9.0; y < size.height; y += 18) {
          canvas.drawCircle(Offset(x, y), 1.2, paint);
        }
      }
    }
  }

  @override
  bool shouldRepaint(_Pattern old) => old.stripes != stripes;
}

/// Latar ruang chat sesuai pilihan.
Widget wallpaper(BuildContext context, Widget child) {
  final l = look.value;
  final dark = Theme.of(context).brightness == Brightness.dark;
  final base = dark ? const Color(0xFF0B141A) : const Color(0xFFEFE7DD);
  if (l.photo.isNotEmpty && File(l.photo).existsSync()) {
    return DecoratedBox(
        decoration: BoxDecoration(image: DecorationImage(image: FileImage(File(l.photo)), fit: BoxFit.cover)),
        child: child);
  }
  final gradient = l.wall == 'senja'
      ? const [Color(0x55FFB26B), Color(0x558A63D2)]
      : (l.wall == 'laut' ? const [Color(0x552A9DDB), Color(0x5500A884)] : null);
  return ColoredBox(
    color: base,
    child: gradient != null
        ? DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(colors: gradient, begin: Alignment.topLeft, end: Alignment.bottomRight)), child: child)
        : l.wall == 'polos'
            ? child
            : RepaintBoundary(child: CustomPaint(painter: _Pattern(l.wall == 'garis'), child: child)),
  );
}
