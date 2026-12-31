package com.getcapacitor;
import org.json.*;
public class JSObject extends JSONObject {
  public JSObject() {}
  public JSObject(String s) throws JSONException { super(s); }
  @Override public JSObject put(String k, Object v) { try { super.put(k, v); } catch (JSONException e) {} return this; }
  @Override public JSObject put(String k, int v) { return put(k, (Object) v); }
  @Override public JSObject put(String k, long v) { return put(k, (Object) v); }
  @Override public JSObject put(String k, double v) { return put(k, (Object) v); }
  @Override public JSObject put(String k, boolean v) { return put(k, (Object) v); }
}
