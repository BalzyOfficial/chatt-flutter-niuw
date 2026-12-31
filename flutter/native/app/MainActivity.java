package app.obrol.chat;

import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.view.View;
import android.webkit.WebView;
import com.getcapacitor.*;
import com.google.firebase.messaging.FirebaseMessaging;
import io.flutter.embedding.android.FlutterActivity;
import io.flutter.embedding.engine.FlutterEngine;
import io.flutter.plugin.common.MethodChannel;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends FlutterActivity {
    private final Map<String, Plugin> plugins = new HashMap<>();
    private MethodChannel channel;
    private Handler worker;
    private MethodChannel.Result permResult;

    @Override
    public void configureFlutterEngine(FlutterEngine engine) {
        super.configureFlutterEngine(engine);
        HandlerThread t = new HandlerThread("obrol");
        t.start();
        worker = new Handler(t.getLooper());
        channel = new MethodChannel(engine.getDartExecutor().getBinaryMessenger(), "obrol");
        add("ObrolCall", new ObrolCallPlugin());
        add("Ikon", new IkonPlugin());
        channel.setMethodCallHandler((c, result) -> {
            String plugin = c.argument("plugin"), method = c.argument("method"), args = c.argument("args");
            if ("PushNotifications".equals(plugin)) push(method, result);
            else if ("App".equals(plugin)) info(result);
            else if ("Buka".equals(plugin)) open(args, result);
            else run(plugins.get(plugin), method, args, result);
        });
    }

    private void add(String name, Plugin p) {
        p.attach(this, (event, data) -> emit(name, event, data));
        plugins.put(name, p);
    }

    private void emit(String plugin, String event, JSObject data) {
        Map<String, String> m = new HashMap<>();
        m.put("plugin", plugin);
        m.put("event", event);
        m.put("data", data.toString());
        channel.invokeMethod("event", m);
    }

    private void run(Plugin p, String method, String args, MethodChannel.Result result) {
        worker.post(() -> {
            try {
                java.lang.reflect.Method m = p.getClass().getMethod(method, PluginCall.class);
                if (!m.isAnnotationPresent(PluginMethod.class)) throw new NoSuchMethodException(method);
                m.invoke(p, new PluginCall(this, new JSObject(args), result));
            } catch (Exception e) {
                runOnUiThread(() -> result.error("gagal", String.valueOf(e), null));
            }
        });
    }

    // buka dokumen yang sudah diunduh dengan aplikasi lain
    private void open(String args, MethodChannel.Result result) {
        try {
            java.io.File file = new java.io.File(new JSObject(args).getString("path"));
            android.net.Uri uri = androidx.core.content.FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", file);
            String name = file.getName();
            String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT);
            String mime = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
            startActivity(new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, mime == null ? "*/*" : mime)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
            result.success("{}");
        } catch (Exception e) {
            result.error("gagal", String.valueOf(e), null);
        }
    }

    private void info(MethodChannel.Result result) {
        try {
            android.content.pm.PackageInfo i = getPackageManager().getPackageInfo(getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= 28 ? i.getLongVersionCode() : i.versionCode;
            result.success(new JSObject().put("build", String.valueOf(code)).put("version", i.versionName).toString());
        } catch (Exception e) {
            result.error("gagal", e.getMessage(), null);
        }
    }

    private boolean notifAllowed() {
        return Build.VERSION.SDK_INT < 33
                || checkSelfPermission("android.permission.POST_NOTIFICATIONS") == 0;
    }

    private void push(String method, MethodChannel.Result result) {
        String state = new JSObject().put("receive", notifAllowed() ? "granted" : "prompt").toString();
        if ("requestPermissions".equals(method) && !notifAllowed()) {
            permResult = result;
            requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, 7003);
            return;
        }
        if ("register".equals(method) && com.google.firebase.FirebaseApp.getApps(this).isEmpty()) {
            emit("PushNotifications", "registrationError", new JSObject()); // APK tanpa google-services.json
        } else if ("register".equals(method)) {
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
                if (task.isSuccessful()) emit("PushNotifications", "registration", new JSObject().put("value", task.getResult()));
                else emit("PushNotifications", "registrationError", new JSObject());
            });
        }
        result.success(state);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] grants) {
        super.onRequestPermissionsResult(code, perms, grants);
        if (code == 7003 && permResult != null) {
            permResult.success(new JSObject().put("receive", notifAllowed() ? "granted" : "denied").toString());
            permResult = null;
        }
        for (Plugin p : plugins.values()) if (code == 7001) p.result(code, 0, null);
    }

    @Override
    public void onActivityResult(int code, int res, Intent data) {
        super.onActivityResult(code, res, data);
        if (code == 7002) plugins.get("ObrolCall").result(code, res, data);
    }

    @Override
    public void onResume() {
        super.onResume();
        if (channel != null) emit("App", "appStateChange", new JSObject().put("isActive", true));
    }

    // selama panggilan, WebView tetap dianggap terlihat saat pindah aplikasi
    @Override
    public void onStop() {
        super.onStop();
        if (!ObrolCallPlugin.inCall) return;
        WebView web = new Bridge(this).getWebView();
        if (web == null) return;
        for (int delay : new int[] {0, 300, 1500}) web.postDelayed(() -> {
            if (!ObrolCallPlugin.inCall) return;
            web.dispatchWindowVisibilityChanged(View.VISIBLE);
            web.resumeTimers();
        }, delay);
    }
}
