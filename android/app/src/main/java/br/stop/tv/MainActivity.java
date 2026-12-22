package br.stop.tv;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Tela cheia com o jogo. O servidor dos celulares liga e desliga junto com ela. */
public class MainActivity extends Activity implements Servidor.Ligacao {
    private WebView web;
    private Servidor servidor;
    private volatile int porta;
    private boolean pronta;
    private boolean acabou;
    private final List<String> espera = new ArrayList<String>();
    private long ultimoVoltar;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(27, 58, 158));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Ponte(), "AppTV");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                // A TV ficou sem memória: recomeça em vez de fechar com erro.
                if (!acabou) recreate();
                return true;
            }
        });
        setContentView(web);
        tela();
        servidor = new Servidor(this);
        final Servidor meu = servidor;
        new Thread(new Runnable() {
            public void run() {
                try {
                    porta = meu.ligar(3000);
                    runOnUiThread(new Runnable() {
                        public void run() {
                            if (acabou) { meu.desligar(); return; }
                            web.loadUrl("http://127.0.0.1:" + porta + "/tv");
                            web.requestFocus();
                        }
                    });
                } catch (final IOException e) {
                    runOnUiThread(new Runnable() {
                        public void run() { avisar("Não consegui ligar o jogo. Reinicie a TV e tente de novo."); }
                    });
                }
            }
        }, "stop-ligar").start();
    }

    private void avisar(String texto) { Toast.makeText(this, texto, Toast.LENGTH_LONG).show(); }

    private void tela() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override
    public void onWindowFocusChanged(boolean foco) {
        super.onWindowFocusChanged(foco);
        if (foco) tela();
    }

    @Override
    public void onBackPressed() {
        long agora = System.currentTimeMillis();
        if (agora - ultimoVoltar < 3000) { finish(); return; }
        ultimoVoltar = agora;
        avisar("Aperte Voltar de novo para sair do Stop.");
    }

    @Override
    protected void onDestroy() {
        acabou = true;
        servidor.desligar();
        web.destroy();
        super.onDestroy();
    }

    // ---------- celulares -> jogo ----------

    @Override public InputStream arquivo(String caminho) throws IOException { return getAssets().open("www/" + caminho); }
    @Override public void abriu(int id) { chamar("redeAbriu(" + id + ")"); }
    @Override public void texto(int id, String t) { chamar("redeTexto(" + id + "," + aspas(t) + ")"); }
    @Override public void fechou(int id) { chamar("redeFechou(" + id + ")"); }

    private void chamar(final String js) {
        runOnUiThread(new Runnable() {
            public void run() {
                if (acabou) return;
                if (pronta) web.evaluateJavascript(js, null); else espera.add(js);
            }
        });
    }

    static String aspas(String t) {
        StringBuilder s = new StringBuilder("\"");
        for (int i = 0; i < t.length(); i++) {
            char c = t.charAt(i);
            if (c >= 32 && c < 127 && c != '"' && c != '\\' && c != '<') s.append(c);
            else s.append(String.format("\\u%04x", (int) c));
        }
        return s.append('"').toString();
    }

    // ---------- jogo -> celulares ----------

    private final class Ponte {
        @JavascriptInterface public void enviar(int id, String texto) { servidor.enviar(id, texto); }
        @JavascriptInterface public int porta() { return porta; }

        @JavascriptInterface
        public void pronta() {
            runOnUiThread(new Runnable() {
                public void run() {
                    pronta = true;
                    if (acabou) return;
                    for (String js : espera) web.evaluateJavascript(js, null);
                    espera.clear();
                }
            });
        }

        @JavascriptInterface
        public String enderecos() {
            StringBuilder s = new StringBuilder("[");
            try {
                for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                    if (!n.isUp() || n.isLoopback()) continue;
                    for (InetAddress a : Collections.list(n.getInetAddresses())) {
                        if (!(a instanceof Inet4Address)) continue;
                        if (s.length() > 1) s.append(',');
                        s.append("{\"nome\":").append(aspas(n.getName())).append(",\"ip\":").append(aspas(a.getHostAddress())).append('}');
                    }
                }
            } catch (Exception e) { /* sem rede agora; o jogo pergunta de novo */ }
            return s.append(']').toString();
        }
    }
}
