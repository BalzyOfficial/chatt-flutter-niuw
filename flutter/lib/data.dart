// Login dan data lewat supabase_flutter. Flutter satu-satunya pemegang sesi.
import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

// Publishable key: aman ada di aplikasi (sama dengan config.js).
const supabaseUrl = 'https://xhfyyvtbgdmawhibmyts.supabase.co';
const supabaseKey = 'sb_publishable_2D1WcXioZjdJ7fdhVuLUwg_KI1kEPaW';
const webUrl = 'https://chat-oborlan.netlify.app/';

SupabaseClient get sb => Supabase.instance.client;

Future<void> initSupabase() => Supabase.initialize(
    url: supabaseUrl,
    publishableKey: supabaseKey,
    // sama dengan web: tautan email harus bisa dibuka di browser mana pun
    authOptions: const FlutterAuthClientOptions(authFlowType: AuthFlowType.implicit));

bool _fresh(Session s) => (s.expiresAt ?? 0) - DateTime.now().millisecondsSinceEpoch ~/ 1000 > 100;

/// Sesi untuk WebView. null kalau tidak ada token yang masih segar, supaya web tidak mencoba refresh.
Future<String?> webSession() async {
  var s = sb.auth.currentSession;
  if (s != null && !_fresh(s)) {
    try {
      s = (await sb.auth.refreshSession()).session;
    } catch (_) {}
  }
  if (s == null || !_fresh(s)) return null;
  return jsonEncode({...s.toJson(), 'expires_at': s.expiresAt, 'refresh_token': 'dipegang-flutter'});
}

/// Web membuang sesi. Dianggap "keluar" hanya kalau tokennya masih segar
/// (kalau sudah basi, itu cuma kegagalan refresh di sisi web).
Future<void> webSignedOut() async {
  final s = sb.auth.currentSession;
  if (s != null && _fresh(s)) await sb.auth.signOut(scope: SignOutScope.local);
}

String uuid() {
  final r = Random.secure();
  final b = List.generate(16, (_) => r.nextInt(256));
  b[6] = b[6] & 0x0f | 0x40;
  b[8] = b[8] & 0x3f | 0x80;
  final h = b.map((x) => x.toRadixString(16).padLeft(2, '0')).join();
  return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}';
}

typedef Json = Map<String, dynamic>;

class ChatItem {
  ChatItem(this.id, this.title, this.last, this.unread, this.pinned, this.archived, this.muted);
  final String id, title;
  final Json? last;
  final int unread;
  final bool pinned, archived, muted;
}

/// Isi beranda dan chat milik satu akun.
class Data extends ChangeNotifier {
  Data() : me = sb.auth.currentUser!.id;

  final String me;
  final Map<int, Json> messages = {};
  final Map<String, Json> profiles = {}, groups = {}, prefs = {}, contacts = {};
  final Map<String, int> groupRead = {};
  final Set<int> hidden = {};
  final Map<String, bool> stories = {}; // user_id -> sudah dilihat semua
  final Map<String, Future<String>> _urls = {};
  RealtimeChannel? _channel;
  Timer? _debounce;
  bool loading = true, _disposed = false;
  String? error;

  String get username => sb.auth.currentUser?.userMetadata?['username'] as String? ?? '';

  String partner(Json m) =>
      (m['group_id'] ?? (m['sender'] == me ? m['receiver'] : m['sender'])) as String;

  String name(String id) {
    if (id == me) return 'Anda';
    return (contacts[id]?['name'] ?? groups[id]?['name'] ?? profiles[id]?['username'] ?? '?') as String;
  }

  String avatarPath(String id) => (groups[id]?['avatar'] ?? profiles[id]?['avatar'] ?? '') as String;

  Future<String> url(String path) => _urls[path] ??=
      sb.storage.from('media').createSignedUrl(path, 3600 * 12)
        ..catchError((Object e) {
          _urls.remove(path);
          return '';
        });

