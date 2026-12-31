package com.getcapacitor;
public class Bridge {
  private final android.app.Activity act;
  public Bridge(android.app.Activity a) { act = a; }
  public android.webkit.WebView getWebView() { return find(act.getWindow().getDecorView()); }
  private android.webkit.WebView find(android.view.View v) {
    if (v instanceof android.webkit.WebView) return (android.webkit.WebView) v;
    if (v instanceof android.view.ViewGroup) { android.view.ViewGroup g = (android.view.ViewGroup) v;
      for (int i = 0; i < g.getChildCount(); i++) { android.webkit.WebView w = find(g.getChildAt(i)); if (w != null) return w; } }
    return null;
  }
}
