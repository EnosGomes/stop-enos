package br.stop.tv;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.security.MessageDigest;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.atomic.AtomicInteger;

/** Servidor HTTP e WebSocket mínimo: entrega as páginas e repassa mensagens. Não conhece o jogo. */
final class Servidor {
    interface Ligacao {
        InputStream arquivo(String caminho) throws IOException;
        void abriu(int id);
        void texto(int id, String texto);
        void fechou(int id);
    }

    private static final int SILENCIO = 12000;
    private static final int MAX_MENSAGEM = 20000;
    private static final int MAX_CONEXOES = 80;
    private static final byte[] FIM = new byte[0];

    private final Ligacao ligacao;
    private final Map<Integer, Celular> celulares = new ConcurrentHashMap<Integer, Celular>();
    private final AtomicInteger proximo = new AtomicInteger(1);
    private final AtomicInteger abertas = new AtomicInteger();
    private ServerSocket porta;

    Servidor(Ligacao ligacao) { this.ligacao = ligacao; }

    /** Tenta a porta pedida e as seguintes. Devolve a que conseguiu. */
    int ligar(int primeira) throws IOException {
        IOException ultima = null;
        for (int p = primeira; p < primeira + 10; p++) {
            ServerSocket s = new ServerSocket();
            try {
                s.setReuseAddress(true);
                s.bind(new InetSocketAddress(p), 50);
                porta = s;
                break;
            } catch (IOException e) { ultima = e; s.close(); }
        }
        if (porta == null) throw ultima;
        final ServerSocket minha = porta;
        fio("stop-porta", new Runnable() { public void run() { receber(minha); } });
        return minha.getLocalPort();
    }

    void desligar() {
        try { if (porta != null) porta.close(); } catch (IOException e) { /* já fechada */ }
        for (Celular c : celulares.values()) c.fechar();
    }

    void enviar(int id, String texto) {
        Celular c = celulares.get(id);
        if (c != null) c.mandar(texto);
    }

    private static void fio(String nome, Runnable r) {
        Thread t = new Thread(r, nome);
        t.setDaemon(true);
        t.start();
    }

    private void receber(ServerSocket s) {
        while (!s.isClosed()) {
            final Socket cliente;
            try { cliente = s.accept(); } catch (IOException e) {
                if (s.isClosed()) return;
                try { Thread.sleep(200); } catch (InterruptedException i) { return; }
                continue;
            }
            if (abertas.get() >= MAX_CONEXOES) { fechar(cliente); continue; }
            abertas.incrementAndGet();
            fio("stop-celular", new Runnable() {
                public void run() {
                    try { atender(cliente); } catch (Exception e) { /* celular saiu */ } finally { abertas.decrementAndGet(); fechar(cliente); }
                }
            });
        }
    }

    private static void fechar(Socket s) { try { s.close(); } catch (IOException e) { /* já fechado */ } }

    private void atender(Socket s) throws Exception {
        s.setSoTimeout(SILENCIO);
        s.setTcpNoDelay(true);
        InputStream in = new BufferedInputStream(s.getInputStream());
        OutputStream out = s.getOutputStream();
        String pedido = linha(in);
        if (pedido == null) return;
        String[] partes = pedido.split(" ");
        String chave = null;
        for (int i = 0; i < 100; i++) {
            String l = linha(in);
            if (l == null) return;
            if (l.length() == 0) break;
            int p = l.indexOf(':');
            if (p > 0 && l.substring(0, p).trim().equalsIgnoreCase("Sec-WebSocket-Key")) chave = l.substring(p + 1).trim();
        }
        if (partes.length < 2 || !partes[0].equals("GET")) { responder(out, "405 Method Not Allowed", "text/plain", "Use GET".getBytes("UTF-8")); return; }
        String caminho = partes[1];
        int q = caminho.indexOf('?');
        if (q >= 0) caminho = caminho.substring(0, q);
        if (caminho.equals("/ws") && chave != null) { conversar(s, in, out, chave); return; }
        entregar(out, caminho);
    }

    private static String linha(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int c;
        while ((c = in.read()) != '\n') {
            if (c < 0 || b.size() > 8192) return null;
            if (c != '\r') b.write(c);
        }
        return b.toString("UTF-8");
    }

    // ---------- páginas ----------

    private void entregar(OutputStream out, String caminho) throws IOException {
        if (caminho.equals("/") || caminho.equals("/jogar") || caminho.equals("/jogar/")) caminho = "/celular/index.html";
        else if (caminho.equals("/tv")) caminho = "/tv/index.html";
        if (caminho.contains("..") || caminho.contains("%") || caminho.contains("\\")) { naoAchei(out); return; }
        InputStream f;
        try { f = ligacao.arquivo(caminho.substring(1)); } catch (IOException e) { naoAchei(out); return; }
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        try {
            byte[] pedaco = new byte[16384];
            int n;
            while ((n = f.read(pedaco)) > 0) b.write(pedaco, 0, n);
        } finally { f.close(); }
        responder(out, "200 OK", tipo(caminho), b.toByteArray());
    }

    private static void naoAchei(OutputStream out) throws IOException {
        responder(out, "404 Not Found", "text/plain; charset=utf-8", "Não encontrado".getBytes("UTF-8"));
    }