  void start() {
    _channel = sb
        .channel('aplikasi')
        .onPostgresChanges(
            event: PostgresChangeEvent.insert,
            schema: 'public',
            table: 'messages',
            callback: (p) => _put(p.newRecord))
        .onPostgresChanges(
            event: PostgresChangeEvent.update,
            schema: 'public',
            table: 'messages',
            callback: (p) => _put(p.newRecord))
        .onPostgresChanges(
            event: PostgresChangeEvent.all, schema: 'public', table: 'group_members', callback: (_) => reloadSoon())
        .onPostgresChanges(
            event: PostgresChangeEvent.all, schema: 'public', table: 'groups', callback: (_) => reloadSoon())
        .onPostgresChanges(
            event: PostgresChangeEvent.all, schema: 'public', table: 'group_reads', callback: (_) => reloadSoon())
        // tersambung (lagi): ambil yang terlewat
        .subscribe((status, _) {
      if (status == RealtimeSubscribeStatus.subscribed) reloadSoon();
    });
    reload();
  }

  void reloadSoon() {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), reload);
  }

  Future<void> reload() async {
    try {
      final since = DateTime.now().toUtc().subtract(const Duration(days: 1)).toIso8601String();
      final r = await Future.wait<dynamic>([
        sb.from('messages').select().order('id', ascending: false).limit(500),
        sb.from('groups').select(),
        sb.from('contacts').select(),
        sb.from('chat_prefs').select(),
        sb.from('group_reads').select().eq('user_id', me),
        sb.from('hidden_messages').select('message_id'),
        sb.from('stories').select('id, user_id').gt('created_at', since),
        sb.from('story_views').select('story_id').eq('user_id', me),
      ]);
      List<Json> rows(int i) => List<Json>.from(r[i] as List);
      final list = rows(0);
      groups
        ..clear()
        ..addEntries(rows(1).map((g) => MapEntry(g['id'] as String, g)));
      if (groups.isNotEmpty) {
        list.addAll(await sb
            .from('messages')
            .select()
            .inFilter('group_id', groups.keys.toList())
            .order('id', ascending: false)
            .limit(500));
      }
      contacts
        ..clear()
        ..addEntries(rows(2).map((c) => MapEntry(c['contact_id'] as String, c)));
      prefs
        ..clear()
        ..addEntries(rows(3).map((c) => MapEntry(c['chat'] as String, c)));
      groupRead
        ..clear()
        ..addEntries(rows(4).map((c) => MapEntry(c['group_id'] as String, c['last_read_id'] as int)));
      hidden
        ..clear()
        ..addAll(rows(5).map((h) => h['message_id'] as int));
      final seen = rows(7).map((v) => v['story_id']).toSet();
      stories.clear();
      for (final s in rows(6)) {
        final id = s['user_id'] as String;
        stories[id] = (stories[id] ?? true) && seen.contains(s['id']);
      }
      for (final m in list) {
        messages[m['id'] as int] = m;
      }
      // sudah keluar atau dikeluarkan dari grup: buang pesannya
      messages.removeWhere((_, m) => m['group_id'] != null && !groups.containsKey(m['group_id']));
      await _loadProfiles({
        for (final m in messages.values) ...[m['sender'] as String, partner(m)],
        ...contacts.keys,
      }, refresh: true);
      error = null;
    } catch (e) {
      error = 'Gagal memuat. Periksa internet.';
      debugPrint('muat data: $e');
    }
    loading = false;
    _changed();
  }

  Future<void> _loadProfiles(Set<String> ids, {bool refresh = false}) async {
    final want = ids.where((i) => !groups.containsKey(i) && (refresh || !profiles.containsKey(i))).toList();
    if (want.isEmpty) return;
    final rows = await sb.from('profiles').select().inFilter('id', want);
    for (final p in rows) {
      profiles[p['id'] as String] = p;
    }
  }

  Future<void> _put(Json m) async {
    if (m['id'] == null) return;
    messages[m['id'] as int] = m;
    try {
      if (m['group_id'] != null && !groups.containsKey(m['group_id'])) {
        reloadSoon();
      } else {
        await _loadProfiles({m['sender'] as String, partner(m)});
      }
    } catch (_) {}
    _changed();
  }

  void _changed() {
    if (!_disposed) notifyListeners();
  }

  /// Pesan satu chat, terbaru dulu.
  List<Json> chat(String id) => messages.values
      .where((m) => partner(m) == id && !hidden.contains(m['id']))
      .toList()
    ..sort((a, b) => (b['id'] as int).compareTo(a['id'] as int));

  bool _unread(Json m) {
    if (m['sender'] == me || m['deleted_at'] != null) return false;
    final g = m['group_id'] as String?;
    return g == null ? m['read_at'] == null : (m['id'] as int) > (groupRead[g] ?? 0);
  }

  /// Daftar chat: disematkan dulu, lalu yang terbaru.
  List<ChatItem> chats() {
    final last = <String, Json>{};
    final unread = <String, int>{};
    for (final m in messages.values) {
      if (hidden.contains(m['id'])) continue;
      final id = partner(m);
      if (last[id] == null || (m['id'] as int) > (last[id]!['id'] as int)) last[id] = m;
      if (_unread(m)) unread[id] = (unread[id] ?? 0) + 1;
    }
    final now = DateTime.now();
    final items = [
      for (final id in {...last.keys, ...groups.keys})
        ChatItem(
            id,
            name(id),
            last[id],
            unread[id] ?? 0,
            prefs[id]?['pinned'] == true,
            prefs[id]?['archived'] == true,
            DateTime.tryParse(prefs[id]?['muted_until'] as String? ?? '')?.isAfter(now) ?? false)
    ];
    items.sort((a, b) {
      if (a.pinned != b.pinned) return a.pinned ? -1 : 1;
      return ((b.last?['id'] ?? 0) as int).compareTo((a.last?['id'] ?? 0) as int);
    });
    return items;
  }

  Future<void> markRead(String id) async {
    final list = chat(id).where(_unread).toList();
    if (list.isEmpty) return;
    try {
      if (groups.containsKey(id)) {
        final last = list.first['id'] as int;
        groupRead[id] = last;
        _changed();
        await sb.rpc('mark_group_read', params: {'gid': id, 'last': last});
      } else {
        final rows = await sb
            .from('messages')
            .update({'read_at': DateTime.now().toUtc().toIso8601String()})
            .eq('sender', id)
            .eq('receiver', me)
            .isFilter('read_at', null)
            .select();
        for (final m in rows) {
          messages[m['id'] as int] = m;
        }
        // hanya kalau ada yang berubah, supaya pendengar tidak memanggil terus-menerus
        if (rows.isNotEmpty) _changed();
      }
    } catch (e) {
      debugPrint('tandai dibaca: $e');
    }
  }

  /// Kirim pesan. Melempar pesan kesalahan berbahasa Indonesia kalau gagal.
  Future<void> send(String to, String type, String body) async {
    final Json row;
    try {
      row = await sb
          .from('messages')
          .insert({groups.containsKey(to) ? 'group_id' : 'receiver': to, 'type': type, 'body': body})
          .select()
          .single();
    } on PostgrestException catch (e) {
      throw e.code == '42501' ? 'Pesan tidak bisa dikirim ke pengguna ini.' : 'Gagal mengirim: ${e.message}';
    } catch (_) {
      throw 'Gagal mengirim. Periksa internet.';
    }
    await _put(row);
    // server hanya mengirim satu notifikasi per pesan, jadi aman kalau web juga memanggilnya
    unawaited(sb.functions.invoke('push', body: {'id': row['id']}).then<void>((_) {}, onError: (_) {}));
  }

  Future<void> upload(String to, String type, Uint8List bytes, String mime) async {
    if (bytes.length > 25 * 1024 * 1024) throw 'Ukuran file lebih dari 25 MB.';
    final path = '$me/$to/${uuid()}';
    try {
      await sb.storage.from('media').uploadBinary(path, bytes, fileOptions: FileOptions(contentType: mime));
    } catch (_) {
      throw 'Gagal mengunggah. Periksa internet.';
    }
    await send(to, type, path);
  }

  /// Cari pengguna untuk chat baru.
  Future<String?> findUser(String username) async {
    final p = await sb.from('profiles').select().eq('username', username).maybeSingle();
    if (p == null || p['id'] == me) return null;
    profiles[p['id'] as String] = p;
    return p['id'] as String;
  }

  @override
  void dispose() {
    _disposed = true;
    _debounce?.cancel();
    final c = _channel;
    if (c != null) sb.removeChannel(c);
    super.dispose();
  }
}
