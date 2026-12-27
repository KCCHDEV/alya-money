package dev.kcch.alya.money;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final int CAMERA = 10, SELECT = 11, EXPORT = 12;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private RecipientImage image;
    private WebView web;
    private PermissionRequest camera;
    private ValueCallback<Uri[]> chooser;
    private byte[] export;
    private int generation;
    private boolean sending;
    private PaymentImageProvider.Access outgoing;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        image = new RecipientImage(this);
        web = new WebView(this);
        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new LocalContent(getAssets(), this::showLoadError));
        web.setWebChromeClient(new Chrome());
        // Only packaged resources can execute. No external navigation, frames or Internet permission.
        web.addJavascriptInterface(new Device(), "AlyaAndroid");
        web.loadUrl(LocalContent.START);
    }

    private void showLoadError() {
        if (isDestroyed() || isFinishing()) return;
        new AlertDialog.Builder(this)
                .setTitle("เปิด ALYA Money ไม่ได้")
                .setMessage("โหลดหน้าแรกจากเครื่องไม่สำเร็จ ลองเปิดใหม่หรืออัปเดต Android System WebView")
                .setPositiveButton("ลองอีกครั้ง", (dialog, which) -> web.loadUrl(LocalContent.START))
                .setNegativeButton("ปิดแอป", (dialog, which) -> finish())
                .setCancelable(false)
                .show();
    }

    @Override protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        if (outgoing != null) {
            if (outgoing.opened) report("accessed");
            else report("unconfirmed");
            outgoing = null;
        }
    }

    @Override protected void onDestroy() {
        if (chooser != null) chooser.onReceiveValue(null);
        if (camera != null) camera.deny();
        web.removeJavascriptInterface("AlyaAndroid");
        web.destroy();
        io.shutdown();
        super.onDestroy();
    }

    private void goBack() {
        web.evaluateJavascript("(()=>{const d=[...document.querySelectorAll('dialog[open]')].pop();"
                + "if(!d)return false;d.dispatchEvent(new Event('cancel',{cancelable:true}));return true})()",
                handled -> { if (!"true".equals(handled)) moveTaskToBack(true); });
    }

    @Override public void onBackPressed() { goBack(); }

    private final class Chrome extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest request) {
            String[] resources = request.getResources();
            if (camera != null || !LocalContent.ORIGIN.equals(request.getOrigin().toString().replaceFirst("/$", ""))
                    || resources.length != 1 || !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0])) {
                request.deny();
            } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            } else {
                camera = request;
                requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA);
            }
        }

        @Override public void onPermissionRequestCanceled(PermissionRequest request) {
            if (camera == request) camera = null;
        }

        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                    FileChooserParams params) {
            if (chooser != null) chooser.onReceiveValue(null);
            chooser = callback;
            boolean json = false;
            for (String type : params.getAcceptTypes()) if (type.contains("json")) json = true;
            Intent select = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType(json ? "*/*" : "image/*");
            try {
                startActivityForResult(select, SELECT);
            } catch (ActivityNotFoundException unavailable) {
                chooser = null;
                callback.onReceiveValue(null);
                message("ไม่พบแอปเลือกรูปหรือไฟล์");
            }
            return true;
        }
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request != CAMERA || camera == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
            camera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else camera.deny();
        camera = null;
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) uri = null;
        if (request == SELECT && chooser != null) {
            chooser.onReceiveValue(uri == null ? null : new Uri[]{uri});
            chooser = null;
        } else if (request == EXPORT) {
            byte[] bytes = export;
            export = null;
            if (uri != null && bytes != null) {
                final Uri output = uri;
                io.execute(() -> {
                    try (OutputStream out = getContentResolver().openOutputStream(output, "wt")) {
                        if (out == null) throw new IOException();
                        out.write(bytes);
                        message("บันทึกไฟล์แล้ว");
                    } catch (IOException | RuntimeException e) {
                        message("เขียนไฟล์ไม่ได้ โปรดตรวจสอบพื้นที่ว่าง");
                    }
                });
            } else if (uri != null) {
                message("กรุณาส่งออกไฟล์อีกครั้ง");
            }
        }
    }

    private void message(String message) {
        runOnUiThread(() -> {
            if (!isDestroyed()) Toast.makeText(this, message, Toast.LENGTH_LONG).show();
        });
    }

    private void report(String status) {
        if (!isDestroyed()) {
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('alya-handoff',{detail:'"
                    + status + "'}))", null);
        }
    }

    private void openBank(String target, Uri qr, boolean direct, BankApps.Route route) {
        if (isDestroyed()) return;
        if (target == null) {
            Intent send = BankApps.imageIntent(null, qr, false);
            try {
                startActivity(Intent.createChooser(send, "เลือกแอปสำหรับส่ง QR ผู้รับ"));
                report("chooser");
            } catch (ActivityNotFoundException | SecurityException e) { report("unavailable"); }
            return;
        }
        if (route != null) {
            Intent request = BankApps.imageIntent(target, qr, route.view);
            if (!BankApps.accepts(this, request)) {
                report("unavailable");
                return;
            }
            outgoing = PaymentImageProvider.observe(qr, target);
            try {
                startActivity(request);
                report("sent");
            } catch (ActivityNotFoundException | SecurityException unavailable) {
                outgoing = null;
                report("unavailable");
            }
            return;
        }
        // Never replace a failed direct handoff with an empty app launch.
        // Publishing a QR to the gallery requires the separate album choice.
        if (direct || qr == null) {
            report("unavailable");
            return;
        }
        Intent launch = getPackageManager().getLaunchIntentForPackage(target);
        if (launch != null) {
            try {
                startActivity(launch);
                report("album");
                message("เลือกสแกนจ่าย → รูปภาพ → QR ล่าสุดในอัลบั้ม ALYA");
                return;
            } catch (ActivityNotFoundException | SecurityException unavailable) {
                // The bank may be removed, restricted or disabled.
            }
        }
        report("missing");
    }

    // Cancel an outstanding launch if the payer has cleared the pending transaction.
    private void beginSend(String target, String png, boolean direct, boolean viewOnly) {
        if (sending || isDestroyed()) return;
        sending = true;
        outgoing = null;
        int token = ++generation;
        io.execute(() -> {
            try {
                BankApps.Route send = direct && !viewOnly ? BankApps.route(this, target, false) : null;
                BankApps.Route route = direct && send == null ? BankApps.route(this, target, true) : send;
                // Keep the previous QR intact if this app lost its direct route.
                Uri saved = direct && target != null && route == null
                        ? null : image.save(png, direct || target == null, route != null && route.jpeg);
                runOnUiThread(() -> {
                    if (generation != token || isDestroyed()) return;
                    sending = false;
                    if (isFinishing() || !hasWindowFocus()) {
                        report("unavailable");
                        return;
                    }
                    if (viewOnly && route == null) report("unavailable");
                    else openBank(target, saved, direct, route);
                });
            } catch (IOException | RuntimeException e) {
                runOnUiThread(() -> {
                    if (generation != token) return;
                    sending = false;
                    report("failed");
                });
            }
        });
    }

    public final class Device {
        // A short link identifies an existing destination. Do not give it to a
        // browser/chooser, parse it as an intent, or retry a failed dispatch.
        @JavascriptInterface public void openTrueMoneyLink(String raw) {
            runOnUiThread(() -> {
                if (isDestroyed() || isFinishing()) return;
                boolean opened = false;
                try {
                    Intent link = BankApps.trueMoneyLink(raw);
                    if (!sending && hasWindowFocus() && link != null && BankApps.accepts(MainActivity.this, link)) {
                        startActivity(link);
                        opened = true;
                    }
                } catch (ActivityNotFoundException | SecurityException unavailable) {
                    // TrueMoney may have been removed or restricted since the check.
                }
                web.evaluateJavascript("window.dispatchEvent(new CustomEvent('alya-truemoney-link',{detail:"
                        + opened + "}))", null);
            });
        }

        @JavascriptInterface public String capability(String bank) {
            return BankApps.capability(MainActivity.this, bank);
        }

        @JavascriptInterface public boolean acceptsText(String bank) {
            return BankApps.acceptsText(MainActivity.this, bank);
        }

        // The user explicitly selected text for this payment. No image, chooser,
        // clipboard, link handling or automatic retry if that route is unavailable.
        @JavascriptInterface public void sendText(String bank, String payload) {
            runOnUiThread(() -> {
                if (isDestroyed() || sending) return;
                Intent request = BankApps.textIntent(bank);
                if (request == null || isFinishing() || !hasWindowFocus()
                        || payload == null || payload.length() > 1024
                        || !payload.matches("000201[^\\p{Cntrl}]+6304[0-9a-fA-F]{4}")
                        || !BankApps.accepts(MainActivity.this, request)) {
                    report("textUnavailable");
                    return;
                }
                outgoing = null;
                try {
                    startActivity(request.putExtra(Intent.EXTRA_TEXT, payload));
                    report("textDispatched");
                } catch (ActivityNotFoundException | SecurityException unavailable) {
                    report("textUnavailable");
                }
            });
        }

        @JavascriptInterface public void send(String bank, String png, boolean direct) {
            final String target = BankApps.lookup(bank);
            if (target == null && !"อื่น ๆ".equals(bank)) {
                runOnUiThread(() -> report("missing"));
                return;
            }
            runOnUiThread(() -> beginSend(target, png, direct, false));
        }

        @JavascriptInterface public void viewImage(String bank, String png) {
            String target = BankApps.lookup(bank);
            if (target == null) {
                runOnUiThread(() -> report("unavailable"));
                return;
            }
            runOnUiThread(() -> beginSend(target, png, true, true));
        }

        @JavascriptInterface public void clearRecipient() {
            runOnUiThread(() -> {
                if (isDestroyed()) return;
                generation++;
                sending = false;
                outgoing = null;
                io.execute(() -> {
                    try { image.clear(); }
                    catch (RuntimeException e) { message("ลบรูป QR ไม่สำเร็จ กรุณาตรวจอัลบั้ม ALYA"); }
                });
            });
        }

        @JavascriptInterface public void saveFile(String text, String kind) {
            final boolean json = "json".equals(kind);
            if (!json && !"jpeg".equals(kind) && !"png".equals(kind)) return;
            byte[] bytes;
            try {
                bytes = json ? text.getBytes(StandardCharsets.UTF_8) : Base64.decode(text, Base64.DEFAULT);
            } catch (IllegalArgumentException malformed) {
                message("รูปแบบไฟล์ไม่ถูกต้อง");
                return;
            }
            runOnUiThread(() -> {
                if (isDestroyed() || export != null) return;
                export = bytes;
                String name = (json ? "alya-backup-" : "alya-") + System.currentTimeMillis() + "." + kind;
                Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(json ? "application/json" : "image/" + kind).putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(create, EXPORT);
                } catch (ActivityNotFoundException e) {
                    export = null;
                    message("ไม่พบแอปจัดการไฟล์");
                }
            });
        }
    }
}
