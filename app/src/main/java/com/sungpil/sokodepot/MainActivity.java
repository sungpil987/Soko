package com.sungpil.sokodepot;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public final class MainActivity extends Activity {
    private WebView game;
    private static final String ASSETS = "file:///android_asset/";

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(23, 37, 45));
        getWindow().setNavigationBarColor(Color.rgb(23, 37, 45));
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
        game = new WebView(this);
        game.setBackgroundColor(Color.rgb(23, 37, 45));
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setTextZoom(100);
        game.addJavascriptInterface(new GameBridge(this), "DepotDevice");
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                return url == null || !url.toString().startsWith(ASSETS);
            }
            @SuppressWarnings("deprecation")
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return url == null || !url.startsWith(ASSETS);
            }
        });
        game.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        setContentView(game);
        game.loadUrl(ASSETS + "index.html");
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (game == null) { super.onBackPressed(); return; }
        game.evaluateJavascript("window.gameBack ? window.gameBack() : false", result -> {
            if (!"true".equals(result) && !isFinishing()) finish();
        });
    }

    @Override protected void onPause() {
        if (game != null) game.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (game != null) game.onResume();
    }
    @Override protected void onDestroy() {
        if (game != null) {
            game.removeJavascriptInterface("DepotDevice");
            game.destroy();
            game = null;
        }
        super.onDestroy();
    }

    public static final class GameBridge {
        private final SharedPreferences preferences;
        private final Vibrator vibrator;
        GameBridge(Context context) {
            preferences = context.getSharedPreferences("depot", MODE_PRIVATE);
            vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        }
        @JavascriptInterface public String load() { return preferences.getString("progress", ""); }
        @JavascriptInterface public void save(String data) {
            if (data != null && data.length() <= 1000000) preferences.edit().putString("progress", data).apply();
        }
        @SuppressWarnings("deprecation")
        @JavascriptInterface public void pulse() {
            try {
                if (vibrator == null || !vibrator.hasVibrator()) return;
                if (Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createOneShot(18, VibrationEffect.DEFAULT_AMPLITUDE));
                else vibrator.vibrate(18);
            } catch (RuntimeException ignored) { }
        }
    }
}
