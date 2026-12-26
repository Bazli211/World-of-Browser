param([switch]$Standard)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$out = Join-Path $PSScriptRoot 'out'
$exe = Join-Path $out 'World-of-Browser.exe'
$game = Join-Path $root 'index.html'
New-Item -Force -ItemType Directory -Path $out | Out-Null
$flags = @()
if ($Standard) {
    $game = Join-Path $root 'Standard.html'
    $exe = Join-Path $out 'World-of-Browser-Standard.exe'
    $flags += '/define:STANDARD'
}
& $compiler @flags /nologo /target:winexe /optimize+ "/out:$exe" "/resource:$game,World.html" /reference:System.Windows.Forms.dll (Join-Path $PSScriptRoot 'Launcher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Desktop compilation failed' }
Write-Output $exe
