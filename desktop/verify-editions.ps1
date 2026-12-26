# CI uses a disposable Windows profile. Verify extraction in both orders.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$dest = Join-Path $env:LOCALAPPDATA 'WorldOfBrowser'
& "$PSScriptRoot/build.ps1"
& "$PSScriptRoot/build.ps1" -Standard
$files = @{ 'Classic' = 'index.html'; 'Standard' = 'Standard.html' }
$version = (Get-Content -Raw (Join-Path $root 'package.json') | ConvertFrom-Json).version
$seen = @{}
foreach ($edition in 'Classic','Standard','Standard','Classic') {
    $exe = if ($edition -eq 'Classic') { 'World-of-Browser.exe' } else { 'World-of-Browser-Standard.exe' }
    $path = Join-Path "$PSScriptRoot/out" $exe
    if (-not $seen.ContainsKey($edition)) {
        $actual = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($path).ProductVersion
        if ($actual -cne $version) { throw "$edition has product version $actual, expected $version" }
        Write-Output "WOB_LAUNCHER $edition $actual"
    }
    $child = Start-Process -FilePath $path -ArgumentList '--verify' -Wait -PassThru
    if ($child.ExitCode -ne 0) { throw "$edition extraction failed" }
    $seen[$edition] = $files[$edition]
    foreach ($file in $seen.Values) {
        $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $dest $file)).Hash
        if ($hash -ne (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $root $file)).Hash) {
            throw "$edition changed $file"
        }
        Write-Output "G_WINDOWS $edition $file $hash"
    }
}
