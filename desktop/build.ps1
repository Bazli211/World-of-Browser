param([switch]$Standard, [switch]$Friends)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$out = Join-Path $PSScriptRoot 'out'
$exe = Join-Path $out 'World-of-Browser.exe'
$game = Join-Path $root 'index.html'
New-Item -Force -ItemType Directory -Path $out | Out-Null
# Keep the launcher identity separate from the embedded, verified HTML.
$version = (Get-Content -Raw (Join-Path $root 'package.json') | ConvertFrom-Json).version
if ($version -notmatch '^([0-9]+\.[0-9]+\.[0-9]+)(?:-[a-zA-Z0-9.-]+)?$') {
    throw 'Invalid package version for Windows'
}
$numeric = $Matches[1] + '.0'
$metadata = Join-Path $out 'Version.cs'
@"
using System.Reflection;
[assembly: AssemblyFileVersion("$numeric")]
[assembly: AssemblyInformationalVersion("$version")]
"@ | Set-Content -Encoding ASCII -LiteralPath $metadata
$flags = @()
if ($Friends) {
    if ($Standard) { throw "Choose one edition" }
    $game = Join-Path $root 'Friends.html'
    $exe = Join-Path $out 'World-of-Browser-Friends.exe'
    $flags += '/define:FRIENDS'
}
if ($Standard) {
    $game = Join-Path $root 'Standard.html'
    $exe = Join-Path $out 'World-of-Browser-Standard.exe'
    $flags += '/define:STANDARD'
}
& $compiler @flags /nologo /target:winexe /optimize+ "/out:$exe" "/resource:$game,World.html" /reference:System.Windows.Forms.dll (Join-Path $PSScriptRoot 'Launcher.cs') $metadata
if ($LASTEXITCODE -ne 0) { throw 'Desktop compilation failed' }
Write-Output $exe
