package dev.kcch.alya.money;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.Base64;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;

// Only the explicit album mode publishes a QR to MediaStore.
final class RecipientImage {
    private final Context context;
    private final ContentResolver resolver;
    private final SharedPreferences prefs;
    private static final String KEY = "pending-qr";

    RecipientImage(Context context) {
        this.context = context.getApplicationContext();
        resolver = context.getContentResolver();
        prefs = context.getSharedPreferences("album", Context.MODE_PRIVATE);
    }

    void clear() {
        PaymentImageProvider.clear(context);
        String current = prefs.getString(KEY, null);
        if (current == null) return;
        resolver.delete(Uri.parse(current), null, null);
        prefs.edit().remove(KEY).commit();
    }

    private static byte[] toJpeg(byte[] png) throws IOException {
        BitmapFactory.Options size = new BitmapFactory.Options();
        size.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(png, 0, png.length, size);
        if (size.outWidth <= 0 || size.outWidth > 1280 || size.outHeight != size.outWidth)
            throw new IOException("Invalid QR dimensions");
        Bitmap image = BitmapFactory.decodeByteArray(png, 0, png.length);
        if (image == null) throw new IOException("Invalid QR image");
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            if (!image.compress(Bitmap.CompressFormat.JPEG, 100, out)) throw new IOException("Cannot export QR");
            return out.toByteArray();
        } finally {
            image.recycle();
        }
    }

    Uri save(String source, boolean direct, boolean jpeg) throws IOException {
        String prefix = "data:image/png;base64,";
        if (source == null || source.length() > 1024 * 1024 || !source.startsWith(prefix + "iVBORw0KGgo")) {
            throw new IOException("Invalid QR image");
        }
        byte[] png = Base64.decode(source.substring(prefix.length()), Base64.DEFAULT);
        clear();
        if (direct) return PaymentImageProvider.write(context, jpeg ? toJpeg(png) : png, jpeg);
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, "ALYA-" + System.currentTimeMillis() + ".png");
        values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
        values.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/ALYA");
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
        if (uri == null) throw new IOException("Unable to create QR");
        try {
            try (OutputStream out = resolver.openOutputStream(uri, "w")) {
                if (out == null) throw new IOException("Unable to write QR");
                out.write(png);
            }
            if (!prefs.edit().putString(KEY, uri.toString()).commit()) throw new IOException("Unable to track QR");
            values.clear();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            if (resolver.update(uri, values, null, null) != 1) throw new IOException("Unable to publish QR");
            return uri;
        } catch (IOException | RuntimeException failed) {
            resolver.delete(uri, null, null);
            throw failed;
        }
    }
}
