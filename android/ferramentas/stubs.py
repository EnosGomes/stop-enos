"""Cria classes vazias com as assinaturas do Android usadas pelo app. Servem só para compilar; não vão no APK."""
import pathlib, sys
D = pathlib.Path(sys.argv[1])
S = {
'android.content.Context': 'public abstract class Context { }',
'android.content.res.AssetManager': 'public final class AssetManager { public java.io.InputStream open(String a) throws java.io.IOException { return null; } }',
'android.view.ContextThemeWrapper': 'public class ContextThemeWrapper extends android.content.ContextWrapper { public android.content.res.AssetManager getAssets() { return null; } }',
'android.content.ContextWrapper': 'public class ContextWrapper extends Context { public android.content.res.AssetManager getAssets() { return null; } }',
'android.os.Bundle': 'public final class Bundle { }',
'android.app.Activity': '''public class Activity extends android.view.ContextThemeWrapper {
 protected void onCreate(android.os.Bundle b) {} protected void onDestroy() {} public void onBackPressed() {} public void finish() {} public void recreate() {}
 public void onWindowFocusChanged(boolean f) {} public android.view.Window getWindow() { return null; } public void setContentView(android.view.View v) {}
 public final void runOnUiThread(Runnable r) {} }''',
'android.view.Window': 'public abstract class Window { public void addFlags(int f) {} public abstract View getDecorView(); }',
'android.view.WindowManager': 'public interface WindowManager { public static class LayoutParams { public static final int FLAG_KEEP_SCREEN_ON = 0x80; } }',
'android.view.View': '''public class View { public static final int SYSTEM_UI_FLAG_HIDE_NAVIGATION = 0x2, SYSTEM_UI_FLAG_FULLSCREEN = 0x4, SYSTEM_UI_FLAG_LAYOUT_STABLE = 0x100,
 SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION = 0x200, SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN = 0x400, SYSTEM_UI_FLAG_IMMERSIVE_STICKY = 0x1000;
 public void setSystemUiVisibility(int v) {} public final boolean requestFocus() { return false; } public void setBackgroundColor(int c) {} }''',
'android.graphics.Color': 'public class Color { public static int rgb(int r, int g, int b) { return 0; } }',
'android.widget.Toast': 'public class Toast { public static final int LENGTH_LONG = 1; public static Toast makeText(android.content.Context c, CharSequence t, int d) { return null; } public void show() {} }',
'android.webkit.JavascriptInterface': '@java.lang.annotation.Retention(java.lang.annotation.RetentionPolicy.RUNTIME) @java.lang.annotation.Target(java.lang.annotation.ElementType.METHOD) public @interface JavascriptInterface { }',
'android.webkit.RenderProcessGoneDetail': 'public abstract class RenderProcessGoneDetail { }',
'android.webkit.ValueCallback': 'public interface ValueCallback<T> { void onReceiveValue(T v); }',
'android.webkit.WebViewClient': 'public class WebViewClient { public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { return false; } }',
'android.webkit.WebSettings': '''public abstract class WebSettings { public abstract void setJavaScriptEnabled(boolean f); public abstract void setDomStorageEnabled(boolean f);
 public abstract void setMediaPlaybackRequiresUserGesture(boolean r); public abstract void setTextZoom(int z); }''',
'android.webkit.WebView': '''public class WebView extends android.view.View { public WebView(android.content.Context c) {} public WebSettings getSettings() { return null; }
 public void addJavascriptInterface(Object o, String n) {} public void setWebViewClient(WebViewClient c) {} public void loadUrl(String u) {}
 public void evaluateJavascript(String s, ValueCallback<String> c) {} public void destroy() {} public void setBackgroundColor(int c) {} }''',
}
for nome, corpo in S.items():
    pacote, _ = nome.rsplit('.', 1)
    f = D / (nome.replace('.', '/') + '.java')
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(f'package {pacote};\n{corpo}\n')
