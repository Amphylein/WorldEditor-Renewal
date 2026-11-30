# GPL-3.0. Deploy only the known local runtime tool set beside the editor.
param(
    [Parameter(Mandatory=$true)][string]$EditorRoot,
    [Parameter(Mandatory=$true)][string]$NativeBuild
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $EditorRoot).Path
$native = (Resolve-Path -LiteralPath $NativeBuild).Path
$repo = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root 'tools'
$names = @('amphy-editor-physics.dll','amphy-editor-map-compile.exe','amphy-editor-collision-dump.exe','amphycol-converter.exe','m2-collision-generator.exe')
$scripts = @('asset-collision.js','prepare-playtest.js','compile-map.js','generate-bindings.js','map-compile-core.js','map-input-fingerprint.js','property-bindings-core.js','collision-preview.js','collision-preview-html.js','collision-overlay-format.js','collision-geometry.js')
$plan = @()
foreach ($n in $names) {
    $matches = @(Get-ChildItem -LiteralPath $native -File -Recurse -Filter $n | Where-Object { $_.Directory.Name -eq 'Release' })
    if ($matches.Count -ne 1) { throw "Expected exactly one Release binary for $n under $native; found $($matches.Count)" }
    $plan += @{ Name=$n; Source=$matches[0].FullName }
}
foreach ($n in $scripts) {
    $file = Join-Path $repo "tools\$n"
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing $file" }
    $plan += @{ Name=$n; Source=$file }
}
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$plan += @{ Name='node.exe'; Source=$node }
New-Item -ItemType Directory -Force -Path $target | Out-Null
$backup = Join-Path $root ('tools-backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
New-Item -ItemType Directory -Path $backup | Out-Null
$done = @()
try {
    foreach ($entry in $plan) {
        $dest = Join-Path $target $entry.Name
        $existing = Test-Path -LiteralPath $dest
        if ($existing) { Copy-Item -LiteralPath $dest -Destination (Join-Path $backup $entry.Name) }
        $done += @{ Name=$entry.Name; Existing=$existing }
        Copy-Item -LiteralPath $entry.Source -Destination $dest -Force
        if ((Get-FileHash -LiteralPath $dest).Hash -ne (Get-FileHash -LiteralPath $entry.Source).Hash) { throw "Hash mismatch: $dest" }
    }
} catch {
    foreach ($entry in $done) {
        $dest = Join-Path $target $entry.Name
        if ($entry.Existing) { Copy-Item -LiteralPath (Join-Path $backup $entry.Name) -Destination $dest -Force }
        else { Remove-Item -LiteralPath $dest -Force -ErrorAction SilentlyContinue }
    }
    throw
}
New-Item -ItemType Directory -Force -Path (Join-Path $root 'plugins') | Out-Null
Write-Host "[OK] Runtime tools installed in $target"
Write-Host "Previous files saved in $backup. plugins/ reserved; arbitrary DLLs are not loaded."
