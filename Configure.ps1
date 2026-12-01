param(
    [ValidateSet('Setup','Install','Activate','Restore')][string]$Action='Install',
    [string]$OvrDirectory=$env:OVR_TOOLKIT_DIR
)
$ErrorActionPreference='Stop'
$stockHash='3D638F77E32E152ABA58FFC0F60BC1876403687725E3DD68479CB3535CAA51E8'
function FindOvrDirectory {
    foreach ($uninstallKey in @(
        'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Steam App 1068820',
        'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\Steam App 1068820'
    )) {
        $folder=(Get-ItemProperty -LiteralPath $uninstallKey -ErrorAction SilentlyContinue).InstallLocation
        if ($folder -and [IO.File]::Exists((Join-Path $folder 'SpeechProxy\proxy.html'))) { return $folder }
    }
    $steamRoots=@(
        (Get-ItemProperty -LiteralPath 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
        (Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam' -ErrorAction SilentlyContinue).InstallPath
    ) | Where-Object { $_ } | Select-Object -Unique
    foreach ($root in $steamRoots) {
        $libraries=@($root)
        $vdf=Join-Path $root 'steamapps\libraryfolders.vdf'
        if ([IO.File]::Exists($vdf)) {
            foreach ($entry in [regex]::Matches([IO.File]::ReadAllText($vdf), '(?m)^\s*"path"\s+"([^"]+)"')) {
                $libraries += $entry.Groups[1].Value.Replace('\\','\')
            }
        }
        foreach ($library in $libraries) {
            $folder=Join-Path $library 'steamapps\common\OVR Toolkit'
            if ([IO.File]::Exists((Join-Path $folder 'SpeechProxy\proxy.html'))) { return $folder }
        }
    }
    throw 'OVR Toolkit was not found. Install it with Steam or pass its folder with -OvrDirectory.'
}
if (!$OvrDirectory) { $OvrDirectory=FindOvrDirectory }
$proxy=Join-Path $OvrDirectory 'SpeechProxy\proxy.html'
$settings=Join-Path $env:USERPROFILE 'AppData\LocalLow\Curtis English\OVR Toolkit\settings.json'
$state=Join-Path $env:LOCALAPPDATA 'OVR-Gemini'
$backup=Join-Path $state 'proxy.original.html'
$marker=Join-Path $state 'proxy.installed.sha256'
$prior=Join-Path $state 'prior-provider.txt'
$encoding=New-Object Text.UTF8Encoding($false)
function HashFile($path) { (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash }
function AtomicBytes($path,[byte[]]$bytes,$expectedHash) {
    $tmp=Join-Path (Split-Path $path) ([IO.Path]::GetRandomFileName())
    try {
        [IO.File]::WriteAllBytes($tmp,$bytes)
        if ((HashFile $path) -ne $expectedHash) { throw "File changed while preparing: $path" }
        [IO.File]::Replace($tmp,$path,[System.Management.Automation.Language.NullString]::Value)
    } finally { if ([IO.File]::Exists($tmp)) { [IO.File]::Delete($tmp) } }
}
function SelectProvider([bool]$useGoogle) {
    $hash=HashFile $settings
    $original=[IO.File]::ReadAllBytes($settings)
    $json=[IO.File]::ReadAllText($settings)
    $config=$json | ConvertFrom-Json
    if ($config.UseGoogleCloud -isnot [bool]) { throw 'Unexpected OVR settings format.' }
    if ($config.UseGoogleCloud -eq $useGoogle) { return }
    if (Get-Process -Name 'OVR Toolkit','OVR Toolkit Settings' -ErrorAction SilentlyContinue) { throw 'Close OVR Toolkit before changing its provider.' }
    $rx=[regex]'("UseGoogleCloud"\s*:\s*)(true|false)'
    if ($rx.Matches($json).Count -ne 1) { throw 'Expected a single provider setting.' }
    $new=$rx.Replace($json,('${1}'+$useGoogle.ToString().ToLowerInvariant()))
    if (($new | ConvertFrom-Json).UseGoogleCloud -ne $useGoogle) { throw 'Provider validation failed.' }
    $bytes=$encoding.GetBytes($new)
    if ($original.Length -ge 3 -and $original[0] -eq 239 -and $original[1] -eq 187 -and $original[2] -eq 191) {
        $bytes=([byte[]](239,187,191))+$bytes
    }
    AtomicBytes $settings $bytes $hash
}
$installed=if (Test-Path -LiteralPath $marker) { [IO.File]::ReadAllText($marker).Trim() }
$actual=HashFile $proxy
if ($Action -in 'Setup','Activate') {
    if (![IO.File]::Exists($settings)) { throw 'Run OVR Toolkit once, close it, then start Gemini-OVR again.' }
    $app=Join-Path $PSScriptRoot 'app\GeminiOVR.exe'
    $check=Start-Process -FilePath $app -ArgumentList '--check-key' -WindowStyle Hidden -Wait -PassThru
    if ($check.ExitCode -ne 0) { throw 'Enter your Gemini API key in .env, save the file, then start Gemini-OVR again.' }
}
if ($Action -eq 'Restore') {
    if ($actual -ne $stockHash -and $actual -ne $installed) { throw 'Steam or another program changed the page. It was left intact.' }
    if ((HashFile $backup) -ne $stockHash) { throw 'Original backup could not be verified.' }
    SelectProvider ([bool]::Parse([IO.File]::ReadAllText($prior)))
    if ($actual -ne $stockHash) { AtomicBytes $proxy ([IO.File]::ReadAllBytes($backup)) $actual }
    Write-Output 'Original OVR provider and Speech Proxy page restored.'
    exit 0
}
if ($Action -eq 'Activate') {
    if (!$installed -or $actual -ne $installed) { throw 'Install the matching Speech Proxy page first.' }
    SelectProvider $false
    Write-Output 'OVR voice provider: Speech Proxy'
    exit 0
}
if ($actual -ne $stockHash -and $actual -ne $installed) { throw 'Unsupported or independently modified Speech Proxy page.' }
[IO.Directory]::CreateDirectory($state) | Out-Null
if (!(Test-Path -LiteralPath $backup)) {
    if ($actual -ne $stockHash) { throw 'Stock page is required for a recoverable install.' }
    [IO.File]::Copy($proxy,$backup,$false)
}
if ((HashFile $backup) -ne $stockHash) { throw 'Backup integrity check failed.' }
if (!(Test-Path -LiteralPath $prior)) { [IO.File]::WriteAllText($prior,([IO.File]::ReadAllText($settings) | ConvertFrom-Json).UseGoogleCloud.ToString()) }
$stock=[IO.File]::ReadAllText($backup)
$js=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'proxy-gemini.js'))
$needle='WebGLSpeechDetectionPlugin.Init();'
if ([regex]::Matches($stock,[regex]::Escape($needle)).Count -ne 1) { throw 'Unsupported OVR proxy initialization.' }
$patched=$stock.Replace($needle,$js+[Environment]::NewLine+$needle)
$patched=$patched.Replace('eval(js);','dispatchOvrCommand(js);')
$patched=$patched.Replace(' + b64EncodeUnicode(message)', ' + encodeURIComponent(b64EncodeUnicode(message))')
$bytes=$encoding.GetBytes($patched)
$sha=[Security.Cryptography.SHA256]::Create()
try { $newHash=([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-','') } finally { $sha.Dispose() }
if ($newHash -ne $actual) {
    if (Get-Process -Name 'OVR Toolkit','OVR Toolkit Settings' -ErrorAction SilentlyContinue) { throw 'Close OVR Toolkit before installing the proxy page.' }
    AtomicBytes $proxy $bytes $actual
    try { [IO.File]::WriteAllText($marker,$newHash) }
    catch { AtomicBytes $proxy ([IO.File]::ReadAllBytes($backup)) $newHash; throw }
}
if ((HashFile $proxy) -ne $newHash) { throw 'Installed page validation failed.' }
if ($Action -eq 'Setup') { SelectProvider $false }
Write-Output 'Speech Proxy is ready.'
