// Cari pesan. Hasilnya dikembalikan ke pemanggil: id chat (String) atau pesan (Json).
import 'dart:async';

import 'package:flutter/material.dart';

import 'data.dart';
import 'native_ui.dart';

class SearchPage extends StatefulWidget {
  const SearchPage(this.data, {super.key, this.chat});
  final Data data;

  /// null berarti cari di semua chat.
  final String? chat;

  @override
  State<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<SearchPage> {
  Timer? timer;
  int turn = 0;
  String query = '';
  List<Json>? found;
  bool busy = false, failed = false;

  Data get data => widget.data;

  void changed(String text) {
    timer?.cancel();
    final mine = ++turn;
    setState(() {
      query = text.trim();
      found = null;
      failed = false;
      busy = query.length >= 2;
    });
    if (!busy) return;
    timer = Timer(const Duration(milliseconds: 300), () async {
      List<Json>? result;
      try {
        result = await data.search(query, widget.chat);
      } catch (_) {}
      if (!mounted || mine != turn) return;
      setState(() {
        found = result;
        failed = result == null;
        busy = false;
      });
    });
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final q = query.toLowerCase();
    final names = widget.chat != null || q.isEmpty
        ? const <ChatItem>[]
        : data.chats().where((c) => c.title.toLowerCase().contains(q)).toList();
    return Scaffold(
      appBar: AppBar(
        title: TextField(
          autofocus: true,
          maxLength: 100,
          onChanged: changed,
          decoration: InputDecoration(
              hintText: widget.chat == null ? 'Cari chat atau pesan' : 'Cari di chat ini',
              counterText: '',
              border: InputBorder.none),
        ),
      ),
      body: ListView(children: [
        for (final c in names)
          ListTile(
              leading: chatAvatar(data, c.id),
              title: Text(c.title),
              onTap: () => Navigator.pop(context, c.id)),
        if (names.isNotEmpty) const Divider(),
        if (busy) const LinearProgressIndicator(color: green),
        if (failed) const ListTile(title: Text('Pencarian gagal. Periksa internet.')),
        if (found != null && found!.isEmpty) const ListTile(title: Text('Tidak ada pesan yang cocok.')),
        for (final m in found ?? const <Json>[])
          ListTile(
              title: Text('${data.name(data.partner(m))}  ·  ${stamp(m['created_at'] as String)}',
                  style: const TextStyle(fontSize: 12, color: Colors.grey)),
              subtitle: Text((m['file_name'] ?? m['body']) as String,
                  maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15)),
              onTap: () => Navigator.pop(context, m)),
      ]),
    );
  }
}
