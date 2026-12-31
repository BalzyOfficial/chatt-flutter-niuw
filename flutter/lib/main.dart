import 'dart:async';
import 'dart:collection';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:path_provider/path_provider.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:supabase_flutter/supabase_flutter.dart';

import 'auth_ui.dart';
import 'chat_ui.dart';
import 'data.dart';
import 'look.dart';
import 'media_ui.dart';
import 'native_ui.dart';
import 'people_ui.dart';
import 'search_ui.dart';
import 'shim.dart';
import 'ui.dart';

// Web tertanam di APK (android assets), disajikan lewat https lokal.
const home = 'https://appassets.androidplatform.net/index.html';

final navigator = GlobalKey<NavigatorState>();

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initSupabase();
  await loadLook();
  runApp(ValueListenableBuilder<Look>(
      valueListenable: look,
      builder: (_, l, __) => MaterialApp(
          title: 'Obrol',
          navigatorKey: navigator,
          debugShowCheckedModeBanner: false,
          themeMode: l.mode,
          theme: ThemeData(colorSchemeSeed: l.palette.$2),
          darkTheme: ThemeData(colorSchemeSeed: l.palette.$2, brightness: Brightness.dark),
          home: const Gate())));
}

/// Layar masuk atau aplikasi, mengikuti sesi Supabase.
class Gate extends StatefulWidget {
  const Gate({super.key});

  @override
  State<Gate> createState() => _GateState();
}

class _GateState extends State<Gate> {
  late final StreamSubscription<AuthState> sub;

  @override
  void initState() {
    super.initState();
    sub = sb.auth.onAuthStateChange.listen((s) {
      if (s.event == AuthChangeEvent.signedOut) navigator.currentState?.popUntil((r) => r.isFirst);
      if (mounted) setState(() {});
    }, onError: (Object e) => debugPrint('sesi: $e'));
    recovering.addListener(redraw);
  }

  void redraw() => setState(() {});

  @override
  void dispose() {
    sub.cancel();
    recovering.removeListener(redraw);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final user = sb.auth.currentSession?.user.id;
    if (user == null || recovering.value) return const Auth();
    return Shell(key: ValueKey(user));
  }
}

