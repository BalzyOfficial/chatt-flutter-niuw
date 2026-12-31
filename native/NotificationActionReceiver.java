package app.obrol.chat;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import androidx.core.app.RemoteInput;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

public class NotificationActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        Bundle info = intent.getExtras();
        if (info == null || intent.getAction() == null) return;
        boolean isReply = intent.getAction().endsWith(".reply");
        Bundle typed = RemoteInput.getResultsFromIntent(intent);
        CharSequence text = typed == null ? null : typed.getCharSequence(Notifications.REPLY);
        if (isReply && (text == null || text.toString().trim().isEmpty())) return;

        Context app = context.getApplicationContext();
        PendingResult pending = goAsync();
        Bundle extras = new Bundle(info);
        new Thread(() -> {
            boolean ok = send(extras, isReply ? "reply" : "read", text == null ? "" : text.toString());
            if (isReply) {
                // perbarui dulu: Android menahan penghapusan notifikasi yang baru dibalas sebelum aplikasinya memperbaruinya
                Notifications.message(app, extras, null, ok ? text.toString() : "Gagal mengirim. Buka Obrol untuk mencoba lagi.", true);
                if (ok) SystemClock.sleep(800);
            }
            if (ok) Notifications.clear(app, extras.getString("tag"));
            pending.finish();
        }).start();
    }

    private static boolean send(Bundle info, String action, String text) {
        try {
            URL url = new URL(info.getString("action"));
            if (!"https".equals(url.getProtocol())) return false;
            JSONObject body = new JSONObject()
                    .put("id", Long.parseLong(info.getString("id")))
                    .put("owner", info.getString("owner"))
                    .put("sig", info.getString("sig"))
                    .put("action", action)
                    .put("text", text);
            HttpURLConnection http = (HttpURLConnection) url.openConnection();
            http.setRequestMethod("POST");
            http.setConnectTimeout(4000);
            http.setReadTimeout(4000);
            http.setDoOutput(true);
            http.setRequestProperty("Content-Type", "application/json");
            try (OutputStream out = http.getOutputStream()) {
                out.write(body.toString().getBytes("UTF-8"));
            }
            int status = http.getResponseCode();
            http.disconnect();
            return status >= 200 && status < 300;
        } catch (Exception e) {
            return false;
        }
    }
}
