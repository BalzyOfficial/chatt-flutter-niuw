package app.obrol.chat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.StatusBarNotification;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.app.RemoteInput;
import java.util.Map;

final class Notifications {
    static final String REPLY = "balas";
    static final String[] KEYS = {"id", "owner", "sig", "sender", "text", "group", "action", "title", "tag"};

    private static Uri tone(Context context, int resource) {
        return Uri.parse("android.resource://" + context.getPackageName() + "/" + resource);
    }

    static int idFor(String tag) {
        return tag.hashCode();
    }

    static void clear(Context context, String tag) {
        manager(context).cancel(idFor(tag));
        manager(context).cancel(tag, 0); // notifikasi yang ditampilkan langsung oleh FCM
    }

    static void show(Context context, Map<String, String> data) {
        Bundle info = new Bundle();
        for (String key : KEYS) info.putString(key, data.get(key));
        if ("true".equals(data.get("call"))) ring(context, info);
        else message(context, info, data.get("sender"), data.get("text"), false);
    }

    private static NotificationManager manager(Context context) {
        return (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private static PendingIntent open(Context context) {
        Intent intent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE);
    }

    private static NotificationCompat.MessagingStyle previous(Context context, int id) {
        if (Build.VERSION.SDK_INT < 23) return null;
        for (StatusBarNotification shown : manager(context).getActiveNotifications()) {
            if (shown.getId() == id) return NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(shown.getNotification());
        }
        return null;
    }

    private static PendingIntent action(Context context, Bundle info, String name) {
        Intent intent = new Intent(context, NotificationActionReceiver.class)
                .setAction("app.obrol.chat." + name)
                .putExtras(info);
        // balasan butuh PendingIntent yang bisa diisi sistem
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 31) flags |= "reply".equals(name) ? PendingIntent.FLAG_MUTABLE : PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(context, idFor(info.getString("tag")), intent, flags);
    }

    // sender null berarti pesan dari diri sendiri (balasan lewat notifikasi)
    static void message(Context context, Bundle info, String sender, String text, boolean quiet) {
        if (Build.VERSION.SDK_INT >= 26) {
            // suara kanal tidak bisa diubah setelah dibuat, jadi pakai kanal baru dan buang yang lama
            manager(context).deleteNotificationChannel("pesan");
            NotificationChannel channel = new NotificationChannel("pesan_obrol", "Pesan", NotificationManager.IMPORTANCE_HIGH);
            channel.setSound(tone(context, R.raw.nada_pesan),
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
            channel.enableVibration(true);
            manager(context).createNotificationChannel(channel);
        }
        int id = idFor(info.getString("tag"));
        NotificationCompat.MessagingStyle style = previous(context, id);
        if (style == null) {
            style = new NotificationCompat.MessagingStyle(new Person.Builder().setName("Anda").build());
            if ("true".equals(info.getString("group"))) style.setConversationTitle(info.getString("title")).setGroupConversation(true);
        }
        Person from = sender == null ? null : new Person.Builder().setName(sender).build();
        style.addMessage(text, System.currentTimeMillis(), from);

        RemoteInput input = new RemoteInput.Builder(REPLY).setLabel("Ketik balasan").build();
        NotificationCompat.Action reply = new NotificationCompat.Action.Builder(android.R.drawable.ic_menu_send, "Balas", action(context, info, "reply"))
                .addRemoteInput(input).build();
        NotificationCompat.Action read = new NotificationCompat.Action.Builder(android.R.drawable.ic_menu_view, "Tandai dibaca", action(context, info, "read"))
                .build();
        manager(context).notify(id, new NotificationCompat.Builder(context, "pesan_obrol")
                .setSmallIcon(android.R.drawable.sym_action_chat)
                .setColor(0xFF5B46D6)
                .setStyle(style)
                .setCategory(Notification.CATEGORY_MESSAGE)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setSound(tone(context, R.raw.nada_pesan))
                .setDefaults(NotificationCompat.DEFAULT_VIBRATE | NotificationCompat.DEFAULT_LIGHTS)
                .setContentIntent(open(context))
                .setAutoCancel(true)
                .setOnlyAlertOnce(quiet)
                .addAction(reply)
                .addAction(read)
                .build());
    }

    private static void ring(Context context, Bundle info) {
        if (Build.VERSION.SDK_INT >= 26) {
            manager(context).deleteNotificationChannel("dering");
            NotificationChannel channel = new NotificationChannel("dering_obrol", "Panggilan masuk", NotificationManager.IMPORTANCE_HIGH);
            channel.setSound(tone(context, R.raw.nada_dering),
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[]{0, 800, 600, 800, 600});
            manager(context).createNotificationChannel(channel);
        }
        Notification notification = new NotificationCompat.Builder(context, "dering_obrol")
                .setSmallIcon(android.R.drawable.sym_call_incoming)
                .setColor(0xFF5B46D6)
                .setContentTitle(info.getString("title"))
                .setContentText("Panggilan masuk, ketuk untuk menjawab")
                .setCategory(Notification.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setSound(tone(context, R.raw.nada_dering))
                .setContentIntent(open(context))
                .setAutoCancel(true)
                .setTimeoutAfter(45000)
                .build();
        notification.flags |= Notification.FLAG_INSISTENT;
        manager(context).notify(idFor("call:" + info.getString("tag")), notification);
    }
}
