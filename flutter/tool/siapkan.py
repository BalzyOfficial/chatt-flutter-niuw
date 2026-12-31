# Dijalankan setelah `flutter create`: manifest, ikon, applicationId, tanda tangan.
import os, pathlib, re, shutil

root = pathlib.Path(__file__).resolve().parents[2]
android = root / 'flutter/android/app'

def ubah(path, pola, ganti):
    teks, n = re.subn(pola, ganti, path.read_text(), count=1)
    assert n == 1, f'pola tidak ditemukan di {path.name}: {pola}'
    path.write_text(teks)

manifest = android / 'src/main/AndroidManifest.xml'
izin = ''.join(f'    <uses-permission android:name="android.permission.{p}"/>\n' for p in [
    'INTERNET', 'CAMERA', 'RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS', 'READ_CONTACTS', 'POST_NOTIFICATIONS',
    'WAKE_LOCK', 'VIBRATE', 'USE_FULL_SCREEN_INTENT', 'REQUEST_INSTALL_PACKAGES', 'FOREGROUND_SERVICE',
    'FOREGROUND_SERVICE_MICROPHONE', 'FOREGROUND_SERVICE_CAMERA', 'FOREGROUND_SERVICE_MEDIA_PROJECTION'])
komponen = '''
        <service android:name=".ScreenService" android:exported="false" android:foregroundServiceType="mediaProjection"/>
        <service android:name=".CallService" android:exported="false" android:foregroundServiceType="microphone|camera"/>
        <service android:name=".VoiceService" android:exported="false" android:foregroundServiceType="microphone"/>
        <receiver android:name=".NotificationActionReceiver" android:exported="false"/>
        <service android:name=".ObrolMessagingService" android:exported="false">
            <intent-filter><action android:name="com.google.firebase.MESSAGING_EVENT"/></intent-filter>
        </service>
        <provider android:name="androidx.core.content.FileProvider" android:authorities="app.obrol.chat.fileprovider"
            android:exported="false" android:grantUriPermissions="true">
            <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/jalur"/>
        </provider>
    </application>'''
ubah(manifest, r'(?m)^(\s*)<application', izin + r'\1<application')
ubah(manifest, r'android:label="[^"]*"', 'android:label="Obrol" android:roundIcon="@mipmap/ic_launcher_round"')
ubah(manifest, r'\s*</application>', komponen)

main = android / 'src/main'
res = main / 'res'
for f in (root / 'native/res').rglob('*'):
    rel = f.relative_to(root / 'native/res')
    if f.is_file() and (rel.parts[0].startswith(('mipmap', 'raw')) or rel.parts[0] == 'values'):
        (res / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(f, res / rel)
(res / 'xml').mkdir(exist_ok=True)
(res / 'xml/jalur.xml').write_text('''<paths xmlns:android="http://schemas.android.com/apk/res/android">
  <cache-path name="c" path="."/><files-path name="f" path="."/>
  <external-files-path name="e" path="."/><external-cache-path name="ec" path="."/>
</paths>''')

java = main / 'java'
pkg = java / 'app/obrol/chat'
shutil.rmtree(main / 'kotlin', ignore_errors=True)
shutil.copytree(root / 'flutter/native/com', java / 'com', dirs_exist_ok=True)
pkg.mkdir(parents=True, exist_ok=True)
for f in (root / 'native').glob('*.java'):
    if f.name != 'MainActivity.java':
        shutil.copy(f, pkg / f.name)
shutil.copy(root / 'flutter/native/app/MainActivity.java', pkg)
fcm = pkg / 'ObrolMessagingService.java'
ubah(fcm, r'import com\.capacitorjs[^;]*;', 'import com.google.firebase.messaging.FirebaseMessagingService;')
ubah(fcm, r'extends MessagingService', 'extends FirebaseMessagingService')
ubah(fcm, r'super\.onMessageReceived\(message\);', '')

aset = main / 'assets/public'
for src in ['engine.js', 'js/campur.js']:
    (aset / src).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(root / src, aset / src)

# google-services.json di root repo ada di luar hasil ekstrak zip, jadi dicari juga di sana
gs_repo = pathlib.Path(os.environ.get('GITHUB_WORKSPACE', root)) / 'google-services.json'
if not (android / 'google-services.json').exists() and gs_repo.exists():
    shutil.copy(gs_repo, android / 'google-services.json')

gradle = android / 'build.gradle.kts'
ubah(gradle, r'namespace = "[^"]*"', 'namespace = "app.obrol.chat"')
ubah(gradle, r'applicationId = "[^"]*"', 'applicationId = "app.obrol.chat"')
if (android / 'google-services.json').exists():
    ubah(gradle, r'id\("com\.android\.application"\)', 'id("com.android.application")\n    id("com.google.gms.google-services")')
    ubah(android.parent / 'settings.gradle.kts', r'(id\("com\.android\.application"\)[^\n]*)',
         r'\1\n    id("com.google.gms.google-services") version "4.4.2" apply false')
ubah(gradle, r'(signingConfig = signingConfigs\.getByName\("debug"\))',
     r'\1\n            isMinifyEnabled = false\n            isShrinkResources = false')
gradle.write_text(gradle.read_text() + '''
dependencies {
    implementation("com.google.firebase:firebase-messaging:24.1.0")
    implementation("androidx.core:core:1.13.1")
    implementation("androidx.activity:activity:1.9.3")
}
''')

# Web ditanam di akar assets
web = main / 'assets'
for pola in ['*.html', '*.js', '*.css', '*.json', '*.png', 'js/**/*', 'font/**/*']:
    for f in root.glob(pola):
        if f.is_file() and f.name not in ('capacitor-server.json', 'google-services.json'):
            tujuan = web / f.relative_to(root)
            tujuan.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(f, tujuan)

# Tautan email harus mengarah ke situs publik, bukan alamat lokal APK
ubah(web / 'js/lupa-sandi.js', r"location\.origin \+ '/'", 'window.WEB_URL_OBROL')
for _ in range(2):
    ubah(web / 'js/inti.js', r'location\.origin \+ location\.pathname', 'window.WEB_URL_OBROL')
