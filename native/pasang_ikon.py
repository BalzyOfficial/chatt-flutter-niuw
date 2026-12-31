# Pindahkan ikon peluncur dari MainActivity ke activity-alias, satu per warna.
import re

path = 'android/app/src/main/AndroidManifest.xml'
xml = open(path).read()
pola = re.compile(r'\s*<intent-filter>\s*<action android:name="android.intent.action.MAIN"\s*/>\s*'
                  r'<category android:name="android.intent.category.LAUNCHER"\s*/>\s*</intent-filter>')
xml, n = pola.subn('', xml)
assert n == 1, 'intent-filter LAUNCHER tidak ditemukan, manifest tidak diubah'

alias = ''
for nama, ikon, bulat in [('ungu', 'ic_launcher', 'ic_launcher_round'), ('hijau', 'ikon_hijau', 'ikon_hijau'),
                          ('gelap', 'ikon_gelap', 'ikon_gelap'), ('jingga', 'ikon_jingga', 'ikon_jingga')]:
    alias += f'''
        <activity-alias android:name=".Ikon_{nama}" android:targetActivity=".MainActivity"
            android:enabled="{'true' if nama == 'ungu' else 'false'}" android:exported="true"
            android:icon="@mipmap/{ikon}" android:roundIcon="@mipmap/{bulat}">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>'''
xml = xml.replace('</application>', alias + '\n    </application>', 1)
open(path, 'w').write(xml)
