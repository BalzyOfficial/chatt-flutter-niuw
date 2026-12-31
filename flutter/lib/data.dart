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
  final Set<int> hidden = {}, starred = {};
  final Set<String> allLoaded = {}; // chat yang pesan lamanya sudah habis
  final Map<String, bool> stories = {}; // user_id -> sudah dilihat semua
  List<Json> storyList = []; // status 24 jam terakhir, lama ke baru
  final Set<int> viewed = {};
  final Map<String, List<Json>> members = {}; // group_id -> baris group_members
  final Map<String, Map<String, int>> reads = {}; // group_id -> user_id -> pesan terakhir dibaca
  final Set<String> blocked = {}, online = {};
  bool showSeen = true;
  RealtimeChannel? _presence;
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
    final presence = _presence = sb.channel('online', opts: RealtimeChannelConfig(private: true, key: me));
    presence.onPresenceSync((_) {
      online
        ..clear()
        ..addAll(presence.presenceState().map((p) => p.key));
      _changed();
    }).subscribe((status, _) {
      if (status == RealtimeSubscribeStatus.subscribed) _share();
    });
    _loadPrivacy();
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
        sb.from('group_reads').select(),
        sb.from('hidden_messages').select('message_id'),
        sb.from('stories').select().gt('created_at', since).order('id', ascending: true),
        sb.from('story_views').select('story_id').eq('user_id', me),
        sb.from('starred_messages').select('message_id'),
        sb.from('group_members').select(),
        sb.from('blocks').select('blocked').eq('blocker', me),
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
      reads.clear();
      groupRead.clear();
      for (final r in rows(4)) {
        final g = r['group_id'] as String;
        (reads[g] ??= {})[r['user_id'] as String] = r['last_read_id'] as int;
        if (r['user_id'] == me) groupRead[g] = r['last_read_id'] as int;
      }
      members.clear();
      for (final r in rows(9)) {
        (members[r['group_id'] as String] ??= []).add(r);
      }
      blocked
        ..clear()
        ..addAll(rows(10).map((b) => b['blocked'] as String));
      hidden
        ..clear()
        ..addAll(rows(5).map((h) => h['message_id'] as int));
      starred
        ..clear()
        ..addAll(rows(8).map((s) => s['message_id'] as int));
      viewed
        ..clear()
        ..addAll(rows(7).map((v) => v['story_id'] as int));
      storyList = rows(6);
      _rings();
      for (final m in list) {
        messages[m['id'] as int] = m;
      }
      // sudah keluar atau dikeluarkan dari grup: buang pesannya
      messages.removeWhere((_, m) => m['group_id'] != null && !groups.containsKey(m['group_id']));
      await _loadProfiles({
        for (final m in messages.values) ...[m['sender'] as String, partner(m)],
        ...contacts.keys,
        ...blocked,
        for (final g in members.values) ...g.map((r) => r['user_id'] as String),
        for (final st in storyList) st['user_id'] as String,
        me,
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
    // media sekali lihat milikku sudah dibuka: hapus berkasnya
    if (m['view_once'] == true && m['sender'] == me && m['viewed_at'] != null &&
        messages[m['id']]?['viewed_at'] == null) {
      sb.storage.from('media').remove([m['body'] as String]).then<void>((_) {}, onError: (_) {});
    }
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
  /// [extra] untuk kolom tambahan: reply_to, file_name, forwarded, preview.
  Future<void> send(String to, String type, String body, [Json extra = const {}]) async {
    final Json row;
    try {
      row = await sb
          .from('messages')
          .insert({groups.containsKey(to) ? 'group_id' : 'receiver': to, 'type': type, 'body': body, ...extra})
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

  Future<String> _store(String folder, Uint8List bytes, String mime) async {
    if (bytes.length > 25 * 1024 * 1024) throw 'Ukuran file lebih dari 25 MB.';
    final path = '$me/$folder/${uuid()}';
    try {
      await sb.storage.from('media').uploadBinary(path, bytes, fileOptions: FileOptions(contentType: mime));
    } catch (_) {
      throw 'Gagal mengunggah. Periksa internet.';
    }
    return path;
  }

  Future<void> upload(String to, String type, Uint8List bytes, String mime, [Json extra = const {}]) async =>
      send(to, type, await _store(to, bytes, mime), extra);

  /// Salin berkas di server ke folder tujuan (penerima hanya boleh membaca foldernya sendiri).
  Future<String> _copy(String from, String to) async {
    final path = '$me/$to/${uuid()}';
    try {
      await sb.storage.from('media').copy(from, path);
    } catch (_) {
      throw 'Berkas tidak bisa disalin.';
    }
    return path;
  }

  static bool hasFile(Json m) =>
      const ['image', 'video', 'audio', 'file'].contains(m['type']) ||
      (m['type'] == 'sticker' && (m['body'] as String).contains('/'));

  Future<void> forward(Json m, String to) async {
    var body = m['body'] as String;
    if (hasFile(m)) body = await _copy(body, to);
    await send(to, m['type'] as String, body, {
      'forwarded': true,
      if (m['file_name'] != null) 'file_name': m['file_name'],
      if (m['preview'] != null) 'preview': m['preview'],
    });
  }

  /// Ambil ulang satu pesan setelah diubah lewat rpc (tanpa menunggu realtime).
  Future<void> _refetch(int id) async {
    try {
      final row = await sb.from('messages').select().eq('id', id).maybeSingle();
      if (row != null) await _put(row);
    } catch (_) {}
  }

  Future<void> _rpc(int id, String fn, Json params) async {
    try {
      await sb.rpc(fn, params: params);
    } on PostgrestException catch (e) {
      throw e.message;
    } catch (_) {
      throw 'Gagal. Periksa internet.';
    }
    await _refetch(id);
  }

  Future<void> react(int id, String name) => _rpc(id, 'react', {'mid': id, 'emoji': name});

  Future<void> edit(int id, String text) => _rpc(id, 'edit_message', {'mid': id, 'new_body': text});

  Future<void> deleteForAll(Json m) async {
    final file = hasFile(m) || m['view_once'] == true ? m['body'] as String : null;
    await _rpc(m['id'] as int, 'delete_message', {'mid': m['id']});
    if (file != null) {
      try {
        await sb.storage.from('media').remove([file]);
      } catch (_) {}
    }
  }

  Future<void> deleteForMe(int id) async {
    try {
      await sb.from('hidden_messages').upsert({'message_id': id}, ignoreDuplicates: true);
    } catch (_) {
      throw 'Gagal menghapus. Periksa internet.';
    }
    hidden.add(id);
    _changed();
  }

  Future<void> star(int id, bool on) async {
    try {
      if (on) {
        await sb.from('starred_messages').upsert({'owner': me, 'message_id': id},
            onConflict: 'owner,message_id', ignoreDuplicates: true);
      } else {
        await sb.from('starred_messages').delete().eq('owner', me).eq('message_id', id);
      }
    } catch (_) {
      throw 'Gagal menyimpan bintang.';
    }
    if (on) {
      starred.add(id);
    } else {
      starred.remove(id);
    }
    _changed();
  }

  PostgrestFilterBuilder<List<Json>> _inChat(String id) {
    final q = sb.from('messages').select();
    return groups.containsKey(id)
        ? q.eq('group_id', id)
        : q.isFilter('group_id', null).or('and(sender.eq.$me,receiver.eq.$id),and(sender.eq.$id,receiver.eq.$me)');
  }

  Future<void> _add(List<Json> rows) async {
    for (final m in rows) {
      messages[m['id'] as int] = m;
    }
    await _loadProfiles({for (final m in rows) m['sender'] as String});
    _changed();
  }

  /// Muat 50 pesan yang lebih lama.
  Future<void> loadOlder(String id) async {
    final list = chat(id);
    var q = _inChat(id);
    if (list.isNotEmpty) q = q.lt('id', list.last['id'] as int);
    final rows = await q.order('id', ascending: false).limit(50);
    if (rows.length < 50) allLoaded.add(id);
    await _add(rows);
  }

  /// Pastikan semua pesan dari [target] sampai yang terbaru sudah termuat.
  Future<void> loadUntil(String id, int target) async {
    final list = chat(id);
    if (list.isNotEmpty && (list.last['id'] as int) <= target) return;
    final end = list.isEmpty ? null : list.last['id'] as int;
    final older = await _inChat(id).lte('id', target).order('id', ascending: false).limit(20);
    var from = target;
    final rows = <Json>[...older];
    for (var page = 0; page < 20; page++) {
      var q = _inChat(id).gt('id', from);
      if (end != null) q = q.lt('id', end);
      final next = await q.order('id', ascending: true).limit(500);
      rows.addAll(next);
      if (next.length < 500) break;
      from = next.last['id'] as int;
    }
    await _add(rows);
  }

  /// Cari teks dan nama dokumen, di satu chat atau semuanya.
  Future<List<Json>> search(String text, [String? id]) async {
    final like = '%${text.replaceAllMapped(RegExp(r'[\\%_]'), (m) => '\\${m[0]}')}%';
    Future<List<Json>> find(String column, String type) {
      final q = id == null ? sb.from('messages').select() : _inChat(id);
      return q.eq('type', type).isFilter('deleted_at', null).ilike(column, like).order('id', ascending: false).limit(30);
    }

    final r = await Future.wait([find('body', 'text'), find('file_name', 'file')]);
    final found = [...r[0], ...r[1]].where((m) => !hidden.contains(m['id'])).toList()
      ..sort((a, b) => (b['id'] as int).compareTo(a['id'] as int));
    await _loadProfiles({for (final m in found) ...[m['sender'] as String, partner(m)]});
    return found;
  }

  void _rings() {
    stories.clear();
    for (final s in storyList) {
      final id = s['user_id'] as String;
      stories[id] = (stories[id] ?? true) && viewed.contains(s['id']);
    }
  }

  /* ---------- Online dan terakhir dilihat ---------- */
  Future<void> _loadPrivacy() async {
    try {
      final row = await sb.from('last_seen').select().eq('user_id', me).maybeSingle();
      showSeen = row?['visible'] != false;
      await sb.rpc('touch_seen');
      await _share();
    } catch (_) {}
  }

  Future<void> _share() async {
    try {
      if (showSeen) {
        await _presence?.track({});
      } else {
        await _presence?.untrack();
      }
    } catch (_) {}
  }

  Future<void> touchSeen() async {
    try {
      await sb.rpc('touch_seen');
    } catch (_) {}
  }

  Future<void> setShowSeen(bool value) async {
    await sb.rpc('touch_seen', params: {'show': value});
    showSeen = value;
    await _share();
    _changed();
  }

  Future<DateTime?> lastSeen(String id) async {
    final row = await sb.from('last_seen').select().eq('user_id', id).maybeSingle();
    return DateTime.tryParse(row?['seen_at'] as String? ?? '')?.toLocal();
  }

  /* ---------- Grup, kontak, blokir, pengaturan chat ---------- */
  bool isGroup(String id) => groups.containsKey(id);

  bool isAdmin(String gid) => members[gid]?.any((m) => m['user_id'] == me && m['admin'] == true) ?? false;

  Future<void> groupAction(String fn, Json params) async {
    try {
      await sb.rpc(fn, params: params);
    } on PostgrestException catch (e) {
      throw e.message;
    }
    await reload();
  }

  Future<String> createGroup(String name, List<String> usernames) async {
    final String id;
    try {
      id = await sb.rpc('create_group', params: {'gname': name, 'unames': usernames}) as String;
    } on PostgrestException catch (e) {
      throw e.message;
    }
    await reload();
    return id;
  }

  /// Anggota yang sudah membaca pesan grup [m] (selain pengirimnya).
  List<String> readers(Json m) => [
        for (final e in (reads[m['group_id']] ?? const <String, int>{}).entries)
          if (e.key != m['sender'] && e.value >= (m['id'] as int)) e.key
      ];

  bool allRead(Json m) {
    final at = DateTime.parse(m['created_at'] as String);
    final others = (members[m['group_id']] ?? const <Json>[]).where((x) =>
        x['user_id'] != m['sender'] && !DateTime.parse(x['joined_at'] as String).isAfter(at));
    final seen = readers(m);
    return others.isNotEmpty && others.every((x) => seen.contains(x['user_id']));
  }

  Future<void> setPref(String chat, Json change) async {
    final next = <String, dynamic>{'pinned': false, 'archived': false, ...?prefs[chat], ...change, 'chat': chat, 'owner': me};
    await sb.from('chat_prefs').upsert(next);
    prefs[chat] = next;
    _changed();
  }

  bool isMuted(String id) =>
      DateTime.tryParse(prefs[id]?['muted_until'] as String? ?? '')?.isAfter(DateTime.now()) ?? false;

  Future<void> saveContact(String id, String name, String phone) async {
    final row = <String, dynamic>{'owner': me, 'contact_id': id, 'name': name, 'phone': phone};
    await sb.from('contacts').upsert(row);
    contacts[id] = row;
    _changed();
  }

  Future<void> deleteContact(String id) async {
    await sb.from('contacts').delete().eq('owner', me).eq('contact_id', id);
    contacts.remove(id);
    _changed();
  }

  Future<void> block(String id, bool on) async {
    if (on) {
      await sb.from('blocks').insert({'blocked': id});
      blocked.add(id);
    } else {
      await sb.from('blocks').delete().eq('blocker', me).eq('blocked', id);
      blocked.remove(id);
    }
    _changed();
  }

  Future<void> loadProfiles(Iterable<String> ids) => _loadProfiles(ids.toSet());

  /// Id akun dari username (boleh akun sendiri: null).
  Future<String?> findByUsername(String username) => findUser(username);

  /* ---------- Profil ---------- */
  Future<void> updateProfile(Json change) async {
    await sb.from('profiles').update(change).eq('id', me);
    profiles[me] = <String, dynamic>{...?profiles[me], ...change};
    _changed();
  }

  Future<void> setAvatar(Uint8List bytes, String mime) async =>
      updateProfile({'avatar': await _store('avatar', bytes, mime)});

  Future<String> storeFile(String folder, Uint8List bytes, String mime) => _store(folder, bytes, mime);

  Future<void> removeFile(String path) async {
    try {
      await sb.storage.from('media').remove([path]);
    } catch (_) {}
  }

  /* ---------- Status ---------- */
  Future<void> addStory(String type, String caption, [Uint8List? bytes, String mime = '']) async {
    final path = bytes == null ? null : await _store('story', bytes, mime);
    try {
      await sb.from('stories').insert({'path': path, 'type': type, 'caption': caption});
    } on PostgrestException catch (e) {
      if (path != null) await removeFile(path);
      throw 'Status belum bisa disimpan: ${e.message}';
    }
    await reload();
  }

  Future<void> deleteStory(Json story) async {
    await sb.from('stories').delete().eq('id', story['id'] as int);
    final path = story['path'] as String?;
    if (path != null) await removeFile(path);
    await reload();
  }

  Future<void> viewStory(Json story) async {
    final id = story['id'] as int;
    if (story['user_id'] == me || !viewed.add(id)) return;
    _rings();
    _changed();
    try {
      await sb.from('story_views').upsert({'story_id': id, 'user_id': me},
          onConflict: 'story_id,user_id', ignoreDuplicates: true);
    } catch (_) {}
  }

  /* ---------- Berbintang dan ekspor ---------- */
  Future<List<Json>> starredMessages() async {
    if (starred.isEmpty) return [];
    final rows = await sb.from('messages').select().inFilter('id', starred.toList()).order('id', ascending: false);
    final list = rows.where((m) => !hidden.contains(m['id']) && m['deleted_at'] == null).toList();
    await _loadProfiles({for (final m in list) ...[m['sender'] as String, partner(m)]});
    return list;
  }

  Future<String> exportChat(String id) async {
    final rows = await _inChat(id).order('id', ascending: false).limit(1000);
    await _loadProfiles({for (final m in rows) m['sender'] as String});
    return rows.reversed
        .where((m) => !hidden.contains(m['id']) && m['deleted_at'] == null && m['view_once'] != true)
        .map((m) {
      final at = DateTime.parse(m['created_at'] as String).toLocal();
      final who = m['sender'] == me ? 'Saya' : name(m['sender'] as String);
      return '[${at.day}/${at.month}/${at.year} ${at.hour}:${at.minute.toString().padLeft(2, '0')}] '
          '$who: ${m['type'] == 'text' ? m['body'] : '<${m['type']}>'}';
    }).join('\n');
  }

  /// Stiker buatan sendiri: path di penyimpanan.
  Future<List<String>> ownStickers() async {
    final files = await sb.storage.from('media').list(path: '$me/sticker');
    return [for (final f in files) if (!f.name.startsWith('.')) '$me/sticker/${f.name}'];
  }

  Future<void> addSticker(Uint8List bytes, String mime) => _store('sticker', bytes, mime);

  Future<void> removeSticker(String path) => sb.storage.from('media').remove([path]);

  Future<void> sendOwnSticker(String to, String path, [Json extra = const {}]) async =>
      send(to, 'sticker', await _copy(path, to), extra);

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
    final c = _channel, o = _presence;
    if (c != null) sb.removeChannel(c);
    if (o != null) sb.removeChannel(o);
    super.dispose();
  }
}
