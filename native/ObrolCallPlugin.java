package app.obrol.chat;

import android.app.Activity;
import android.app.ActivityManager;
import android.Manifest;
import android.database.Cursor;
import android.provider.ContactsContract;
import com.getcapacitor.JSArray;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import android.media.projection.MediaProjectionManager;
import android.view.View;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import android.content.ContentResolver;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.MimeTypeMap;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "ObrolCall", permissions = {
        @Permission(alias = "contacts", strings = { Manifest.permission.READ_CONTACTS })
})
public class ObrolCallPlugin extends Plugin {
    private volatile boolean updating;
    static volatile boolean inCall;

    @PluginMethod
    public void start(PluginCall call) {
        Context context = getContext();
        Intent service = new Intent(context, VoiceService.class)
                .putExtra("options", call.getString("options"))
                .putExtra("name", call.getString("name"));
        try {
            VoiceService.state = "{\"active\":false}";
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(service);
            else context.startService(service);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(new JSObject().put("state", VoiceService.state));
    }

    @PluginMethod
    public void command(PluginCall call) {
        VoiceService service = VoiceService.running;
        if (service != null) {
            if ("mute".equals(call.getString("name"))) service.run("mute()");
            else service.finishCall();
        }
        call.resolve();
    }

    // simpan media/dokumen ke galeri atau folder Unduhan (Android 10 ke atas, tanpa izin tambahan)
    @PluginMethod
    public void save(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) {
            call.reject("android lama");
            return;
        }
        String url = call.getString("url");
        String data = call.getString("data");
        String name = call.getString("name", "file").replaceAll("[\\\\/:*?\"<>|]", "_");
        String kind = call.getString("kind", "file");
        String hint = call.getString("mime", "");
        Context context = getContext();
        new Thread(() -> {
            ContentResolver resolver = context.getContentResolver();
            Uri item = null;
            try {
                InputStream in;
                String mime = hint;
                if (data != null) {
                    in = new ByteArrayInputStream(Base64.decode(data, Base64.DEFAULT));
                } else {
                    if (url == null || !url.startsWith("https://")) throw new IOException("alamat tidak valid");
                    HttpURLConnection http = (HttpURLConnection) new URL(url).openConnection();
                    http.setConnectTimeout(10000);
                    http.setReadTimeout(30000);
                    if (http.getResponseCode() != 200) throw new IOException("gagal mengunduh");
                    mime = http.getContentType();
                    in = http.getInputStream();
                }
                mime = mime == null ? "" : mime.split(";")[0].trim();
                int dot = name.lastIndexOf('.');
                if (mime.isEmpty() || "application/octet-stream".equals(mime)) {
                    String known = dot < 0 ? null : MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(dot + 1).toLowerCase());
                    mime = known == null ? "application/octet-stream" : known;
                }
                String file = name;
                if (dot < 0) {
                    String extension = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime);
                    if (extension == null && mime.contains("/")) extension = mime.substring(mime.indexOf('/') + 1);
                    file = name + "." + extension;
                }
                Uri target = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                String folder = Environment.DIRECTORY_DOWNLOADS;
                if ("image".equals(kind) && mime.startsWith("image/")) {
                    target = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                    folder = Environment.DIRECTORY_PICTURES;
                } else if ("video".equals(kind) && mime.startsWith("video/")) {
                    target = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
                    folder = Environment.DIRECTORY_MOVIES;
                }
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, file);
                values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, folder + "/Obrol");
                values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                item = resolver.insert(target, values);
                if (item == null) throw new IOException("tidak bisa membuat file");
                try (InputStream source = in; OutputStream out = resolver.openOutputStream(item)) {
                    byte[] buffer = new byte[65536];
                    int n;
                    while ((n = source.read(buffer)) > 0) out.write(buffer, 0, n);
                }
                values.clear();
                values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                resolver.update(item, values, null, null);
                call.resolve(new JSObject().put("folder", folder + "/Obrol"));
            } catch (Exception e) {
                if (item != null) resolver.delete(item, null, null);
                call.reject(e.getMessage());
            }
        }).start();
    }

    // unduh APK versi baru di dalam aplikasi, lalu langsung buka layar pasang Android
    @PluginMethod
    public void update(PluginCall call) {
        Context context = getContext();
        String url = call.getString("url", "");
        if (!url.startsWith("https://")) {
            call.reject("alamat tidak valid");
            return;
        }
        // Android 8 ke atas: pengguna harus mengizinkan Obrol memasang aplikasi (cukup sekali)
        if (Build.VERSION.SDK_INT >= 26 && !context.getPackageManager().canRequestPackageInstalls()) {
            context.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + context.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            call.resolve(new JSObject().put("status", "izin"));
            return;
        }
        if (updating) {
            call.reject("sedang mengunduh");
            return;
        }
        updating = true;
        new Thread(() -> {
            File apk = new File(context.getCacheDir(), "obrol-update.apk");
            try {
                HttpURLConnection http = (HttpURLConnection) new URL(url).openConnection();
                http.setConnectTimeout(10000);
                http.setReadTimeout(30000);
                if (http.getResponseCode() != 200) throw new IOException("gagal mengunduh");
                long total = http.getContentLength();
                try (InputStream in = http.getInputStream(); OutputStream out = new FileOutputStream(apk)) {
                    byte[] buffer = new byte[65536];
                    long done = 0;
                    int n, last = -1;
                    while ((n = in.read(buffer)) > 0) {
                        out.write(buffer, 0, n);
                        done += n;
                        int percent = total > 0 ? (int) (done * 100 / total) : 0;
                        if (percent != last) notifyListeners("updateProgress", new JSObject().put("percent", last = percent));
                    }
                    if (total > 0 && done != total) throw new IOException("unduhan terputus");
                }
                Uri file = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", apk);
                context.startActivity(new Intent(Intent.ACTION_VIEW)
                        .setDataAndType(file, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION));
                call.resolve(new JSObject().put("status", "pasang"));
            } catch (Exception e) {
                apk.delete();
                call.reject(e.getMessage());
            } finally {
                updating = false;
            }
        }).start();
    }

    // nama dan nomor dari kontak HP, hanya setelah pengguna mengizinkan
    @PluginMethod
    public void contacts(PluginCall call) {
        if (getPermissionState("contacts") != PermissionState.GRANTED) {
            requestPermissionForAlias("contacts", call, "contactsResult");
            return;
        }
        readContacts(call);
    }

    @PermissionCallback
    private void contactsResult(PluginCall call) {
        if (getPermissionState("contacts") == PermissionState.GRANTED) readContacts(call);
        else call.reject("izin kontak ditolak");
    }

    private void readContacts(PluginCall call) {
        new Thread(() -> {
            String[] columns = {
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER
            };
            try (Cursor cursor = getContext().getContentResolver().query(
                    ContactsContract.CommonDataKinds.Phone.CONTENT_URI, columns, null, null, null)) {
                JSArray list = new JSArray();
                while (cursor != null && cursor.moveToNext() && list.length() < 5000) {
                    list.put(new JSObject().put("name", cursor.getString(0)).put("phone", cursor.getString(1)));
                }
                call.resolve(new JSObject().put("contacts", list));
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        }).start();
    }

    // chat dibuka atau dibalas: buang notifikasi pesannya
    @PluginMethod
    public void clearNotif(PluginCall call) {
        String tag = call.getString("tag");
        if (tag != null) Notifications.clear(getContext(), tag);
        call.resolve();
    }

    // bagikan layar atau suara HP: minta persetujuan Android sekali, lalu jalankan ScreenService
    @PluginMethod
    public void startScreen(PluginCall call) {
        capture(call, "screen");
    }

    @PluginMethod
    public void startAudio(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) {
            call.reject("butuh Android 10 ke atas");
            return;
        }
        capture(call, "audio");
    }

    private void capture(PluginCall call, String want) {
        listen();
        if (ScreenService.running != null) {
            send(call, new Intent(getContext(), ScreenService.class).putExtra("want", want));
            return;
        }
        call.getData().put("want", want);
        MediaProjectionManager manager = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        startActivityForResult(call, manager.createScreenCaptureIntent(), "screenResult");
    }

    @ActivityCallback
    private void screenResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("dibatalkan");
            return;
        }
        send(call, new Intent(getContext(), ScreenService.class)
                .putExtra("want", call.getString("want"))
                .putExtra("data", result.getData()));
    }

    private void send(PluginCall call, Intent service) {
        try {
            if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(service);
            else getContext().startService(service);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    private void listen() {
        ScreenService.listener = new ScreenService.Listener() {
            @Override
            public void frame(String jpeg) {
                // WebView tetap dianggap terlihat saat pengguna membuka aplikasi lain
                getActivity().runOnUiThread(() -> getBridge().getWebView().dispatchWindowVisibilityChanged(View.VISIBLE));
                notifyListeners("screenFrame", new JSObject().put("jpeg", jpeg));
            }

            @Override
            public void stopped() {
                notifyListeners("screenStop", new JSObject());
            }

            @Override
            public void audio(String pcm) {
                notifyListeners("deviceAudio", new JSObject().put("pcm", pcm));
            }

            @Override
            public void audioStopped() {
                notifyListeners("deviceAudioStop", new JSObject());
            }
        };
    }

    @PluginMethod
    public void stopScreen(PluginCall call) {
        stopCapture(call, "stopScreen");
    }

    @PluginMethod
    public void stopAudio(PluginCall call) {
        stopCapture(call, "stopAudio");
    }

    private void stopCapture(PluginCall call, String want) {
        if (ScreenService.running == null) call.resolve();
        else send(call, new Intent(getContext(), ScreenService.class).putExtra("want", want));
    }

    // loudspeaker atau earpiece/headset; reset=true mengembalikan pengaturan suara normal
    @PluginMethod
    public void speaker(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (Boolean.TRUE.equals(call.getBoolean("reset", false))) {
            if (Build.VERSION.SDK_INT >= 31) audio.clearCommunicationDevice();
            else audio.setSpeakerphoneOn(false);
            audio.setMode(AudioManager.MODE_NORMAL);
        } else {
            audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
            if (Build.VERSION.SDK_INT >= 31) {
                AudioDeviceInfo pick = null;
                for (AudioDeviceInfo device : audio.getAvailableCommunicationDevices()) {
                    int type = device.getType();
                    if (on) {
                        if (type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) pick = device;
                    } else if (type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                            || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || type == AudioDeviceInfo.TYPE_USB_HEADSET) {
                        pick = device;
                    } else if (type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE && pick == null) {
                        pick = device;
                    }
                }
                if (pick != null) audio.setCommunicationDevice(pick);
            } else {
                audio.setSpeakerphoneOn(on);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void set(PluginCall call) {
        boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        boolean video = Boolean.TRUE.equals(call.getBoolean("video", false));
        Context context = getContext();
        Intent service = new Intent(context, CallService.class).putExtra("video", video);
        inCall = active;
        // jangan biarkan Android mematikan proses WebView di latar belakang selama panggilan
        if (Build.VERSION.SDK_INT >= 26) getActivity().runOnUiThread(() -> getBridge().getWebView()
                .setRendererPriorityPolicy(android.webkit.WebView.RENDERER_PRIORITY_IMPORTANT, !active));
        try {
            if (!active) context.stopService(service);
            else if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(service);
            else context.startService(service);
            // selama panggilan, sembunyikan dari daftar aplikasi terbaru supaya tidak ikut tergeser
            ActivityManager am = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
            for (ActivityManager.AppTask task : am.getAppTasks()) task.setExcludeFromRecents(active);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }
}
