package app.obrol.chat;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

public class VoiceService extends Service {
    static final String HANGUP = "app.obrol.chat.HANGUP";
    private static final String CHANNEL = "panggilan";
    static volatile String state = "{\"active\":false}";
    static VoiceService running;

    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private PowerManager.WakeLock lock;
    private boolean ready;
    private String pending;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && HANGUP.equals(intent.getAction())) {
            finishCall();
            return START_NOT_STICKY;
        }
        String options = intent == null ? null : intent.getStringExtra("options");
        showNotification(intent == null ? "" : String.valueOf(intent.getStringExtra("name")));
        if (options == null || checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            state = "{\"active\":false,\"reason\":\"Izinkan akses mikrofon.\"}";
            stopSelf();
            return START_NOT_STICKY;
        }
        running = this;
        PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
        if (lock != null && lock.isHeld()) lock.release();
        lock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "obrol:telepon");
        lock.acquire(12 * 60 * 60 * 1000L);
        createEngine("begin(" + options + ")");
        return START_NOT_STICKY;
    }

    private void createEngine(String first) {
        try {
            // buang mesin panggilan sebelumnya, supaya panggilan baru benar-benar dimulai
            if (web != null) web.destroy();
            ready = false;
            pending = first;
            web = new WebView(getApplicationContext());
            web.getSettings().setJavaScriptEnabled(true);
            web.getSettings().setMediaPlaybackRequiresUserGesture(false);
            if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
            web.addJavascriptInterface(new Bridge(web), "Android");
            web.setWebChromeClient(new WebChromeClient() {
                @Override
                public void onPermissionRequest(PermissionRequest request) {
                    request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                }
            });
            web.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView view, String url) {
                    if (ready) return;
                    ready = true;
                    run(pending);
                }

                @Override
                public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                    if (view == web) {
                        web.destroy();
                        web = null;
                        state = "{\"active\":false,\"reason\":\"Panggilan terputus.\"}";
                        stopSelf();
                    }
                    return true;
                }
            });
            String html = "<!doctype html><meta charset=\"utf-8\"><audio id=\"a\" autoplay></audio><script>"
                    + asset("public/vendor/peerjs.min.js") + "</script><script>" + asset("public/js/campur.js")
                    + "</script><script>" + asset("public/engine.js") + "</script>";
            web.loadDataWithBaseURL("https://localhost/", html, "text/html", "utf-8", null);
        } catch (Exception e) {
            state = "{\"active\":false,\"reason\":\"Mesin panggilan gagal dimuat.\"}";
            stopSelf();
        }
    }

    private String asset(String path) throws Exception {
        try (InputStream in = getAssets().open(path)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            return out.toString("UTF-8");
        }
    }

    void run(String script) {
        main.post(() -> {
            if (web != null) web.evaluateJavascript(script, null);
        });
    }

    // tutup panggilan; paksa berhenti kalau mesinnya macet dan tidak menjawab
    void finishCall() {
        main.post(() -> {
            WebView current = web;
            if (current == null) {
                stopSelf();
                return;
            }
            current.evaluateJavascript("finish('')", null);
            main.postDelayed(() -> {
                if (web == current) stopSelf();
            }, 2500);
        });
    }

    private class Bridge {
        private final WebView owner;

        Bridge(WebView owner) {
            this.owner = owner;
        }

        @JavascriptInterface
        public void report(String json) {
            if (owner == web) state = json;
        }

        @JavascriptInterface
        public void done() {
            main.post(() -> {
                if (owner == web) stopSelf();
            });
        }
    }

    private void showNotification(String name) {
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager.class).createNotificationChannel(
                    new NotificationChannel(CHANNEL, "Panggilan berlangsung", NotificationManager.IMPORTANCE_LOW));
            builder = new Notification.Builder(this, CHANNEL);
        } else {
            builder = new Notification.Builder(this);
        }
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent end = PendingIntent.getService(this, 1,
                new Intent(this, VoiceService.class).setAction(HANGUP), PendingIntent.FLAG_IMMUTABLE);
        Notification notification = builder
                .setSmallIcon(android.R.drawable.sym_action_call)
                .setContentTitle("Panggilan suara" + (name.isEmpty() ? "" : " dengan " + name))
                .setContentText("Ketuk untuk kembali ke Obrol")
                .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
                .addAction(new Notification.Action.Builder(null, "Tutup", end).build())
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 30
                && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            startForeground(1002, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
        } else {
            startForeground(1002, notification);
        }
    }

    @Override
    public void onDestroy() {
        running = null;
        stopService(new Intent(this, ScreenService.class));
        if (web != null) {
            web.destroy();
            web = null;
        }
        if (lock != null && lock.isHeld()) lock.release();
        if (state.contains("\"active\":true")) state = "{\"active\":false}";
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
