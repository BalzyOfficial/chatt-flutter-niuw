package app.obrol.chat;

import android.app.ActivityManager;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

public class ObrolMessagingService extends MessagingService {
    @Override
    public void onMessageReceived(RemoteMessage message) {
        Map<String, String> data = message.getData();
        if (!data.containsKey("sig")) {
            super.onMessageReceived(message);
            return;
        }
        // saat aplikasi sedang dibuka, layar obrolan sudah menampilkan pesannya
        ActivityManager.RunningAppProcessInfo info = new ActivityManager.RunningAppProcessInfo();
        ActivityManager.getMyMemoryState(info);
        if (info.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND) return;
        Notifications.show(this, data);
    }
}
