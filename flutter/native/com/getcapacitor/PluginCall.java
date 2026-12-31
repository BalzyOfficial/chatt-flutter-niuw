package com.getcapacitor;
import io.flutter.plugin.common.MethodChannel.Result;
public class PluginCall {
  private final JSObject data; private final Result result; private final android.app.Activity act;
  public PluginCall(android.app.Activity a, JSObject d, Result r) { act = a; data = d; result = r; }
  public JSObject getData() { return data; }
  public String getString(String k) { return getString(k, null); }
  public String getString(String k, String d) { Object v = data.opt(k); return v instanceof String ? (String) v : d; }
  public Boolean getBoolean(String k, Boolean d) { Object v = data.opt(k); return v instanceof Boolean ? (Boolean) v : d; }
  public void resolve() { resolve(new JSObject()); }
  public void resolve(JSObject o) { act.runOnUiThread(() -> result.success(o.toString())); }
  public void reject(String m) { act.runOnUiThread(() -> result.error("gagal", m, null)); }
  public void reject(String m, Exception e) { reject(m); }
}