    private static String tipo(String c) {
        if (c.endsWith(".html")) return "text/html; charset=utf-8";
        if (c.endsWith(".js")) return "text/javascript; charset=utf-8";
        if (c.endsWith(".css")) return "text/css; charset=utf-8";
        if (c.endsWith(".woff2")) return "font/woff2";
        return "text/plain; charset=utf-8";
    }

    private static void responder(OutputStream out, String estado, String tipo, byte[] corpo) throws IOException {
        String cab = "HTTP/1.1 " + estado + "\r\nContent-Type: " + tipo + "\r\nContent-Length: " + corpo.length
            + "\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n";
        out.write(cab.getBytes("UTF-8"));
        out.write(corpo);
        out.flush();
    }

    // ---------- WebSocket ----------

    private void conversar(Socket s, InputStream in, OutputStream out, String chave) throws Exception {
        byte[] sha = MessageDigest.getInstance("SHA-1").digest((chave + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes("UTF-8"));
        out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + base64(sha) + "\r\n\r\n").getBytes("UTF-8"));
        out.flush();
        final Celular c = new Celular(s, out);
        int id = proximo.getAndIncrement();
        celulares.put(id, c);
        fio("stop-envio", new Runnable() { public void run() { c.escrever(); } });
        ligacao.abriu(id);
        try { ler(id, c, in); } finally {
            celulares.remove(id);
            c.fechar();
            ligacao.fechou(id);
        }
    }

    private void ler(int id, Celular c, InputStream in) throws IOException {
        ByteArrayOutputStream mensagem = new ByteArrayOutputStream();
        boolean texto = false;
        while (true) {
            int a = byteDe(in);
            int b = byteDe(in);
            int op = a & 15;
            long tam = b & 127;
            if (tam == 126) tam = (byteDe(in) << 8) | byteDe(in);
            else if (tam == 127) return;
            if ((b & 128) == 0 || (a & 0x70) != 0 || tam + mensagem.size() > MAX_MENSAGEM) return;
            byte[] mascara = cheio(in, 4);
            byte[] d = cheio(in, (int) tam);
            for (int i = 0; i < d.length; i++) d[i] ^= mascara[i & 3];
            if (op == 8) { c.quadro(8, d.length >= 2 ? new byte[] { d[0], d[1] } : FIM); return; }
            if (op == 9) { c.quadro(10, d); continue; }
            if (op == 10) continue;
            if (op == 1 || op == 2) { mensagem.reset(); texto = op == 1; }
            mensagem.write(d, 0, d.length);
            if ((a & 128) != 0) {
                if (texto) ligacao.texto(id, mensagem.toString("UTF-8"));
                mensagem.reset();
            }
        }
    }

    private static int byteDe(InputStream in) throws IOException {
        int b = in.read();
        if (b < 0) throw new IOException("fim");
        return b;
    }

    private static byte[] cheio(InputStream in, int n) throws IOException {
        byte[] d = new byte[n];
        int ja = 0;
        while (ja < n) {
            int l = in.read(d, ja, n - ja);
            if (l < 0) throw new IOException("fim");
            ja += l;
        }
        return d;
    }

    static String base64(byte[] d) {
        String t = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < d.length; i += 3) {
            int v = (d[i] & 255) << 16 | (i + 1 < d.length ? (d[i + 1] & 255) << 8 : 0) | (i + 2 < d.length ? d[i + 2] & 255 : 0);
            s.append(t.charAt(v >> 18)).append(t.charAt(v >> 12 & 63));
            s.append(i + 1 < d.length ? t.charAt(v >> 6 & 63) : '=').append(i + 2 < d.length ? t.charAt(v & 63) : '=');
        }
        return s.toString();
    }

    /** Um celular ligado. A fila evita que um Wi-Fi lento trave os outros. */
    private static final class Celular {
        private final Socket socket;
        private final OutputStream out;
        private final LinkedBlockingQueue<byte[]> fila = new LinkedBlockingQueue<byte[]>(300);

        Celular(Socket socket, OutputStream out) { this.socket = socket; this.out = out; }

        void mandar(String texto) {
            try { quadro(1, texto.getBytes("UTF-8")); } catch (IOException e) { fechar(); }
        }

        void quadro(int op, byte[] d) {
            int cab = d.length < 126 ? 2 : d.length < 65536 ? 4 : 10;
            byte[] q = new byte[cab + d.length];
            q[0] = (byte) (128 | op);
            if (cab == 2) q[1] = (byte) d.length;
            else {
                q[1] = (byte) (cab == 4 ? 126 : 127);
                for (int i = 0; i < cab - 2; i++) q[cab - 1 - i] = i < 4 ? (byte) (d.length >>> (8 * i)) : 0;
            }
            System.arraycopy(d, 0, q, cab, d.length);
            if (!fila.offer(q)) fechar();
        }

        void escrever() {
            try {
                while (true) {
                    byte[] q = fila.take();
                    if (q == FIM) return;
                    out.write(q);
                    if (fila.isEmpty()) out.flush();
                }
            } catch (Exception e) { fechar(); }
        }

        void fechar() {
            fila.clear();
            fila.offer(FIM);
            Servidor.fechar(socket);
        }
    }
}
