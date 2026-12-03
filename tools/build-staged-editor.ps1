# GPL-3.0. Compile the already-staged W9 editor and optionally deploy it.
# Does not restage the source or rebuild physics.
[CmdletBinding()]
param(
    [string]$AC = (Join-Path $env:USERPROFILE 'Desktop\AC_work-editor-test'),
    [string]$EditorRoot = 'D:\ymir work',
    [string]$ExeName = 'WorldEditor_W9_ImGui_x64.exe',
    [switch]$Install,
    [switch]$Launch,
    [switch]$UpdatePhysics,
    [switch]$DedicatedPhysics
)
$ErrorActionPreference = 'Stop'
if ($Launch -and !$Install) { throw '-Launch requires -Install' }
if ($UpdatePhysics -and !$Install) { throw '-UpdatePhysics requires -Install' }
if ($DedicatedPhysics -and (!$Install -or $UpdatePhysics)) { throw '-DedicatedPhysics requires -Install and excludes -UpdatePhysics' }
if ($ExeName -notmatch '^WorldEditor_[A-Za-z0-9_-]+_x64\.exe$') { throw 'Use a distinct WorldEditor_*_x64.exe filename' }
$Repo = Split-Path -Parent $PSScriptRoot
$AC = (Resolve-Path -LiteralPath $AC).Path
if ((Split-Path -Leaf $AC) -ine 'AC_work-editor-test') { throw 'Use the isolated AC_work-editor-test checkout' }
$Client = Join-Path $AC 'metin2_client\Srcs\Client'
$Project = Join-Path $Client 'WorldEditor\WorldEditor.vcxproj'
if (!(Test-Path -LiteralPath $Project -PathType Leaf)) { throw "Missing staged editor: $Project" }
$VsWhere = Join-Path (Get-Item 'Env:ProgramFiles(x86)').Value 'Microsoft Visual Studio\Installer\vswhere.exe'
if (!(Test-Path -LiteralPath $VsWhere -PathType Leaf)) { throw "vswhere not found: $VsWhere" }
$MSBuild = & $VsWhere -latest -products '*' -requires Microsoft.Component.MSBuild -find 'MSBuild\Current\Bin\amd64\MSBuild.exe' | Select-Object -First 1
if ($LASTEXITCODE -ne 0 -or !$MSBuild -or !(Test-Path -LiteralPath $MSBuild -PathType Leaf)) { throw 'MSBuild not found' }

$SourceExe = Join-Path $Client 'bin\WorldEditor\x64\Debug\WorldEditor_Debug_x64.exe'
if ($Install) {
    $EditorRoot = (Resolve-Path -LiteralPath $EditorRoot).Path
    $Destination = Join-Path $EditorRoot $ExeName
    $Live = Join-Path $EditorRoot 'tools\amphy-editor-physics-live.dll'
    if ($DedicatedPhysics) {
        if (!$env:AMPHY_EDITOR_PHYSICS_DLL -or ![System.IO.Path]::IsPathRooted($env:AMPHY_EDITOR_PHYSICS_DLL) -or
            !(Test-Path -LiteralPath $env:AMPHY_EDITOR_PHYSICS_DLL -PathType Leaf)) { throw 'Dedicated matched physics DLL missing' }
    } elseif (!(Test-Path -LiteralPath $Live -PathType Leaf)) { throw "Current live physics DLL missing: $Live" }
    $Physics = Join-Path $Repo 'build-adaptive-stairs\Release\amphy-editor-physics.dll'
    if ($UpdatePhysics -and !(Test-Path -LiteralPath $Physics -PathType Leaf)) { throw "Requested physics DLL missing: $Physics" }
    $running = @(Get-Process -Name 'WorldEditor*' -ErrorAction SilentlyContinue)
    if ($running.Count -gt 0) { throw 'Close all WorldEditor processes and the debugger before deployment' }
}

Write-Host "[BUILD] $MSBuild"
& $MSBuild $Project /m /t:Build /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/"
if ($LASTEXITCODE -ne 0) { throw "Editor build failed ($LASTEXITCODE)" }
if (!(Test-Path -LiteralPath $SourceExe -PathType Leaf)) { throw "Expected output missing: $SourceExe" }
Write-Host "[OK] Built $SourceExe"
if (!$Install) { return }

# Keep both previous files, and restore on a partial copy or hash failure.
$stamp = (Get-Date -Format 'yyyyMMdd-HHmmss-fff') + '-' + [Guid]::NewGuid().ToString('N').Substring(0,8)
$backup = Join-Path $EditorRoot "w9-editor-backup-$stamp"
New-Item -ItemType Directory -Path $backup | Out-Null
$plan = @(@{ Source=$SourceExe; Destination=$Destination; Backup=(Join-Path $backup $ExeName) })
if ($UpdatePhysics) {
    $plan += @{ Source=$Physics; Destination=$Live; Backup=(Join-Path $backup 'amphy-editor-physics-live.dll') }
}
foreach ($entry in $plan) {
    $entry.Existed = Test-Path -LiteralPath $entry.Destination -PathType Leaf
    if ($entry.Existed) { Copy-Item -LiteralPath $entry.Destination -Destination $entry.Backup -ErrorAction Stop }
}
$attempted = @()
try {
    foreach ($entry in $plan) {
        $attempted += $entry
        Copy-Item -LiteralPath $entry.Source -Destination $entry.Destination -Force -ErrorAction Stop
        if ((Get-FileHash -LiteralPath $entry.Source -Algorithm SHA256).Hash -ne (Get-FileHash -LiteralPath $entry.Destination -Algorithm SHA256).Hash) {
            throw "Hash mismatch: $($entry.Destination)"
        }
    }
} catch {
    $failure = $_
    foreach ($entry in $attempted) {
        try {
            if ($entry.Existed) { Copy-Item -LiteralPath $entry.Backup -Destination $entry.Destination -Force -ErrorAction Stop }
            elseif (Test-Path -LiteralPath $entry.Destination) { Remove-Item -LiteralPath $entry.Destination -Force -ErrorAction Stop }
        } catch { Write-Warning "Rollback failed for $($entry.Destination): $_" }
    }
    throw $failure
}
Write-Host "[OK] Installed $Destination"
Write-Host "[BACKUP] $backup"
if (!$UpdatePhysics) { Write-Host '[OK] Existing live physics DLL left unchanged' }
if ($Launch) {
    $env:AMPHY_EDITOR_MULTIVIEWPORT = '0'
    $env:AMPHY_EDITOR_DETAILED_STAIRS = '1'
    $env:AMPHY_EDITOR_ADAPTIVE_STAIRS = '1'
    Start-Process -FilePath $Destination -WorkingDirectory $EditorRoot
}
