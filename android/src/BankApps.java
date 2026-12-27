package dev.kcch.alya.money;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;

// Google Play package identifiers. Never launch a package supplied by QR data or a backup.
final class BankApps {
    static String lookup(String bank) {
        if (bank == null) return null;
        switch (bank) {
            case "K PLUS": return "com.kasikorn.retail.mbanking.wap";
            case "SCB EASY": return "com.scb.phone";
            case "Krungthai NEXT": return "ktbcs.netbank";
            case "TrueMoney": return "th.co.truemoney.wallet";
            case "Bangkok Bank": return "com.bbl.mobilebanking";
            case "krungsri": return "com.krungsri.kma";
            case "ttb touch": return "com.TMBTOUCH.PRODUCTION";
            case "MyMo": return "com.mobilife.gsb.mymo";
            case "BAAC Mobile": return "com.baac.amobileplus";
            default: return null;
        }
    }

    static Intent trueMoneyLink(String raw) {
        if (raw == null || !raw.matches("https://tmn\\.app\\.link/(?:e/)?[A-Za-z0-9_-]{1,128}")) return null;
        return new Intent(Intent.ACTION_VIEW, Uri.parse(raw))
                .addCategory(Intent.CATEGORY_BROWSABLE)
                .setPackage(lookup("TrueMoney"));
    }

    static Intent imageIntent(String target, Uri uri, boolean view) {
        String mime = PaymentImageProvider.mime(uri);
        Intent intent = view
                ? new Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime)
                : new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri);
        intent.setClipData(new ClipData("PromptPay", new String[]{mime}, new ClipData.Item(uri)));
        return intent.setPackage(target).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    }

    enum Route {
        SEND_PNG(false, false), SEND_JPEG(false, true), VIEW_PNG(true, false), VIEW_JPEG(true, true);

        final boolean view, jpeg;
        Route(boolean view, boolean jpeg) {
            this.view = view;
            this.jpeg = jpeg;
        }
    }

    // Probe with a placeholder URI, without preparing or sharing the actual recipient.
    static Route route(Context context, String target, boolean view) {
        if (target == null) return null;
        for (Route candidate : Route.values()) {
            if (candidate.view != view) continue;
            Uri probe = Uri.withAppendedPath(PaymentImageProvider.ROOT, candidate.jpeg ? "check.jpg" : "check.png");
            if (accepts(context, imageIntent(target, probe, view))) return candidate;
        }
        return null;
    }

    // General-purpose share handlers do not imply that a banking app can parse Thai QR.
    static Intent textIntent(String bank) {
        if (!"Krungthai NEXT".equals(bank) && !"TrueMoney".equals(bank)) return null;
        return new Intent(Intent.ACTION_SEND).setPackage(lookup(bank)).setType("text/plain");
    }

    static boolean acceptsText(Context context, String bank) {
        Intent probe = textIntent(bank);
        return probe != null && accepts(context, probe);
    }

    static boolean accepts(Context context, Intent intent) {
        PackageManager pm = context.getPackageManager();
        for (ResolveInfo match : pm.queryIntentActivities(intent, PackageManager.MATCH_DEFAULT_ONLY)) {
            ActivityInfo info = match.activityInfo;
            if (info != null && info.exported && info.packageName.equals(intent.getPackage())
                    && (info.permission == null ||
                    context.checkSelfPermission(info.permission) == PackageManager.PERMISSION_GRANTED)) return true;
        }
        return false;
    }

    static String capability(Context context, String bank) {
        String target = lookup(bank);
        if (target == null) return "unknown";
        boolean send = route(context, target, false) != null;
        boolean view = route(context, target, true) != null;
        if (send && view) return "both";
        if (view) return "viewOnly";
        if (send) return "image";
        if (acceptsText(context, bank)) return "text";
        return context.getPackageManager().getLaunchIntentForPackage(target) == null ? "missing" : "launch";
    }

    private BankApps() {}
}
