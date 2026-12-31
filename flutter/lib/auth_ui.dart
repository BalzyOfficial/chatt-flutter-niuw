// Masuk, daftar, verifikasi, dan lupa kata sandi langsung lewat supabase_flutter.
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'data.dart';
import 'native_ui.dart' show green;

/// true selama kata sandi baru belum tersimpan, supaya layar lupa sandi tidak tertutup.
final recovering = ValueNotifier(false);

enum Layar { form, verify, forgot, reset }

class Auth extends StatefulWidget {
  const Auth({super.key});

  @override
  State<Auth> createState() => _AuthState();
}

class _AuthState extends State<Auth> with SingleTickerProviderStateMixin {
  late final anim = AnimationController(vsync: this, duration: const Duration(seconds: 8));
  final email = TextEditingController(), pass = TextEditingController();
  final user = TextEditingController(), code = TextEditingController();
  bool signup = false, hide = true, busy = false, recovered = false;
  Layar step = Layar.form;
  String message = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    MediaQuery.disableAnimationsOf(context) ? anim.stop() : anim.repeat();
  }

  @override
  void dispose() {
    anim.dispose();
    for (final c in [email, pass, user, code]) {
      c.dispose();
    }
    super.dispose();
  }

  String get mail => email.text.trim();

  void go(Layar next, [String text = '']) {
    if (!mounted) return;
    setState(() {
      step = next;
      message = text;
      code.clear();
    });
  }

  void say(String text) {
    if (mounted) setState(() => message = text);
  }

  Future<void> act(Future<void> Function() job) async {
    FocusScope.of(context).unfocus();
    setState(() {
      busy = true;
      message = '';
    });
    try {
      await job();
    } on AuthException catch (e) {
      if (RegExp('not confirmed', caseSensitive: false).hasMatch(e.message)) {
        go(Layar.verify);
      } else if (RegExp('database error', caseSensitive: false).hasMatch(e.message)) {
        say('Username sudah dipakai.');
      } else {
        say(e.message);
      }
    } catch (_) {
      say('Gagal. Periksa internet.');
    }
    if (mounted) setState(() => busy = false);
  }

  // beri tahu pemilik email kalau ada yang mendaftar ulang (sama seperti web)
  Future<void> warnExisting() async {
    try {
      await sb.functions.invoke('notif-email', body: {'aksi': 'daftar', 'email': mail});
    } catch (_) {}
  }

  Future<void> submit() async {
    final name = user.text.trim().toLowerCase();
    if (mail.isEmpty || pass.text.isEmpty) return say('Isi email dan kata sandi.');
    if (!signup) {
      return act(() async => await sb.auth.signInWithPassword(email: mail, password: pass.text));
    }
    if (!RegExp(r'^[a-z0-9_]{3,20}$').hasMatch(name)) return say('Username 3-20 huruf, angka, atau _.');
    return act(() async {
      try {
        final r = await sb.auth.signUp(
            email: mail, password: pass.text, data: {'username': name}, emailRedirectTo: webUrl);
        if (r.user?.identities?.isEmpty ?? false) await warnExisting();
        if (r.session == null) go(Layar.verify);
      } on AuthException catch (e) {
        if (e.message.toLowerCase().contains('already registered')) await warnExisting();
        rethrow;
      }
    });
  }

  Future<void> confirm() => act(() async {
        try {
          await sb.auth.verifyOTP(email: mail, token: code.text.trim(), type: OtpType.signup);
        } on AuthException {
          say('Kode salah atau kedaluwarsa.');
        }
      });

  Future<void> resend() => act(() async {
        await sb.auth.resend(type: OtpType.signup, email: mail, emailRedirectTo: webUrl);
        say('Email dikirim ulang.');
      });

  Future<void> sendReset() async {
    if (mail.isEmpty) return say('Isi email dulu.');
    return act(() async {
      await sb.auth.resetPasswordForEmail(mail, redirectTo: webUrl);
      recovered = false;
      pass.clear();
      go(Layar.reset, 'Kalau email terdaftar, kodenya dikirim. Cek juga folder spam.');
    });
  }

  Future<void> cancelReset() async {
    if (sb.auth.currentSession != null) await sb.auth.signOut(scope: SignOutScope.local);
    recovering.value = false;
    go(Layar.form);
  }

  // verifikasi kode membuat sesi, jadi layar ini ditutup setelah sandi tersimpan
  Future<void> savePassword() async {
    if (pass.text.length < 6) return say('Kata sandi minimal 6 karakter.');
    final token = code.text.trim(), address = mail, password = pass.text;
    recovering.value = true;
    await act(() async {
      if (!recovered) {
        await sb.auth.verifyOTP(email: address, token: token, type: OtpType.recovery);
        recovered = true;
      }
      await sb.auth.updateUser(UserAttributes(password: password));
      recovering.value = false;
    });
    // gagal sebelum punya sesi: biarkan di layar ini
    if (sb.auth.currentSession == null) recovering.value = false;
  }

  Widget field(TextEditingController c, String label, IconData icon,
          {TextInputType? type, bool secret = false}) =>
      Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextField(
          controller: c,
          keyboardType: type,
          obscureText: secret && hide,
          autocorrect: false,
          enableSuggestions: !secret,
          decoration: InputDecoration(
            labelText: label,
            prefixIcon: Icon(icon, color: green),
            suffixIcon: secret
                ? IconButton(
                    tooltip: hide ? 'Tampilkan kata sandi' : 'Sembunyikan kata sandi',
                    icon: Icon(hide ? Icons.visibility_off : Icons.visibility),
                    onPressed: () => setState(() => hide = !hide))
                : null,
            filled: true,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide.none),
          ),
        ),
      );

  Widget button(String text, VoidCallback onTap) => SizedBox(
        width: double.infinity,
        height: 52,
        child: FilledButton(
          style: FilledButton.styleFrom(backgroundColor: green, foregroundColor: Colors.white),
          onPressed: busy ? null : onTap,
          child: busy
              ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2))
              : Text(text, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
        ),
      );

  // gelembung chat yang melayang pelan
  Widget bubble(double x, double y, double size, double phase) => AnimatedBuilder(
        animation: anim,
        builder: (_, child) => Positioned(
            left: x * MediaQuery.sizeOf(context).width,
            top: y + sin(anim.value * 2 * pi + phase) * 14,
            child: child!),
        child: Icon(Icons.chat_bubble, size: size, color: Colors.white.withValues(alpha: .18)),
      );

  @override
  Widget build(BuildContext context) {
    final verify = step == Layar.verify;
    final title = switch (step) {
      Layar.form => 'Obrol',
      Layar.verify => 'Cek email kamu',
      Layar.forgot => 'Lupa kata sandi',
      Layar.reset => 'Kata sandi baru',
    };
    final subtitle = switch (step) {
      Layar.form => signup ? 'Yuk, buat akun baru' : 'Senang ketemu lagi!',
      Layar.verify => 'Email dikirim ke $mail. Masukkan kodenya atau klik tautan di email.',
      Layar.forgot => 'Kode dikirim ke email akun',
      Layar.reset => mail,
    };
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
            gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFF00C9A7), Color(0xFF008069), Color(0xFF12324A)])),
        child: Stack(children: [
          bubble(.08, 50, 46, 0),
          bubble(.74, 90, 70, 2),
          bubble(.55, 24, 30, 4),
          Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: 1),
                duration: const Duration(milliseconds: 700),
                curve: Curves.easeOutCubic,
                builder: (_, t, child) =>
                    Opacity(opacity: t, child: Transform.translate(offset: Offset(0, 40 * (1 - t)), child: child)),
                child: Column(children: [
                  CircleAvatar(
                      radius: 40,
                      backgroundColor: Colors.white,
                      child: Icon(verify ? Icons.mark_email_unread : Icons.forum, size: 42, color: green)),
                  const SizedBox(height: 12),
                  Text(title,
                      style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800)),
                  Text(subtitle,
                      textAlign: TextAlign.center, style: const TextStyle(color: Colors.white70)),
                  const SizedBox(height: 20),
                  Card(
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
                    child: Padding(
                      padding: const EdgeInsets.all(18),
                      child: Column(children: [
                        if (message.isNotEmpty)
                          Padding(
                              padding: const EdgeInsets.only(bottom: 12),
                              child: Text(message, textAlign: TextAlign.center,
                                  style: TextStyle(color: Theme.of(context).colorScheme.error))),
                        if (step == Layar.verify) ...[
                          field(code, 'Kode verifikasi', Icons.pin, type: TextInputType.number),
                          button('Verifikasi', confirm),
                          TextButton(onPressed: busy ? null : resend, child: const Text('Kirim ulang email')),
                          TextButton(onPressed: () => go(Layar.form), child: const Text('Kembali')),
                        ] else if (step == Layar.forgot) ...[
                          field(email, 'Email akun', Icons.mail_outline, type: TextInputType.emailAddress),
                          button('Kirim kode', sendReset),
                          TextButton(onPressed: () => go(Layar.form), child: const Text('Kembali')),
                        ] else if (step == Layar.reset) ...[
                          field(code, 'Kode dari email', Icons.pin, type: TextInputType.number),
                          field(pass, 'Kata sandi baru (min. 6)', Icons.lock_outline, secret: true),
                          button('Simpan', savePassword),
                          TextButton(onPressed: cancelReset, child: const Text('Kembali')),
                        ] else ...[
                          SizedBox(
                            width: double.infinity,
                            child: SegmentedButton<bool>(
                              showSelectedIcon: false,
                              segments: const [
                                ButtonSegment(value: false, label: Text('Masuk')),
                                ButtonSegment(value: true, label: Text('Daftar')),
                              ],
                              selected: {signup},
                              onSelectionChanged: (s) => setState(() => signup = s.first),
                            ),
                          ),
                          const SizedBox(height: 16),
                          AnimatedSize(
                              duration: const Duration(milliseconds: 250),
                              child: signup ? field(user, 'Username', Icons.alternate_email) : const SizedBox(width: double.infinity)),
                          field(email, 'Email', Icons.mail_outline, type: TextInputType.emailAddress),
                          field(pass, 'Kata sandi (min. 6)', Icons.lock_outline, secret: true),
                          button(signup ? 'Buat akun' : 'Masuk', submit),
                          if (!signup)
                            TextButton(onPressed: () => go(Layar.forgot), child: const Text('Lupa kata sandi?')),
                        ],
                      ]),
                    ),
                  ),
                ]),
              ),
            ),
          ),
        ]),
      ),
    );
  }
}
