# PowerShell 7.2+. Build the separate Test package without changing the personal signing identity.
param(
    [string]$Sdk = $env:ANDROID_HOME,
    [string]$JavaHome = $env:JAVA_HOME,
    [string]$BuildTools,
    [string]$PlatformJar
)
$ErrorActionPreference = 'Stop'
if (!$JavaHome) { throw 'Set JAVA_HOME to a JDK 17+ installation' }
if (!$BuildTools) { $BuildTools = Join-Path $Sdk 'build-tools\36.0.0' }
if (!$PlatformJar) { $PlatformJar = Join-Path $Sdk 'platforms\android-36\android.jar' }
$bin = Join-Path $JavaHome 'bin'
$base = Join-Path $env:LOCALAPPDATA 'ALYA-Money-Build'
$keys = Join-Path $base 'trial-signing'
$work = Join-Path $base ('trial-' + [guid]::NewGuid().ToString('N'))
$utf8 = [Text.UTF8Encoding]::new($false)
function Assert-AndroidStep([string]$step) {
    if ($LASTEXITCODE -ne 0) { throw "Android build failed at $step ($LASTEXITCODE)" }
}

Push-Location -LiteralPath (Join-Path $PSScriptRoot '..')
try {
    bun run build
    Assert-AndroidStep 'web build'
    bun test
    Assert-AndroidStep 'tests'
    $dest = Join-Path (Get-Location) 'android\build'
    foreach ($dir in @("$work\classes","$work\src","$work\dex","$work\res\drawable-nodpi",$dest,$keys)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
    }

    $id = 'dev.kcch.alya.money'
    $trial = "$id.trial"
    $manifest = (Get-Content -LiteralPath android\AndroidManifest.xml -Raw -Encoding utf8).Replace($id,$trial).Replace('android:label="ALYA Money"','android:label="ALYA Money Test"')
    $version = (Get-Content -LiteralPath package.json -Raw | ConvertFrom-Json).version
    if (!$manifest.Contains('android:versionName="' + $version + '"')) { throw 'App versions disagree' }
    [IO.File]::WriteAllText("$work\AndroidManifest.xml", $manifest, $utf8)
    foreach ($file in (Get-ChildItem -Path android\src\*.java)) {
        $source = [IO.File]::ReadAllText($file.FullName).Replace($id,$trial)
        [IO.File]::WriteAllText((Join-Path "$work\src" $file.Name), $source, $utf8)
    }
    Copy-Item -LiteralPath public\alya\icon-512.png -Destination "$work\res\drawable-nodpi\alya.png"
    & "$BuildTools\aapt2.exe" compile --dir "$work\res" -o "$work\res.zip"
    Assert-AndroidStep 'resources'
    & "$BuildTools\aapt2.exe" link -I $PlatformJar --manifest "$work\AndroidManifest.xml" -o "$work\unsigned.apk" "$work\res.zip"
    Assert-AndroidStep 'manifest'
    $sources = (Get-ChildItem "$work\src\*.java").FullName
    & "$bin\javac.exe" --release 11 -encoding UTF-8 -classpath $PlatformJar -d "$work\classes" @sources
    Assert-AndroidStep 'javac'
    & "$bin\jar.exe" --create --file "$work\app.jar" -C "$work\classes" .
    Assert-AndroidStep 'jar'
    & "$bin\java.exe" -cp "$BuildTools\lib\d8.jar" com.android.tools.r8.D8 --min-api 29 --lib $PlatformJar --output "$work\dex" "$work\app.jar"
    Assert-AndroidStep 'D8'

    # aapt2 -A on Windows can write mixed separators for nested assets.
    # Insert the web files with explicit ZIP paths before alignment and signing.
    $dist = (Get-Item -LiteralPath dist).FullName
    $apk = [IO.Compression.ZipFile]::Open("$work\unsigned.apk", [IO.Compression.ZipArchiveMode]::Update)
    try {
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($apk, "$work\dex\classes.dex", 'classes.dex', [IO.Compression.CompressionLevel]::NoCompression)
        foreach ($file in (Get-ChildItem -LiteralPath $dist -Recurse -File -Force)) {
            $name = 'assets/' + [IO.Path]::GetRelativePath($dist, $file.FullName).Replace('\','/')
            $level = if ($file.Extension -in '.webp','.png','.woff2') {
                [IO.Compression.CompressionLevel]::NoCompression
            } else { [IO.Compression.CompressionLevel]::Optimal }
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($apk, $file.FullName, $name, $level)
        }
    } finally { $apk.Dispose() }

    & "$BuildTools\zipalign.exe" -f 4 "$work\unsigned.apk" "$work\aligned.apk"
    Assert-AndroidStep 'zipalign'
    $keyfile = Join-Path $keys 'test-signing.p12'
    $password = Join-Path $keys 'password'
    if (!(Test-Path -LiteralPath $keyfile) -and !(Test-Path -LiteralPath $password)) {
        $random = [Security.Cryptography.RandomNumberGenerator]::GetBytes(32)
        [IO.File]::WriteAllText($password,[Convert]::ToHexString($random),$utf8)
        & "$bin\keytool.exe" -genkeypair -storetype PKCS12 -keystore $keyfile -alias alyatrial -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=ALYA Money Local Trial' -storepass:file $password
        Assert-AndroidStep 'trial key'
    }
    if (!(Test-Path -LiteralPath $keyfile) -or !(Test-Path -LiteralPath $password)) { throw 'Restore missing trial signing files' }
    & "$bin\java.exe" -jar "$BuildTools\lib\apksigner.jar" sign --ks $keyfile --ks-pass "file:$password" --v4-signing-enabled false --out "$work\signed.apk" "$work\aligned.apk"
    Assert-AndroidStep 'sign'
    & "$bin\java.exe" -jar "$BuildTools\lib\apksigner.jar" verify --verbose "$work\signed.apk"
    Assert-AndroidStep 'signature'
    & "$BuildTools\zipalign.exe" -c 4 "$work\signed.apk"
    Assert-AndroidStep 'alignment'
    & "$bin\java.exe" scripts/VerifyApkAssets.java "$work\signed.apk" dist
    Assert-AndroidStep 'exact Android asset names'
    $outputApk = Join-Path $dest "ALYA-Money-$version-test.apk"
    Copy-Item -LiteralPath "$work\signed.apk" -Destination $outputApk
    Get-Item -LiteralPath $outputApk | Select-Object Name, Length
} finally {
    Pop-Location
    if (Test-Path -LiteralPath $work) {
        $resolved = (Resolve-Path -LiteralPath $work).Path
        if ((Split-Path -Parent $resolved) -eq (Resolve-Path -LiteralPath $base).Path -and
            (Split-Path -Leaf $resolved) -match '^trial-[0-9a-f]{32}$') {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
}
