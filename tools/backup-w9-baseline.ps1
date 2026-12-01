# Preserve user-confirmed W9 binaries and deployment provenance locally.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$AC,
    [string]$Runtime = 'D:\ymir work',
    [string]$Editor = 'WorldEditor_W9_Height_x64.exe',
    [string]$Destination = (Join-Path $env:USERPROFILE ('Desktop\WorldEditor-W9-Baseline-' + (Get-Date -Format 'yyyyMMdd-HHmmss')))
)
$ErrorActionPreference = 'Stop'
if ([IO.Path]::GetFileName($Editor) -ne $Editor) { throw 'Editor must be a filename in Runtime' }
$runtimePath = (Resolve-Path -LiteralPath $Runtime).Path
$acPath = (Resolve-Path -LiteralPath $AC).Path
if ((Get-Item -LiteralPath $acPath).Name -ne 'AC_work-editor-test') { throw 'Use isolated checkout' }
if (Test-Path -LiteralPath $Destination) { throw 'Destination already exists' }
$required = @($Editor, 'tools\amphy-editor-physics.dll', 'tools\asset-collision.js', 'tools\amphy-gr2-collision.exe', 'tools\amphycol-converter.exe', 'tools\amphy-editor-map-compile.exe')
foreach ($rel in $required) {
    $file = Join-Path $runtimePath $rel
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Required baseline file missing: $file" }
}
$running = Get-Process -Name 'WorldEditor*' -ErrorAction SilentlyContinue
if ($running) { throw 'Close all WorldEditor processes before taking a baseline' }
$repo = Split-Path -Parent $PSScriptRoot
$head = & git -C $repo rev-parse HEAD
if ($LASTEXITCODE -ne 0) { throw 'Cannot record repository HEAD' }
$acHead = & git -C $acPath rev-parse HEAD
if ($LASTEXITCODE -ne 0) { throw 'Cannot record AC HEAD' }
$dest = New-Item -ItemType Directory -Path $Destination
$marker = Join-Path $dest.FullName 'INCOMPLETE'
New-Item -ItemType File -Path $marker | Out-Null
$files = @()
foreach ($rel in $required) {
    $from = Join-Path $runtimePath $rel
    $to = Join-Path $dest.FullName $rel
    New-Item -ItemType Directory -Path (Split-Path -Parent $to) -Force | Out-Null
    $before = (Get-FileHash -LiteralPath $from -Algorithm SHA256).Hash
    Copy-Item -LiteralPath $from -Destination $to
    $after = (Get-FileHash -LiteralPath $to -Algorithm SHA256).Hash
    if ($before -ne $after) { throw "Hash mismatch: $rel" }
    $files += [ordered]@{ path=$rel; sha256=$after; bytes=(Get-Item -LiteralPath $to).Length }
}
$manifest = [ordered]@{
    baselineSource='f3678276d2d03f1d494bd162541b401d4ef83e4c'
    repositoryHead=$head
    acHead=$acHead
    capturedUtc=[DateTime]::UtcNow.ToString('o')
    editor=$Editor
    detailedStairs='1'
    multiViewport='0'
    files=$files
}
$manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $dest.FullName 'baseline.json') -Encoding UTF8
Remove-Item -LiteralPath $marker
Write-Host "[OK] Local baseline copied and hash-verified: $($dest.FullName)"
Write-Host 'The existing editor, tools, asset files and maps have not been modified.'
