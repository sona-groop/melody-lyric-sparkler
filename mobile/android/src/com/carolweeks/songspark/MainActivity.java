/*
 * Sparkling Song Studio for Android. Shows the app (assets/www) in a WebView and connects it to Android: the phone's
 * own voice, TalkBack, the clipboard, saving songs and lyrics where you choose, and the Back button.
 * The page itself never uses the internet. Only when you ask Claude for help, this file takes the request there.
 * Copyright (C) 2026 Carol and Josh (jhdrummer3). GNU AGPL v3 or later.
 */
package com.carolweeks.songspark;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.view.accessibility.AccessibilityManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

public class MainActivity extends Activity implements TextToSpeech.OnInitListener {
    // The app is served from this made-up https address so it can save settings
    // (localStorage) like a normal web page.
    private static final String HOST = "appassets.songspark.local";
    private static final String START = "https://" + HOST + "/www/index.html";

    private WebView web;
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    // The request to Claude that is on its way, so that it can be stopped.
    private volatile HttpURLConnection asking = null;
    private static final int SAVE = 7, MIC = 8;
    // The page asked for the microphone, and Android asks you.
    private PermissionRequest micAsk = null;
    // The request that waits until you have chosen where the file goes.
    private int saving = 0;
    // Android may close the app while you choose. Then the app starts afresh, and this is what the page still has to hear.
    private boolean late = false, loaded = false;
    private String lateWord = null;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(Math.round(getResources().getConfiguration().fontScale * 100));
        web.setWebViewClient(new AssetClient());
        web.setWebChromeClient(new Mic());
        web.addJavascriptInterface(new Bridge(), "AppNative");
        setContentView(web);
        tts = new TextToSpeech(this, this);
        if (state != null) { saving = state.getInt("saving", 0); late = saving != 0; }
        if (state == null || web.restoreState(state) == null) web.loadUrl(START);
    }

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS) return;
        tts.setLanguage(Locale.getDefault());
        ttsReady = true;
    }

    private File waitingFile() { return new File(getCacheDir(), "save.tmp"); }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != SAVE || saving == 0) return;
        final int id = saving; saving = 0;
        final Uri to = result == RESULT_OK && data != null ? data.getData() : null;
        if (to == null) { waitingFile().delete(); reply(id, true, "no"); return; }
        new Thread(() -> {
            try (InputStream in = new FileInputStream(waitingFile()); OutputStream out = getContentResolver().openOutputStream(to)) {
                byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n);
                reply(id, true, "yes");
            } catch (Exception e) { reply(id, false, "not saved"); }
            waitingFile().delete();
        }).start();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); out.putInt("saving", saving); }

    @Override
    protected void onPause() {
        super.onPause();
        web.evaluateJavascript("window.appPause && appPause()", null);
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        web.destroy();
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.appBack ? appBack() : false", value -> { if (!"true".equals(value)) finish(); });
    }

    /** The page may use the microphone, and nothing else, and only when you allow it. */
    private class Mic extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest r) {
            String[] w = r.getResources(); String host = r.getOrigin() == null ? null : r.getOrigin().getHost();
            if (!HOST.equals(host) || w.length != 1 || !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(w[0])) { r.deny(); return; }
            if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { r.grant(w); return; }
            if (micAsk != null) micAsk.deny();
            micAsk = r; requestPermissions(new String[] { android.Manifest.permission.RECORD_AUDIO }, MIC);
        }
        @Override
        public void onPermissionRequestCanceled(PermissionRequest r) { if (micAsk == r) micAsk = null; }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        if (code != MIC || micAsk == null) return;
        PermissionRequest r = micAsk; micAsk = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) r.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE }); else r.deny();
    }

    /** Serves the app's own files from the APK. The page itself loads nothing from the internet. */
    private class AssetClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            if (!HOST.equals(req.getUrl().getHost())) return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", null, null);
            String path = req.getUrl().getPath();
            if (path == null || path.contains("..")) return null;
            try {
                InputStream in = getAssets().open(path.substring(1));
                return new WebResourceResponse(mime(path), "utf-8", in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, null);
            }
        }
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) { return !HOST.equals(req.getUrl().getHost()); }
        @Override
        public void onPageFinished(WebView view, String url) { loaded = true; sayLate(); }
        private String mime(String p) {
            if (p.endsWith(".html")) return "text/html";
            if (p.endsWith(".js")) return "application/javascript";
            if (p.endsWith(".css")) return "text/css";
            if (p.endsWith(".png")) return "image/png";
            return "application/octet-stream";
        }
    }

    // The key for Claude is kept apart from the songs, in the private folder of the app, and is left out of backups.
    private android.content.SharedPreferences keys() { return getSharedPreferences("ai", MODE_PRIVATE); }

    private void ask(final int id, final JSONObject q) {
        JSONObject r = new JSONObject(); HttpURLConnection c = null;
        try {
            try {
                String key = keys().getString("key", ""), path = q.optString("path");
                if (key.isEmpty()) { r.put("error", "nokey"); }
                else if (!"claude".equals(q.optString("to")) || !path.matches("/v1/[a-z]+(\\?limit=\\d+)?")) { r.put("error", "offline"); }
                else {
                    c = asking = (HttpURLConnection) new URL("https://api.anthropic.com" + path).openConnection();
                    c.setInstanceFollowRedirects(false); c.setConnectTimeout(20000); c.setReadTimeout(Math.max(5, Math.min(600, q.optInt("secs", 60))) * 1000); c.setUseCaches(false);
                    c.setRequestMethod("GET".equals(q.optString("method")) ? "GET" : "POST");
                    c.setRequestProperty("Content-Type", "application/json"); c.setRequestProperty("x-api-key", key); c.setRequestProperty("anthropic-version", "2026-10-21");
                    if (!q.optString("beta").isEmpty()) c.setRequestProperty("anthropic-beta", q.optString("beta"));
                    JSONObject body = q.optJSONObject("body");
                    if (body != null) { byte[] b = body.toString().getBytes(StandardCharsets.UTF_8); c.setDoOutput(true); c.setFixedLengthStreamingMode(b.length); try (OutputStream out = c.getOutputStream()) { out.write(b); } }
                    int status = c.getResponseCode(); ByteArrayOutputStream all = new ByteArrayOutputStream();
                    try (InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream()) { byte[] b = new byte[16384]; int n; while (in != null && all.size() < 4000000 && (n = in.read(b)) > 0) all.write(b, 0, n); }
                    r.put("status", status); r.put("text", new String(all.toByteArray(), StandardCharsets.UTF_8));
                }
            } catch (SocketTimeoutException e) { r.put("error", "slow"); } catch (IOException e) { r.put("error", "offline"); }
        } catch (Exception e) { reply(id, false, "no answer"); return; } finally { if (c != null) c.disconnect(); if (asking == c) asking = null; }
        reply(id, true, r.toString());
    }

    private void sayLate() { if (loaded && lateWord != null) { web.evaluateJavascript(lateWord, null); lateWord = null; } }

    private void reply(final int id, final boolean ok, final String data) {
        if (late) { late = false; runOnUiThread(() -> { lateWord = "window.appLate && appLate(" + ok + "," + JSONObject.quote(data == null ? "" : data) + ")"; sayLate(); }); return; }
        final String js = "window.appReply && appReply(" + id + "," + ok + "," + JSONObject.quote(data == null ? "" : data) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    /** Functions the app can call as window.AppNative.*. */
    private class Bridge {
        /** Asks for something that takes time; the answer comes back through appReply(id, ok, data). */
        @JavascriptInterface
        public void request(final int id, final String method, final String argsJson) {
            final JSONObject a;
            try { a = new JSONObject(argsJson == null ? "{}" : argsJson); } catch (Exception e) { reply(id, false, "bad request"); return; }
            switch (method) {
                case "clipWrite": runOnUiThread(() -> { clip().setPrimaryClip(ClipData.newPlainText("Sparkling Song Studio", a.optString("text"))); reply(id, true, "true"); }); return;
                case "saveStart": reply(id, !waitingFile().exists() || waitingFile().delete(), "true"); return;
                case "saveChunk":
                    try (OutputStream out = new FileOutputStream(waitingFile(), true)) { out.write(Base64.decode(a.optString("data"), Base64.DEFAULT)); reply(id, true, "true"); } catch (Exception e) { reply(id, false, "no room"); }
                    return;
                case "saveEnd": runOnUiThread(() -> {
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(a.optString("type")).putExtra(Intent.EXTRA_TITLE, a.optString("name"));
                    try { saving = id; startActivityForResult(i, SAVE); } catch (Exception e) { saving = 0; reply(id, false, "no file app"); } }); return;
                case "keyKeep": { String k = a.optString("key"); reply(id, (k.isEmpty() ? keys().edit().remove("key") : keys().edit().putString("key", k)).commit(), "true"); return; }
                case "ai": new Thread(() -> ask(id, a)).start(); return;
                case "aiStop": { final HttpURLConnection c = asking; if (c != null) new Thread(c::disconnect).start(); reply(id, true, "true"); return; }
                default: reply(id, false, "unknown");
            }
        }

        private ClipboardManager clip() { return (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE); }

        @JavascriptInterface
        public boolean hasKey() { return keys().contains("key"); }

        /** The app voice for short messages. urgent = interrupt what is being said now. */
        @JavascriptInterface
        public void speak(String text, float rate, boolean urgent) {
            if (!ttsReady) return;
            tts.setSpeechRate(Math.max(0.5f, Math.min(2.5f, rate)));
            tts.speak(text, urgent ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, "app");
        }

        @JavascriptInterface
        public void stop() { if (ttsReady) tts.stop(); }

        @JavascriptInterface
        public boolean isSpeaking() { return ttsReady && tts.isSpeaking(); }

        @JavascriptInterface
        public boolean isScreenReaderOn() {
            AccessibilityManager am = (AccessibilityManager) getSystemService(Context.ACCESSIBILITY_SERVICE);
            return am != null && am.isEnabled() && am.isTouchExplorationEnabled();
        }
    }
}
