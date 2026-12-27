import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/** Check exact ZIP names as seen by Android, not Windows-extracted paths. */
class VerifyApkAssets {
    public static void main(String[] args) throws IOException {
        Path dist = Path.of(args[1]);
        Set<String> names = new HashSet<>();
        int count = 0;
        try (ZipFile apk = new ZipFile(args[0]); var files = Files.walk(dist)) {
            for (var entries = apk.entries(); entries.hasMoreElements();) {
                String name = entries.nextElement().getName();
                if (name.indexOf('\\') >= 0 || !names.add(name)) {
                    throw new IOException("Invalid or duplicate APK path: " + name);
                }
            }
            for (Path file : files.filter(Files::isRegularFile).toArray(Path[]::new)) {
                String name = "assets/" + dist.relativize(file).toString().replace('\\', '/');
                ZipEntry entry = apk.getEntry(name);
                if (entry == null) throw new IOException("Missing asset: " + name);
                try (var stream = apk.getInputStream(entry)) {
                    if (!Arrays.equals(stream.readAllBytes(), Files.readAllBytes(file))) {
                        throw new IOException("Asset differs from build: " + name);
                    }
                }
                count++;
            }
            if (!names.contains("assets/index.html") || count == 0) {
                throw new IOException("Missing app entry point");
            }
        }
        System.out.println("Verified exact APK paths and contents for " + count + " files.");
    }
}