class Shell extends StatefulWidget {
  const Shell({super.key});

  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> with WidgetsBindingObserver {
  InAppWebViewController? web;
  late final Data data = Data()..start();
  late final StreamSubscription<AuthState> tokens;
  bool offline = false;
  Map state = {'page': 'load'};
  String last = '';
  bool forceWeb = false;
  String? chat;
  int? jumpTo;
  int opened = 0;
  int tab = 0;
  bool lookImported = false;
  Timer? timer;

  Future<void> refresh() async {
    final raw = await web?.evaluateJavascript(source: snapshotJs);
    if (raw is! String || raw == last || !mounted) return;
    final next = jsonDecode(raw) as Map;
    final toast = next['toast'] as String? ?? '';
    if (toast.isNotEmpty && toast != state['toast'] && next['page'] == 'home' && !forceWeb) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(toast)));
    }
    if (state['page'] == 'web' && next['page'] == 'home') data.reloadSoon();
    // panggilan, kunci PIN, dan dialog web tidak boleh tertutup halaman Flutter
    if (!forceWeb &&
        ((next['call'] == true && state['call'] != true) || (next['page'] == 'web' && state['page'] == 'home'))) {
      navigator.currentState?.popUntil((r) => r.isFirst);
    }
    // web membuka chat sendiri (notifikasi diketuk): tampilkan di layar baru
    final room = next['room'] as String? ?? '';
    final fromWeb = !forceWeb && next['page'] == 'home' && room.isNotEmpty && room != state['room'] && room != chat;
    setState(() {
      state = next;
      last = raw;
    });
    if (next['page'] == 'home' && !lookImported) {
      lookImported = true;
      final old = await call("return localStorage.getItem('look')");
      if (old is String) await importWebLook(old);
    }
    if (fromWeb) {
      openChat(room);
      leaveWebRoom();
    }
  }

  Future<dynamic> call(String body, [Map<String, dynamic> args = const {}]) async =>
      (await web?.callAsyncJavaScript(functionBody: body, arguments: args))?.value;

  Future<void> run(String js) async {
    await web?.evaluateJavascript(source: js);
    await refresh();
  }

  void openChat(String id, [int? jump]) {
    navigator.currentState?.popUntil((r) => r.isFirst);
    setState(() {
      chat = id;
      jumpTo = jump;
      opened++;
    });
    clearNotif(id);
  }

  Future<void> clearNotif(String id) async {
    try {
      await channel.invokeMethod<String>(
          'native', {'plugin': 'ObrolCall', 'method': 'clearNotif', 'args': jsonEncode({'tag': id})});
    } catch (_) {}
  }

  // web ikut keluar dari chat supaya tidak menandai pesan baru sebagai dibaca
  void leaveWebRoom() =>
      run("{const r=document.getElementById('room'), c=document.getElementById('call'); if(r && !r.hidden && c.hidden) document.getElementById('back').click()}");

  void closeChat() {
    setState(() => chat = null);
    leaveWebRoom();
  }

  void leaveWeb() {
    setState(() => forceWeb = false);
    leaveWebRoom();
    // kontak, sematan, dan "hapus untuk saya" tidak disiarkan realtime
    data.reloadSoon();
  }

  Future<void> openWeb(String id, [String? button]) async {
    if (button == null) setState(() => forceWeb = true);
    await call(r'''
      if (typeof loadGroups === 'function' && isGroup && !groups.has(id)) await loadGroups();
      await loadNames([id]);
      open(id);
      if (button) document.getElementById(button).click();
    ''', {'id': id, 'button': button, 'isGroup': data.groups.containsKey(id)});
    await refresh();
  }

  Future<void> newChat() async {
    final input = TextEditingController();
    final answer = await showDialog<String>(
        context: context,
        builder: (c) => AlertDialog(
              title: const Text('Chat baru'),
              content: TextField(
                  controller: input,
                  autofocus: true,
                  autocorrect: false,
                  decoration: const InputDecoration(labelText: 'Username teman')),
              actions: [
                TextButton(onPressed: () => Navigator.pop(c, ':grup'), child: const Text('Buat grup')),
                FilledButton(onPressed: () => Navigator.pop(c, input.text), child: const Text('Mulai')),
              ],
            ));
    if (answer == null || !mounted) return;
    if (answer == ':grup') return push<void>(context, NewGroupPage(data, nav));
    final name = answer.trim().toLowerCase();
    if (name.isEmpty) return;
    String? id;
    try {
      id = await data.findUser(name);
    } catch (_) {}
    if (!mounted) return;
    if (id == null) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Username tidak ditemukan.')));
      return;
    }
    openChat(id);
  }

  Future<void> search() async {
    final result = await Navigator.push<Object>(context, MaterialPageRoute(builder: (_) => SearchPage(data)));
    if (!mounted) return;
    if (result is String) openChat(result);
    if (result is Map) openChat(data.partner(result.cast<String, dynamic>()), result['id'] as int);
  }

  /// Tampilkan web lalu jalankan [js] di sana (fitur yang belum pindah).
  Future<void> showWeb(String js) async {
    navigator.currentState?.popUntil((r) => r.isFirst);
    setState(() => forceWeb = true);
    await run(js);
  }

  late final Nav nav = Nav(openChat: openChat, openWeb: openWeb, run: run, showWeb: showWeb, call: call);

  void selectTab(int i) {
    setState(() => tab = i);
    run("document.querySelector('nav button[data-t=\"${tabs[i]}\"]')?.click()");
  }

  Future<void> logout() async {
    final before = sb.auth.currentSession?.refreshToken;
    // lewat web dulu: ia menghapus pendaftaran notifikasi perangkat ini
    await run("document.getElementById('logout').onclick?.()");
    await Future<void>.delayed(const Duration(seconds: 4));
    if (before != null && sb.auth.currentSession?.refreshToken == before) {
      await sb.auth.signOut(scope: SignOutScope.local);
    }
  }

  Future<dynamic> session(List<dynamic> a) async {
    if (!ours(await web?.getUrl())) return null;
    if (a.first == 'ambil') return webSession();
    await webSignedOut();
    return null;
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s != AppLifecycleState.resumed) return;
    data.reloadSoon();
    if (chat != null) clearNotif(chat!);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    timer?.cancel();
    tokens.cancel();
    channel.setMethodCallHandler(null);
    data.dispose();
    super.dispose();
  }

  bool ours(Uri? u) => u?.scheme == 'https' && u?.host == Uri.parse(home).host;

  Future<void> back() async {
    if (forceWeb) return leaveWeb();
    // layar web yang sedang terbuka (panggilan, dialog, halaman) ditangani web sendiri
    if (state['page'] == 'web') return run("window.__capEvent?.('App','backButton',{})");
    if (chat != null) {
      if (chatBack?.call() != true) closeChat();
      return;
    }
    if (tab != 0) return selectTab(0);
    await SystemNavigator.pop();
  }

  static const channel = MethodChannel('obrol');

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    tokens = sb.auth.onAuthStateChange.listen((s) {
      final token = s.session?.accessToken;
      if (s.event == AuthChangeEvent.tokenRefreshed && token != null) {
        web?.evaluateJavascript(source: "typeof db !== 'undefined' && db.realtime.setAuth(${jsonEncode(token)})");
      }
    }, onError: (Object e) => debugPrint('sesi: $e'));
    timer = Timer.periodic(const Duration(milliseconds: 700), (_) => refresh());
    channel.setMethodCallHandler((c) async {
      final a = c.arguments as Map;
      await web?.evaluateJavascript(
          source: 'window.__capEvent?.(${jsonEncode(a['plugin'])},${jsonEncode(a['event'])},${a['data']})');
    });
  }

  Future<Map<String, String>> native(List<dynamic> a) async {
    try {
      if (!ours(await web?.getUrl())) throw 'asal ditolak';
      final plugin = a[0] as String, method = a[1] as String;
      final args = jsonDecode(a[2] as String) as Map<String, dynamic>;
      if (plugin == 'Filesystem') return {'ok': jsonEncode(await writeFile(args))};
      if (plugin == 'Share') return {'ok': jsonEncode(await share(args))};
      if (plugin == 'CapacitorHttp') return {'ok': jsonEncode(await httpGet(args))};
      final r = await channel.invokeMethod<String>(
          'native', {'plugin': plugin, 'method': method, 'args': a[2]});
      return {'ok': r ?? '{}'};
    } on PlatformException catch (e) {
      return {'error': e.message ?? 'gagal'};
    } catch (e) {
      return {'error': '$e'};
    }
  }

  Future<Map<String, String>> writeFile(Map<String, dynamic> a) async {
    final name = (a['path'] as String).replaceAll(RegExp(r'[^\w.\- ]'), '_');
    final file = File('${(await getTemporaryDirectory()).path}/$name');
    await file.writeAsBytes(base64Decode(a['data'] as String));
    return {'uri': file.uri.toString()};
  }

  Future<Map<String, String>> share(Map<String, dynamic> a) async {
    final files = (a['files'] as List?)?.map((u) => XFile(Uri.parse(u as String).toFilePath())).toList();
    final text = [a['text'], a['url']].whereType<String>().join('\n');
    await SharePlus.instance.share(ShareParams(
        files: files, text: text.isEmpty ? null : text, title: a['title'] as String?));
    return {};
  }

  Future<Map<String, dynamic>> httpGet(Map<String, dynamic> a) async {
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 4);
    try {
      final req = await client.getUrl(Uri.parse(a['url'] as String));
      (a['headers'] as Map?)?.forEach((k, v) => req.headers.set(k as String, v as String));
      final res = await req.close().timeout(const Duration(seconds: 8));
      final bytes = <int>[];
      await for (final chunk in res.timeout(const Duration(seconds: 8))) {
        bytes.addAll(chunk);
        if (bytes.length > 3000000) throw 'terlalu besar';
      }
      return {
        'status': res.statusCode,
        'url': res.redirects.isEmpty ? a['url'] : res.redirects.last.location.toString(),
        'data': a['responseType'] == 'blob'
            ? base64Encode(bytes)
            : utf8.decode(bytes, allowMalformed: true),
      };
    } finally {
      client.close();
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) back();
      },
      child: Scaffold(
        backgroundColor: const Color(0xFF008069),
        body: SafeArea(
          child: Stack(children: [
            InAppWebView(
              initialUrlRequest: URLRequest(url: WebUri(home)),
              initialSettings: InAppWebViewSettings(
                webViewAssetLoader: WebViewAssetLoader(
                    pathHandlers: [AssetsPathHandler(path: '/')]),
                mediaPlaybackRequiresUserGesture: false,
                allowsInlineMediaPlayback: true,
                useShouldOverrideUrlLoading: true,
              ),
              initialUserScripts: UnmodifiableListView([
                UserScript(
                    source: shimJs + mediaJs,
                    injectionTime: UserScriptInjectionTime.AT_DOCUMENT_START),
              ]),
              onWebViewCreated: (c) {
                web = c;
                c.addJavaScriptHandler(handlerName: 'native', callback: native);
                c.addJavaScriptHandler(handlerName: 'sesi', callback: session);
              },
              onPermissionRequest: (c, request) async {
                var ok = ours(request.origin);
                if (ok && request.resources.contains(PermissionResourceType.CAMERA)) {
                  ok = await Permission.camera.request().isGranted;
                }
                if (ok && request.resources.contains(PermissionResourceType.MICROPHONE)) {
                  ok = await Permission.microphone.request().isGranted;
                }
                return PermissionResponse(
                    resources: request.resources,
                    action: ok
                        ? PermissionResponseAction.GRANT
                        : PermissionResponseAction.DENY);
              },
              shouldOverrideUrlLoading: (c, action) async {
                final url = action.request.url;
                if (url == null || !action.isForMainFrame || ours(url)) {
                  return NavigationActionPolicy.ALLOW;
                }
                await launchUrl(url, mode: LaunchMode.externalApplication);
                return NavigationActionPolicy.CANCEL;
              },
              onReceivedError: (c, request, error) {
                if (request.isForMainFrame ?? false) {
                  setState(() => offline = true);
                }
              },
            ),
            // halaman web (panggilan, dialog, dan fitur yang belum pindah) terlihat saat page == 'web'.
            // Tampilan Flutter hanya disembunyikan, tidak dibuang, supaya ketikan dan rekaman tidak hilang.
            Positioned.fill(
              child: Offstage(
                offstage: forceWeb || state['page'] == 'web',
                child: ListenableBuilder(
                  listenable: Listenable.merge([data, look]),
                  builder: (_, __) => chat == null
                      ? Home(
                          data: data,
                          web: state,
                          tab: tab,
                          onTab: selectTab,
                          nav: nav,
                          search: search,
                          newChat: newChat,
                          showWeb: () => setState(() => forceWeb = true),
                          logout: logout)
                      : Chat(
                          key: ValueKey('$chat#$opened'),
                          data: data,
                          id: chat!,
                          jumpTo: jumpTo,
                          openChat: openChat,
                          info: () => push<void>(context, ProfilePage(data, chat!, nav)),
                          close: closeChat,
                          openWeb: ([String? button]) => openWeb(chat!, button),
                          run: run,
                          call: call),
                ),
              ),
            ),
            if (forceWeb)
              Positioned(
                right: 12,
                top: 70,
                child: FilledButton.tonal(
                    onPressed: leaveWeb,
                    child: const Text('Tampilan baru')),
              ),
            if (offline)
              Container(
                color: const Color(0xFF111B21),
                alignment: Alignment.center,
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  const Text('Tidak bisa terhubung. Periksa internet.',
                      style: TextStyle(color: Colors.white)),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: () {
                      setState(() => offline = false);
                      web?.loadUrl(urlRequest: URLRequest(url: WebUri(home)));
                    },
                    child: const Text('Coba lagi'),
                  ),
                ]),
              ),
          ]),
        ),
      ),
    );
  }
}
