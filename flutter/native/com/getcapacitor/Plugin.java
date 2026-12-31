package com.getcapacitor;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.reflect.Method;
public class Plugin {
  public interface Emitter { void emit(String event, JSObject data); }
  private Activity act; private Emitter emitter; private PluginCall waiting; private String callback;
  public void attach(Activity a, Emitter e) { act = a; emitter = e; }
  public android.content.Context getContext() { return act; }
  public Activity getActivity() { return act; }
  public Bridge getBridge() { return new Bridge(act); }
  protected void notifyListeners(String e, JSObject d) { act.runOnUiThread(() -> emitter.emit(e, d)); }
  public PermissionState getPermissionState(String alias) {
    for (String p : perms()) if (act.checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return PermissionState.DENIED;
    return PermissionState.GRANTED;
  }
  private String[] perms() { return getClass().getAnnotation(CapacitorPlugin.class).permissions()[0].strings(); }
  protected void requestPermissionForAlias(String alias, PluginCall c, String cb) { waiting = c; callback = cb; act.requestPermissions(perms(), 7001); }
  public void startActivityForResult(PluginCall c, Intent i, String cb) { waiting = c; callback = cb; act.startActivityForResult(i, 7002); }
  public void result(int code, int res, Intent data) {
    if (waiting == null || (code != 7001 && code != 7002)) return;
    try {
      Method m = code == 7001 ? getClass().getDeclaredMethod(callback, PluginCall.class)
          : getClass().getDeclaredMethod(callback, PluginCall.class, ActivityResult.class);
      m.setAccessible(true);
      PluginCall c = waiting; waiting = null;
      if (code == 7001) m.invoke(this, c); else m.invoke(this, c, new ActivityResult(res, data));
    } catch (Exception e) { android.util.Log.e("Obrol", "callback", e); }
  }
}
