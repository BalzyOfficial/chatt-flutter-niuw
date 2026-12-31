package app.obrol.chat;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioPlaybackCaptureConfiguration;
import android.media.AudioRecord;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Process;
import android.os.SystemClock;
import android.util.Base64;
import android.util.DisplayMetrics;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;

// Menangkap layar (frame JPEG, sekitar 8 fps) dan/atau suara HP (PCM 48 kHz mono) saat panggilan.
// Keduanya berbagi satu MediaProjection karena Android hanya mengizinkan satu pada satu waktu.
public class ScreenService extends Service {
    public interface Listener {
        void frame(String jpeg);
        void stopped();
        void audio(String pcm);
        void audioStopped();
    }
    static Listener listener;
    static volatile ScreenService running;

    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private HandlerThread thread;
    private long last;
    private boolean screenOn;
    private AudioRecord record;
    private volatile Thread audioThread;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager.class).createNotificationChannel(
                    new NotificationChannel("layar", "Bagikan layar", NotificationManager.IMPORTANCE_LOW));
            builder = new Notification.Builder(this, "layar");
        } else {
            builder = new Notification.Builder(this);
        }
        Notification note = builder.setSmallIcon(android.R.drawable.ic_menu_share)
                .setContentTitle("Layar kamu sedang dibagikan").setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(1003, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        else startForeground(1003, note);
        String want = intent == null ? null : intent.getStringExtra("want");
        if (want == null) {
            if (projection == null) stopSelf();
            return START_NOT_STICKY;
        }
        if ("stopScreen".equals(want)) {
            screenOn = false;
            // layar virtual disimpan: Android 14 tidak mengizinkannya dibuat dua kali
            if (display != null) display.setSurface(null);
            if (audioThread == null) stopSelf();
            return START_NOT_STICKY;
        }
        if ("stopAudio".equals(want)) {
            stopAudio();
            if (!screenOn) stopSelf();
            return START_NOT_STICKY;
        }
        try {
            if (projection == null && !openProjection(intent)) {
                stopSelf();
                return START_NOT_STICKY;
            }
            if ("audio".equals(want)) startAudio();
            else startScreen();
        } catch (Exception e) {
            android.util.Log.e("obrol", "tangkap layar gagal", e);
            if (listener != null) {
                if ("audio".equals(want)) listener.audioStopped();
                else listener.stopped();
            }
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private boolean openProjection(Intent intent) {
        Intent data = (Intent) intent.getParcelableExtra("data");
        if (data == null) return false;

        projection = getSystemService(MediaProjectionManager.class)
                .getMediaProjection(Activity.RESULT_OK, data);
        if (projection == null) return false;
        running = this;
        thread = new HandlerThread("layar");
        thread.start();
        Handler handler = new Handler(thread.getLooper());
        projection.registerCallback(new MediaProjection.Callback() {
            @Override
            public void onStop() {
                stopSelf();
            }
        }, handler);
        return true;
    }

    private void startScreen() {
        screenOn = true;
        if (display != null) {
            display.setSurface(reader.getSurface());
            return;
        }
        Handler handler = new Handler(thread.getLooper());
        DisplayMetrics m = getResources().getDisplayMetrics();
        float scale = Math.min(1f, 960f / Math.max(m.widthPixels, m.heightPixels));
        int w = (int) (m.widthPixels * scale) & ~1, h = (int) (m.heightPixels * scale) & ~1;
        reader = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2);
        reader.setOnImageAvailableListener(r -> {
            try (Image image = r.acquireLatestImage()) {
                long now = SystemClock.elapsedRealtime();
                if (image == null || now - last < 120) return;
                last = now;
                Image.Plane plane = image.getPlanes()[0];
                ByteBuffer buffer = plane.getBuffer();
                Bitmap full = Bitmap.createBitmap(plane.getRowStride() / plane.getPixelStride(), h, Bitmap.Config.ARGB_8888);
                full.copyPixelsFromBuffer(buffer);
                Bitmap cut = Bitmap.createBitmap(full, 0, 0, w, h);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                cut.compress(Bitmap.CompressFormat.JPEG, 55, out);
                if (cut != full) cut.recycle();
                full.recycle();
                if (listener != null) listener.frame(Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            } catch (Exception ignored) {
            }
        }, handler);
        display = projection.createVirtualDisplay("obrol", w, h, m.densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader.getSurface(), null, handler);
    }

    // musik, video, dan game dari aplikasi lain; suara Obrol sendiri dikecualikan supaya tidak bergema
    private void startAudio() {
        if (audioThread != null) return;
        if (Build.VERSION.SDK_INT < 29) {
            audioFailed();
            return;
        }
        try {
            AudioPlaybackCaptureConfiguration config = new AudioPlaybackCaptureConfiguration.Builder(projection)
                    .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                    .addMatchingUsage(AudioAttributes.USAGE_GAME)
                    .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
                    .excludeUid(Process.myUid())
                    .build();
            AudioFormat format = new AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(48000)
                    .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
                    .build();
            int min = AudioRecord.getMinBufferSize(48000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            record = new AudioRecord.Builder()
                    .setAudioPlaybackCaptureConfig(config)
                    .setAudioFormat(format)
                    .setBufferSizeInBytes(Math.max(min, 3840) * 2)
                    .build();
            record.startRecording();
        } catch (Exception e) {
            audioFailed();
            return;
        }
        AudioRecord source = record;
        audioThread = new Thread(() -> {
            byte[] chunk = new byte[3840]; // 40 ms
            while (audioThread == Thread.currentThread()) {
                int n = source.read(chunk, 0, chunk.length);
                if (n <= 0) break;
                String pcm = Base64.encodeToString(chunk, 0, n, Base64.NO_WRAP);
                VoiceService voice = VoiceService.running;
                if (voice != null) voice.run("deviceAudio('" + pcm + "')");
                else if (listener != null) listener.audio(pcm);
            }
        }, "suara-hp");
        audioThread.start();
    }

    private void audioFailed() {
        if (listener != null) listener.audioStopped();
        if (!screenOn) stopSelf();
    }

    private void stopAudio() {
        Thread reading = audioThread;
        audioThread = null;
        if (record != null) {
            try {
                record.stop();
            } catch (IllegalStateException ignored) {
            }
            if (reading != null) {
                try {
                    reading.join(500);
                } catch (InterruptedException ignored) {
                }
            }
            record.release();
            record = null;
        }
        VoiceService voice = VoiceService.running;
        if (voice != null) voice.run("deviceAudioStop()");
    }

    @Override
    public void onDestroy() {
        running = null;
        boolean wasAudio = audioThread != null;
        stopAudio();
        if (display != null) display.release();
        if (projection != null) projection.stop();
        if (reader != null) reader.close();
        if (thread != null) thread.quitSafely();
        if (listener != null) {
            if (screenOn) listener.stopped();
            if (wasAudio) listener.audioStopped();
        }
        super.onDestroy();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // telepon suara tetap jalan walau aplikasi digeser, jadi suara HP ikut tetap dibagikan
        if (VoiceService.running == null) stopSelf();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
