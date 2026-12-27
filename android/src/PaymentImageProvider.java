package dev.kcch.alya.money;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.UUID;

/** Only the app granted access to a specific QR URI can read that one private image. */
public final class PaymentImageProvider extends ContentProvider {
    static final Uri ROOT = Uri.parse("content://dev.kcch.alya.money.payment/recipient");
    private static final String[] COLUMNS = {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
    // A read-only descriptor was opened, not necessarily decoded or paid.
    // Track one outgoing grant in memory. Do not count system previews or metadata queries.
    private static volatile Access current;
    static final class Access {
        final Uri uri;
        final String target;
        volatile boolean opened;
        private Access(Uri uri, String target) {
            this.uri = uri;
            this.target = target;
        }
    }

    static Access observe(Uri uri, String target) {
        Access next = new Access(uri, target);
        current = next;
        return next;
    }

    static String mime(Uri uri) {
        return uri.toString().endsWith(".jpg") ? "image/jpeg" : "image/png";
    }

    private static File directory(Context context) {
        return new File(context.getCacheDir(), "recipient");
    }

    static void clear(Context context) {
        current = null;
        File[] images = directory(context).listFiles();
        if (images == null) return;
        for (File image : images) {
            context.revokeUriPermission(Uri.withAppendedPath(ROOT, image.getName()),
                    Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if (!image.delete() && image.exists()) throw new IllegalStateException("QR cleanup failed");
        }
    }

    static Uri write(Context context, byte[] bytes, boolean jpeg) throws IOException {
        File dir = directory(context);
        if (!dir.isDirectory() && !dir.mkdir()) throw new IOException("Cannot prepare QR");
        File file = new File(dir, UUID.randomUUID() + (jpeg ? ".jpg" : ".png"));
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
        }
        return Uri.withAppendedPath(ROOT, file.getName());
    }

    private File find(Uri uri) {
        String name = uri.getLastPathSegment();
        if (name == null || !name.matches("[0-9a-f-]{36}\\.(png|jpg)") || !Uri.withAppendedPath(ROOT, name).equals(uri))
            return null;
        File file = new File(directory(getContext()), name);
        return file.isFile() ? file : null;
    }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return mime(uri); }
    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File file = find(uri);
        if (file == null || !"r".equals(mode)) throw new FileNotFoundException();
        Access access = current;
        boolean matches = access != null && access.uri.equals(uri) && access.target.equals(getCallingPackage());
        ParcelFileDescriptor descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
        if (matches) access.opened = true;
        return descriptor;
    }

    @Override public Cursor query(Uri uri, String[] projection, String selection, String[] args, String order) {
        File file = find(uri);
        String[] columns = projection == null ? COLUMNS : projection;
        MatrixCursor cursor = new MatrixCursor(columns);
        if (file != null) {
            MatrixCursor.RowBuilder row = cursor.newRow();
            for (String column : columns) {
                if (OpenableColumns.DISPLAY_NAME.equals(column)) row.add("PromptPay" + (file.getName().endsWith(".jpg") ? ".jpg" : ".png"));
                else if (OpenableColumns.SIZE.equals(column)) row.add(file.length());
                else row.add(null);
            }
        }
        return cursor;
    }

    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri, String where, String[] args) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String where, String[] args) {
        throw new UnsupportedOperationException();
    }
}
