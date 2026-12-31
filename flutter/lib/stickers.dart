// Stiker dan reaksi: nama yang sama dengan web, gambarnya dirender ke PNG.
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import 'data.dart';
import 'native_ui.dart';

const builtinStickers = [
  'senang', 'sedih', 'marah', 'kaget', 'kedip', 'tidur', 'senyum', 'ketawa', 'love', 'hati', 'jempol', 'tepuk',
  'api', 'wow', 'pesta', 'kopi', 'halo', 'sip', 'mantap', 'kucing', 'anjing', 'bintang', 'bunga', 'peluk',
];

/// Stiker bergerak (Noto Animated Emoji, CC BY 4.0), sama dengan premium.js.
const premiumStickers = [
  '1f602', '1f923', '1f970', '1f60d', '1f618', '1f60e', '1f973', '1f62d', '1f97a', '1f621', '1f92f', '1f914',
  '1f644', '1f634', '1f631', '1f480', '1f921', '1f47b', '2764_fe0f', '1f494', '1f525', '1f389', '1f44d',
  '1f44f', '1f64f', '1f680',
];

bool isSticker(String name) =>
    builtinStickers.contains(name) || (name.startsWith('prem-') && premiumStickers.contains(name.substring(5)));

Widget stickerImage(String name, double size) {
  if (builtinStickers.contains(name)) {
    return Image.asset('assets/stiker/$name.png', width: size, height: size);
  }
  return Image.network('https://fonts.gstatic.com/s/e/notoemoji/latest/${name.substring(5)}/512.webp',
      width: size,
      height: size,
      cacheWidth: (size * 3).round(),
      errorBuilder: (_, __, ___) => SizedBox(width: size, height: size, child: const Icon(Icons.broken_image_outlined)));
}

/// Gambar dari penyimpanan (stiker sendiri, foto).
Widget storedImage(Data data, String path, double size, {BoxFit fit = BoxFit.contain}) => FutureBuilder<String>(
    future: data.url(path),
    builder: (_, s) {
      final url = s.data ?? '';
      if (url.isEmpty) {
        return SizedBox(width: size, height: size, child: const Center(child: CircularProgressIndicator()));
      }
      return Image.network(url,
          width: size,
          height: size,
          fit: fit,
          errorBuilder: (_, __, ___) => SizedBox(width: size, height: size, child: const Icon(Icons.broken_image_outlined)));
    });

/// Panel pilih stiker di bawah kotak ketik.
class StickerPanel extends StatefulWidget {
  const StickerPanel({super.key, required this.data, required this.onPick, required this.onPickOwn, required this.fail});
  final Data data;
  final void Function(String name) onPick;
  final void Function(String path) onPickOwn;
  final void Function(Object error) fail;

  @override
  State<StickerPanel> createState() => _StickerPanelState();
}

class _StickerPanelState extends State<StickerPanel> {
  List<String> own = [];

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final list = await widget.data.ownStickers();
      if (mounted) setState(() => own = list);
    } catch (_) {}
  }

  Future<void> create() async {
    try {
      final file = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 256, maxHeight: 256);
      if (file == null) return;
      final png = file.name.toLowerCase().endsWith('.png');
      await widget.data.addSticker(await file.readAsBytes(), png ? 'image/png' : 'image/jpeg');
      await load();
    } catch (e) {
      widget.fail(e);
    }
  }

  Future<void> remove(String path) async {
    final ok = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(title: const Text('Hapus stiker ini?'), actions: [
              TextButton(onPressed: () => Navigator.pop(c), child: const Text('Batal')),
              FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Hapus')),
            ]));
    if (ok != true) return;
    try {
      await widget.data.removeSticker(path);
      await load();
    } catch (_) {
      widget.fail('Stiker gagal dihapus.');
    }
  }

  Widget grid(List<Widget> children) => SliverGrid.extent(maxCrossAxisExtent: 76, children: children);

  Widget cell(Widget child, VoidCallback onTap, [VoidCallback? onHold]) => InkWell(
      onTap: onTap, onLongPress: onHold, child: Padding(padding: const EdgeInsets.all(8), child: child));

  Widget title(String text) => SliverToBoxAdapter(
      child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
          child: Text(text, style: const TextStyle(fontSize: 12, color: Colors.grey))));

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 260,
      child: CustomScrollView(slivers: [
        title('Stiker kamu (tahan untuk hapus)'),
        grid([
          cell(const Icon(Icons.add_circle_outline, size: 36, color: green), create),
          for (final path in own)
            cell(storedImage(widget.data, path, 60), () => widget.onPickOwn(path), () => remove(path)),
        ]),
        title('Stiker'),
        grid([for (final n in builtinStickers) cell(stickerImage(n, 60), () => widget.onPick(n))]),
        title('Premium bergerak'),
        grid([for (final k in premiumStickers) cell(stickerImage('prem-$k', 60), () => widget.onPick('prem-$k'))]),
      ]),
    );
  }
}
