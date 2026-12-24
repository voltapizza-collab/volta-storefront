# Runs only on the explicitly named local test AVD. No POS package or network permission.
param([string]$Serial = 'emulator-5586', [string]$Avd = 'Local031')
$ErrorActionPreference = 'Stop'
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$adb = "$sdk\platform-tools\adb.exe"
if ($Serial -notmatch '^emulator-[0-9]+$' -or
    (& $adb -s $Serial shell getprop ro.kernel.qemu).Trim() -ne '1' -or
    (& $adb -s $Serial shell getprop ro.boot.qemu.avd_name).Trim() -ne $Avd) { throw 'Expected a local test emulator' }
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
$bt = "$sdk\build-tools\36.0.0"
$api = "$sdk\platforms\android-34\android.jar"
$src = "$PSScriptRoot\..\..\src\com\volta\poslab"
$dir = "$PSScriptRoot\..\..\build\offline-tests"
New-Item -ItemType Directory -Force -Path "$dir\classes" | Out-Null
function Assert-TestCommand { if ($LASTEXITCODE -ne 0) { throw "Command failed ($LASTEXITCODE)" } }
Push-Location $dir
try {
    @'
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.volta.offlinetests">
  <uses-sdk android:minSdkVersion="31" android:targetSdkVersion="34"/>
  <application android:allowBackup="false" android:testOnly="true"/>
  <instrumentation android:name="com.volta.poslab.RecoveryInstrumentation" android:targetPackage="com.volta.offlinetests"/>
</manifest>
'@ | Set-Content AndroidManifest.xml -Encoding ascii
    javac -encoding UTF-8 --release 8 -classpath $api -d classes "$src\UpdateJournal.java" "$src\UpdateRecovery.java" "$PSScriptRoot\RecoveryInstrumentation.java"
    Assert-TestCommand
    jar cf suite.jar -C classes .
    Assert-TestCommand
    & "$bt\d8.bat" --lib $api --min-api 31 --output . suite.jar
    Assert-TestCommand
    & "$bt\aapt2.exe" link -I $api --manifest AndroidManifest.xml -o unsigned.apk
    Assert-TestCommand
    jar uf unsigned.apk classes.dex
    Assert-TestCommand
    if (!(Test-Path offline.jks)) {
        keytool -genkeypair -alias offline -keystore offline.jks -storepass android -keypass android -dname CN=OfflineTest -keyalg RSA -validity 365
        Assert-TestCommand
    }
    & "$bt\apksigner.bat" sign --ks offline.jks --ks-pass pass:android --out tests.apk unsigned.apk
    Assert-TestCommand
    & $adb -s $Serial install -t -r tests.apk
    Assert-TestCommand
    foreach ($phase in @('initial','restart')) {
        & $adb -s $Serial shell am force-stop com.volta.offlinetests
        Assert-TestCommand
        $result = & $adb -s $Serial shell am instrument -w -e phase $phase com.volta.offlinetests/com.volta.poslab.RecoveryInstrumentation
        Write-Output $result
        if (!($result -match 'result=PASS') -or !($result -match 'INSTRUMENTATION_CODE: -1')) { throw "Failed phase $phase" }
    }
} finally { Pop-Location }
