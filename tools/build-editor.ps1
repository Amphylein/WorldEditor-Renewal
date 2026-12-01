# Windows PowerShell 5.1 compatible. MSBuild discovered via vswhere; CMake still requires the installed x64 C++/MFC toolchain.
param(
    [Parameter(Mandatory=$true)][string]$AC,
    [switch]$ReuseStagedEditor
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$AC = (Resolve-Path -LiteralPath $AC).Path
$Client = Join-Path $AC 'metin2_client\Srcs\Client'
$Staged = Join-Path $Client 'WorldEditor'
if (!(Test-Path -LiteralPath (Join-Path $Client 'Metin2Client.sln'))) { throw 'Wrong AC_work path' }
$VsWhere = Join-Path (Get-Item 'Env:ProgramFiles(x86)').Value 'Microsoft Visual Studio\Installer\vswhere.exe'
if (!(Test-Path -LiteralPath $VsWhere -PathType Leaf)) { throw "vswhere not found: $VsWhere" }
$MSBuild = & $VsWhere -latest -products '*' -requires Microsoft.Component.MSBuild -find 'MSBuild\Current\Bin\amd64\MSBuild.exe' | Select-Object -First 1
if ($LASTEXITCODE -ne 0 -or !$MSBuild -or !(Test-Path -LiteralPath $MSBuild -PathType Leaf)) { throw 'MSBuild not found' }
function Run([string]$Program,[string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed ($LASTEXITCODE)" }
}
Push-Location $Root
try {
    $Tests = @(Get-ChildItem .\tools\*.test.js | Select-Object -ExpandProperty FullName)
    Run 'node.exe' (@('--test') + $Tests)
    Run 'node.exe' @('tools/preflight.js',$AC)
    if (Test-Path -LiteralPath $Staged) {
        if (!$ReuseStagedEditor) { throw 'Staged WorldEditor already exists. Use a fresh disposable checkout or explicitly -ReuseStagedEditor after review.' }
        Write-Warning 'Reusing staged editor; it may not match the current fork HEAD.'
    } else {
        Run 'node.exe' @('tools/prepare-x64.js',$AC,'--stage')
    }
    $Native = Join-Path $Root 'build-editor-tools'
    Run 'cmake.exe' @('-S',(Join-Path $Root 'native'),'-B',$Native,'-A','x64',"-DM2PHYSICS_ROOT=$AC")
    Run 'cmake.exe' @('--build',$Native,'--config','Release','--target','AmphyEditorCollisionDump','AmphyEditorMapCompile','AmphyEditorPhysicsBridge','AmphyEditorPhysicsSmoke','AmphyEditorMapInputsTest','AmphyColTool','CollisionGeneratorTool')
    $Compiler = Get-ChildItem -LiteralPath $Native -Recurse -Filter 'amphy-editor-map-compile.exe' | Where-Object { $_.Directory.Name -eq 'Release' } | Select-Object -First 1
    if (!$Compiler) { throw 'Native map compiler not found after build' }
    $Bridge = Get-ChildItem -LiteralPath $Native -Recurse -Filter 'amphy-editor-physics.dll' | Where-Object { $_.Directory.Name -eq 'Release' } | Select-Object -First 1
    $Smoke = Get-ChildItem -LiteralPath $Native -Recurse -Filter 'amphy-editor-physics-smoke.exe' | Where-Object { $_.Directory.Name -eq 'Release' } | Select-Object -First 1
    if (!$Bridge -or !$Smoke) { throw 'Native bridge or smoke executable missing' }
    Run 'ctest.exe' @('--test-dir',$Native,'-C','Release','--output-on-failure','-R','^Editor(MapInputParser|PhysicsLivePlacement)$')
    $OldCompiler = $env:AMPHY_EDITOR_MAP_COMPILER
    $OldBridge = $env:AMPHY_EDITOR_PHYSICS_DLL
    $OldSmoke = $env:AMPHY_EDITOR_PHYSICS_SMOKE
    try {
        $env:AMPHY_EDITOR_PHYSICS_DLL = $Bridge.FullName
        $env:AMPHY_EDITOR_PHYSICS_SMOKE = $Smoke.FullName
        $env:AMPHY_EDITOR_MAP_COMPILER = $Compiler.FullName
        Run 'node.exe' @('--test','tools/map-pipeline.test.js')
    } finally {
        $env:AMPHY_EDITOR_MAP_COMPILER = $OldCompiler
        $env:AMPHY_EDITOR_PHYSICS_DLL = $OldBridge
        $env:AMPHY_EDITOR_PHYSICS_SMOKE = $OldSmoke
    }
    Run $MSBuild @((Join-Path $Staged 'WorldEditor.vcxproj'),'/m','/p:Configuration=Debug','/p:Platform=x64',"/p:SolutionDir=$Client/","/bl:$Root\WorldEditor-build.binlog")
    Get-ChildItem -LiteralPath $Native -Recurse -File | Where-Object { $_.Name -match '^(amphy-editor-.*\.(exe|dll)|amphycol-converter.exe|m2-collision-generator.exe)$' } | Select-Object FullName
    Get-ChildItem -LiteralPath (Join-Path $Client 'bin') -Recurse -Filter '*WorldEditor*.exe' | Select-Object FullName
} finally { Pop-Location }
