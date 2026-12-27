package dev.kcch.alya.money;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceError;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

final class LocalContent extends WebViewClient {
    static final String ORIGIN = "https://appassets.androidplatform.net";
    static final String START = ORIGIN + "/index.html";
    private static final String CSP = "default-src 'none'; style-src 'self' 'unsafe-inline'; "
            + "script-src 'self'; font-src 'self'; img-src 'self' data: blob:; media-src blob:; "
            + "manifest-src 'self'; frame-src 'none'; base-uri 'none'; form-action 'none'";
    private final AssetManager assets;
    private final Runnable onLoadFailed;

    LocalContent(AssetManager assets, Runnable onLoadFailed) {
        this.assets = assets;
        this.onLoadFailed = onLoadFailed;
    }

    // The HTML startup message cannot help when the document itself fails.
    @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (request.isForMainFrame()) onLoadFailed.run();
    }

    @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
        if (request.isForMainFrame()) onLoadFailed.run();
    }

    private String mime(String path) {
        if (path.equals("index.html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        return null;
    }

    @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        // In-page fragments are used by ALYA's details panels.
        return !request.getUrl().buildUpon().fragment(null).build().toString().equals(START);
    }

    @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        // Local previews are data URLs and selected files are blob URLs.
        if (!request.isForMainFrame() && ("data".equals(url.getScheme()) || "blob".equals(url.getScheme()))) {
            return null;
        }
        if (url.toString().startsWith(ORIGIN + "/") && request.getMethod().equals("GET")) {
            String path = url.getPath().substring(1);
            String type = mime(path);
            if (type != null && !path.contains("..") && path.matches("[a-zA-Z0-9_./-]+")) {
                try {
                    String charset = type.startsWith("text/") || path.endsWith(".webmanifest") ? "UTF-8" : null;
                    return new WebResourceResponse(type, charset, 200, "OK",
                            Collections.singletonMap("Content-Security-Policy", CSP), assets.open(path));
                } catch (IOException missing) {
                    // An absent local asset must never fall through to a network request.
                }
            }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
}
