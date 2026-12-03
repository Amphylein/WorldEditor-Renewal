# Build and test the experimental static object-scale stack without replacing the old physics DLL.
[CmdletBinding()]
param(
    [string]$AC = (Join-Path $env:USERPROFILE 'Desktop\AC_work-editor-test'),
    [string]$EditorRoot = 'D:\ymir work',
    [switch]$Launch
)
$ErrorActionPreference = 'Stop'
$Repo = Split-Path -Parent $PSScriptRoot
$AC = (Resolve-Path -LiteralPath $AC).Path
$EditorRoot = (Resolve-Path -LiteralPath $EditorRoot).Path
if ((Split-Path -Leaf $AC) -ine 'AC_work-editor-test') { throw 'Use isolated AC_work-editor-test only' }
if (Get-Process -Name 'WorldEditor*' -ErrorAction SilentlyContinue) { throw 'Close the editor and debugger first' }
$Build = Join-Path $Repo 'build-object-scaling'
function Checked([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed ($LASTEXITCODE)" }
}
$Node = (Get-Command node.exe -ErrorAction Stop).Source
$null = Get-Command cmake.exe,ctest.exe -ErrorAction Stop
Checked $Node @((Join-Path $Repo 'tools\map-compile-core.test.js'))
Checked $Node @('--test',(Join-Path $Repo 'tools\native-object-scale.test.js'))
$Installer = Join-Path $Repo 'tools\install-native-object-scale.js'
Checked $Node @($Installer,$AC,'--check')
Checked $Node @($Installer,$AC)
Checked 'cmake.exe' @('-S',(Join-Path $Repo 'native'),'-B',$Build,'-A','x64',"-DM2PHYSICS_ROOT=$AC",'-DAMPHY_EDITOR_LIVE_INSTANCES=ON','-DAMPHY_EDITOR_ADAPTIVE_STAIRS=ON')
$Targets = @('AmphyEditorMapCompile','AmphyEditorCollisionDump','AmphyEditorPhysicsBridge','AmphyEditorObjectScaleRecordTest','AmphyEditorObjectScaleFacadeTest','AmphyEditorAmphyColTest','AmphyEditorLiveIndexTest','AmphyEditorLiveInstanceTest','AmphyEditorLiveBridgeTest','AmphyEditorGroundControllerTest','AmphyEditorMapInputsTest','AmphyTransformGizmoMathTest','AmphyEditorNativePlatformTest','AmphyEditorNativePlatformRideTest','AmphyEditorAdaptiveStairTest')
Checked 'cmake.exe' (@('--build',$Build,'--config','Release','--target') + $Targets)
Checked 'ctest.exe' @('--test-dir',$Build,'-C','Release','--output-on-failure','--no-tests=error','-R','^(EditorObjectScaleRecord|EditorObjectScaleFacade|EditorAmphyCol|EditorLiveIndex|EditorLiveInstances|EditorLiveBridge|EditorGroundController|EditorMapInputParser|EditorTransformGizmoMath|EditorNativePlatform|EditorNativePlatformRide)$')
# Adaptive stairs had a pre-existing STALL regression. Report it separately;
# permit scaling-only QA, but explicitly withhold a clean merge recommendation.
& ctest.exe --test-dir $Build -C Release --output-on-failure --no-tests=error -R '^EditorAdaptiveStairs$'
if ($LASTEXITCODE -ne 0) { Write-Warning 'Adaptive stairs regression failed. Scaling-only QA is allowed; do not merge until resolved.' }
$env:AMPHY_EDITOR_NODE = $Node
$env:AMPHY_EDITOR_MAP_SCRIPT = Join-Path $Repo 'tools\compile-map.js'
$env:AMPHY_EDITOR_MAP_COMPILER = Join-Path $Build 'Release\amphy-editor-map-compile.exe'
$env:AMPHY_EDITOR_PHYSICS_DLL = Join-Path $Build 'Release\amphy-editor-physics.dll'
$env:AMPHY_EDITOR_OBJECT_SCALE = '1'
foreach ($file in @($env:AMPHY_EDITOR_MAP_SCRIPT,$env:AMPHY_EDITOR_MAP_COMPILER,$env:AMPHY_EDITOR_PHYSICS_DLL)) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing scaling tool: $file" }
}
& (Join-Path $Repo 'tools\build-staged-editor.ps1') -AC $AC -EditorRoot $EditorRoot -ExeName 'WorldEditor_ObjectScale_x64.exe' -Install -Launch:$Launch
Write-Host '[QA] Test only static GR2 instances in a copied absolute-Z Jolt map.'
Write-Host '[QA] Keep the old editor for unscaled maps. Use this launcher with -Launch to select matching tools.'
