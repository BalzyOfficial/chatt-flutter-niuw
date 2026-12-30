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

import 'auth_ui.dart';
import 'media_ui.dart';
import 'native_ui.dart';
import 'shim.dart';

// Web tertanam di APK (android assets), disajikan lewat https lokal.
const home = 'https://appassets.androidplatform.net/index.html';

void main() => runApp(MaterialApp(
    title: 'Obrol',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(colorSchemeSeed: green),
    darkTheme: ThemeData(colorSchemeSeed: green, brightness: Brightness.dark),
    home: const Shell()));

class Shell extends StatefulWidget {
  const Shell({super.key});

  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  InAppWebViewController? web;
  bool offline = false;
  Map state = {'page': 'web'};
  String last = '';
  bool forceWeb = false;
  Timer? timer;

  Future<void> refresh() async {
    final raw = await web?.evaluateJavascript(source: snapshotJs);
    if (raw is! String || raw == last || !mounted) return;
    final next = jsonDecode(raw) as Map;
    final toast = next['toast'] as String? ?? '';
    if (toast.isNotEmpty && toast != state['toast'] && (next['page'] == 'home' || next['page'] == 'room')) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(toast)));
    }
    setState(() {
      if (next['page'] != state['page']) forceWeb = false;
      state = next;
      last = raw;
    });
  }

  Future<dynamic> call(String body, [Map<String, dynamic> args = const {}]) async =>
      (await web?.callAsyncJavaScript(functionBody: body, arguments: args))?.value;

  Future<void> run(String js) async {
    await web?.evaluateJavascript(source: js);
    await refresh();
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  bool ours(Uri? u) => u?.scheme == 'https' && u?.host == Uri.parse(home).host;

  Future<void> back() async {
    if (forceWeb) return setState(() => forceWeb = false);
    if (state['page'] == 'room') return run("document.getElementById('back').click()");
    if (await web?.canGoBack() ?? false) {
      await web!.goBack();
    } else {
      await SystemNavigator.pop();
    }
  }

  static const channel = MethodChannel('obrol');

  @override
  void initState() {
    super.initState();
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
            if (!forceWeb && state['page'] == 'home')
              Home(state, run, () => setState(() => forceWeb = true), call),
            if (!forceWeb && state['page'] == 'room')
              Chat(state, run, (text) => run("send('text', ${jsonEncode(text)})"),
                  () => setState(() => forceWeb = true), call, key: ValueKey(state['title'])),
            if (!forceWeb && (state['page'] == 'auth' || state['page'] == 'verify'))
              Auth(state, run),
            if (forceWeb)
              Positioned(
                right: 12,
                top: 70,
                child: FilledButton.tonal(
                    onPressed: () => setState(() => forceWeb = false),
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
