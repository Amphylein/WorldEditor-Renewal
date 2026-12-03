# GPL-3.0. One coherent MAIN editor, compiler and Jolt DLL for the existing staged checkout.
[CmdletBinding()]
param(
    [string]$AC = (Join-Path $env:USERPROFILE 'Desktop\AC_work-editor-test'),
    [string]$EditorRoot = 'D:\ymir work',
    [switch]$CheckOnly,
    [switch]$Launch,
    [switch]$LaunchOnly,
    [switch]$AllowMissingUi,
    [switch]$AllowKnownAdaptiveStairsFailure
)
$ErrorActionPreference = 'Stop'
if ($CheckOnly -and ($Launch -or $LaunchOnly)) { throw '-CheckOnly cannot launch' }
$Repo = Split-Path -Parent $PSScriptRoot
$AC = (Resolve-Path -LiteralPath $AC).Path
if ((Split-Path -Leaf $AC) -ine 'AC_work-editor-test') { throw 'Use isolated AC_work-editor-test only' }
$EditorRoot = (Resolve-Path -LiteralPath $EditorRoot).Path
function Checked([string]$Program,[string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed ($LASTEXITCODE)" }
}
$Branch = (& git.exe -C $Repo rev-parse --abbrev-ref HEAD)
if ($LASTEXITCODE -ne 0 -or $Branch -ne 'main') { throw 'Switch the WorldEditor-Renewal repository to main first' }
$Head = (& git.exe -C $Repo rev-parse HEAD)
if ($LASTEXITCODE -ne 0 -or $Head -notmatch '^[0-9a-f]{40}$') { throw 'Cannot determine main commit' }
$Remote = (& git.exe -C $Repo rev-parse origin/main)
if ($LASTEXITCODE -ne 0 -or $Remote -ne $Head) { throw 'Fetch and fast-forward origin/main first; do not reset local changes' }
$Dirty = @(& git.exe -C $Repo status --porcelain --untracked-files=no)
if ($LASTEXITCODE -ne 0 -or $Dirty.Count) { throw 'Tracked files in WorldEditor-Renewal are modified; preserve and reconcile them first' }
$Node = (Get-Command node.exe -ErrorAction Stop).Source
$Build = Join-Path (Join-Path $Repo 'build-main') $Head.Substring(0,12)
$ExeName = 'WorldEditor_Main_x64.exe'
$Exe = Join-Path $EditorRoot $ExeName
$Dll = Join-Path $Build 'Release\amphy-editor-physics.dll'
$Compiler = Join-Path $Build 'Release\amphy-editor-map-compile.exe'
$Script = Join-Path $Repo 'tools\compile-map.js'
$Smoke = Join-Path $Build 'Release\amphy-editor-physics-smoke.exe'
$ToolsRoot = Join-Path $Build 'tool-bundle'
$BundleScripts = @('asset-collision.js','collision-preview.js','collision-geometry.js','collision-preview-html.js','collision-overlay-format.js')
$BundleNative = [ordered]@{
    'amphy-editor-collision-dump.exe' = (Join-Path $Build 'Release\amphy-editor-collision-dump.exe')
    'amphy-gr2-collision.exe' = (Join-Path $Build 'Release\amphy-gr2-collision.exe')
    'amphycol-converter.exe' = (Join-Path $Build 'm2physics\Release\amphycol-converter.exe')
    'm2-collision-generator.exe' = (Join-Path $Build 'm2physics\Release\m2-collision-generator.exe')
}
$BundleFiles = @($BundleScripts) + @($BundleNative.Keys)
$RoutingInstaller = Join-Path $Repo 'tools\install-main-tool-routing.js'
$Manifest = Join-Path $Build 'main-build.json'
function Hash([string]$Path) {
    if (!(Test-Path -LiteralPath $Path -PathType Leaf)) { throw "Missing matched build artifact: $Path" }
    (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash
}
function SetMatchedEnvironment {
    $env:AMPHY_EDITOR_NODE = $Node
    $env:AMPHY_EDITOR_MAP_SCRIPT = $Script
    $env:AMPHY_EDITOR_MAP_COMPILER = $Compiler
    $env:AMPHY_EDITOR_PHYSICS_DLL = $Dll
    $env:AMPHY_EDITOR_PHYSICS_SMOKE = $Smoke
    $env:AMPHY_EDITOR_TOOLS_ROOT = $ToolsRoot
    $env:AMPHY_EDITOR_OBJECT_SCALE = '1'
    $env:AMPHY_EDITOR_MULTIVIEWPORT = '0'
    $env:AMPHY_EDITOR_DETAILED_STAIRS = '1'
    $env:AMPHY_EDITOR_ADAPTIVE_STAIRS = '1'
}
if (!$LaunchOnly) {
    $AuditArgs = @((Join-Path $Repo 'tools\check-main-stage.js'),$AC)
    if ($AllowMissingUi) { $AuditArgs += '--allow-missing-ui' }
    Checked $Node $AuditArgs
    Checked $Node @($RoutingInstaller,$AC,'--check')
    if ($CheckOnly) { return }
    if (Get-Process -Name 'WorldEditor*' -ErrorAction SilentlyContinue) { throw 'Close all editor processes and debugger before build' }
    $Tests = @(Get-ChildItem -LiteralPath (Join-Path $Repo 'tools') -Filter '*.test.js' -File | Where-Object Name -ne 'map-pipeline.test.js' | Sort-Object Name | ForEach-Object FullName)
    if (!$Tests.Count) { throw 'Missing JS regression tests' }
    Checked $Node (@('--test') + $Tests)
    $null = Get-Command cmake.exe,ctest.exe -ErrorAction Stop
    Checked 'cmake.exe' @('-S',(Join-Path $Repo 'native'),'-B',$Build,'-A','x64',"-DM2PHYSICS_ROOT=$AC",'-DAMPHY_EDITOR_LIVE_INSTANCES=ON','-DAMPHY_EDITOR_ADAPTIVE_STAIRS=ON')
    Checked 'cmake.exe' @('--build',$Build,'--config','Release')
    Checked 'ctest.exe' @('--test-dir',$Build,'-C','Release','--output-on-failure','--no-tests=error','-E','^EditorAdaptiveStairs$')
    & ctest.exe --test-dir $Build -C Release --output-on-failure --no-tests=error -R '^EditorAdaptiveStairs$'
    $AdaptivePass = ($LASTEXITCODE -eq 0)
    if (!$AdaptivePass) {
        if (!$AllowKnownAdaptiveStairsFailure) { throw 'Adaptive stairs regression failed. No editor installed. Use the explicit QA override only for the known STALL regression.' }
        Write-Warning 'Adaptive stairs regression failed. Explicit local QA override; NOT a clean native acceptance.'
    }
    # Reuse the current staged source; never restage private client libraries
    # or replace the shared legacy live DLL. The main process uses explicit paths.
    SetMatchedEnvironment
    $null = Hash $Dll
    $null = Hash $Compiler
    $null = Hash $Smoke
    # Native pipeline tests must run against the newly built compiler and
    # bridge. Running them before configuration can silently skip or use an
    # inherited, stale path.
    Checked $Node @('--test',(Join-Path $Repo 'tools\map-pipeline.test.js'))
    # Pin all asset-collision subprocesses too. No fallback to old D:\ tools.
    foreach ($name in $BundleNative.Keys) { $null = Hash $BundleNative[$name] }
    $null = New-Item -ItemType Directory -Path $ToolsRoot -Force
    foreach ($name in $BundleFiles) {
        $source = if ($BundleNative.Contains($name)) { $BundleNative[$name] } else { Join-Path (Join-Path $Repo 'tools') $name }
        $dest = Join-Path $ToolsRoot $name
        $expected = Hash $source
        Copy-Item -LiteralPath $source -Destination $dest -Force
        if ((Hash $dest) -ne $expected) { throw "Tool bundle hash mismatch: $name" }
    }
    $toolHashes = [ordered]@{}
    foreach ($name in $BundleFiles) { $toolHashes[$name] = Hash (Join-Path $ToolsRoot $name) }
    Checked $Node @($RoutingInstaller,$AC)
    & (Join-Path $Repo 'tools\build-staged-editor.ps1') -AC $AC -EditorRoot $EditorRoot -ExeName $ExeName -Install -DedicatedPhysics
    $record = [ordered]@{
        commit = $Head; exeSha256 = (Hash $Exe); dllSha256 = (Hash $Dll)
        compilerSha256 = (Hash $Compiler); mapScriptSha256 = (Hash $Script)
        adaptiveStairsPass = $AdaptivePass; missingUiAllowed = [bool]$AllowMissingUi
        toolHashes = $toolHashes
    }
    $record | ConvertTo-Json | Set-Content -LiteralPath $Manifest -Encoding UTF8
    Write-Host "[OK] MAIN build $Head; matched artifacts recorded in $Manifest"
    Write-Host '[OK] Existing legacy editor executables and live physics DLL left unchanged.'
}
if ($Launch -or $LaunchOnly) {
    if (Get-Process -Name 'WorldEditor*' -ErrorAction SilentlyContinue) { throw 'Close all editor processes first' }
    if (!(Test-Path -LiteralPath $Manifest -PathType Leaf)) { throw 'No completed main build for this commit' }
    $r = Get-Content -LiteralPath $Manifest -Raw | ConvertFrom-Json
    if ($r.commit -ne $Head -or $r.exeSha256 -ne (Hash $Exe) -or $r.dllSha256 -ne (Hash $Dll) -or
        $r.compilerSha256 -ne (Hash $Compiler) -or $r.mapScriptSha256 -ne (Hash $Script)) {
        throw 'Main artifact hash mismatch; rebuild instead of launching mixed versions'
    }
    if (!$r.toolHashes -or @($r.toolHashes.PSObject.Properties).Count -ne $BundleFiles.Count) { throw 'Incomplete tool bundle manifest; rebuild' }
    foreach ($name in $BundleFiles) {
        $entry = $r.toolHashes.PSObject.Properties[$name]
        if (!$entry -or $entry.Value -ne (Hash (Join-Path $ToolsRoot $name))) { throw "Tool bundle hash mismatch: $name" }
    }
    if (!$r.adaptiveStairsPass) { Write-Warning 'Launching a QA build with known failing adaptive stairs regression' }
    if ($r.missingUiAllowed) { Write-Warning 'This build allowed incomplete UI stage markers; inspect the original audit' }
    SetMatchedEnvironment
    Start-Process -FilePath $Exe -WorkingDirectory $EditorRoot
}
