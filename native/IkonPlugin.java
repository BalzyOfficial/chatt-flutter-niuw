package app.obrol.chat;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Ganti ikon di layar utama lewat activity-alias (dibuat oleh native/pasang_ikon.py)
@CapacitorPlugin(name = "Ikon")
public class IkonPlugin extends Plugin {
    private static final String[] NAMA = {"ungu", "hijau", "gelap", "jingga"};

    private ComponentName alias(String nama) {
        return new ComponentName(getContext().getPackageName(), "app.obrol.chat.Ikon_" + nama);
    }

    @PluginMethod
    public void get(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        String aktif = "ungu";
        for (String nama : NAMA) {
            if (pm.getComponentEnabledSetting(alias(nama)) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) aktif = nama;
        }
        try {
            pm.getActivityInfo(alias("ungu"), PackageManager.MATCH_DISABLED_COMPONENTS);
        } catch (PackageManager.NameNotFoundException e) {
            call.reject("Ikon tambahan tidak ada di APK ini");
            return;
        }
        JSObject hasil = new JSObject();
        hasil.put("nama", aktif);
        call.resolve(hasil);
    }

    @PluginMethod
    public void set(PluginCall call) {
        String pilih = call.getString("nama", "");
        boolean ada = false;
        for (String nama : NAMA) ada |= nama.equals(pilih);
        if (!ada) {
            call.reject("Ikon tidak dikenal");
            return;
        }
        PackageManager pm = getContext().getPackageManager();
        try {
            // aktifkan yang baru dulu supaya aplikasi tidak pernah tanpa ikon
            pm.setComponentEnabledSetting(alias(pilih), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
            for (String nama : NAMA) {
                if (!nama.equals(pilih)) {
                    pm.setComponentEnabledSetting(alias(nama), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                }
            }
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("Gagal mengganti ikon", e);
        }
    }
}
