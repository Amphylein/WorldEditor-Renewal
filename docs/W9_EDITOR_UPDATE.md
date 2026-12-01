# W9 — Editor diagnostics and object transform update

Status: release candidate on feature/amphy-world-editor. The user confirmed
the last detailed-stair contact build (6983b811) feels good. Preserve that
working DLL; no change to the physics controller, experimental GR2 generator
or existing sidecars in this update. Do not tag this as a verified Windows
release until the editor build and smoke checks below pass.

## Changelog
- Fix Diagnostics compilation: _CrtSetReportHook2 uses the documented
  _CRT_RPTHOOK_INSTALL constant. The installer upgrades the exact previous
  header in-place with backup; unexpected user edits are refused.
- Inspector / Object transforms: separate placement height offset, yaw,
  pitch, roll, random roll, grid and ambience range from selected-object
  edits. Placement edits only affect the cursor. Grid snapping is the
  existing legacy placement behavior; live Jolt ray placement is not grid
  snapped. Ambience range is not GR2 scale.
- Single selected object: numeric target effective Z (Position.z plus
  authored height bias) and integer target rotation in degrees.
  Multiple selected objects: relative height and rotation changes.
  Apply is deferred through the existing view/command message; validates
  map generation, cursor CRC or selection snapshot. One existing undo
  transaction per selected-object Apply. Existing height/rotation mutators
  invalidate the physics snapshot. Reprepare before live Jolt placement
  or playtest. Limit 4096 selected objects and 5000 cm Z change per apply.
- Preserve the authored GR2 height bias in the existing selected-object
  position update, matching initial rendering and collision compilation.
- Preserve the bounded diagnostics: two 8 MiB log segments plus bounded
  exception records; reset on next successful startup; record map/asset/
  Granny/MFC/ImGui/engine/performance and transform actions.
- True GR2 scaling and numeric X/Y relocation across areas are not
  implemented here. No new map format.

## Install on the current AC_work-editor-test setup
Close all editor instances. In VS 2026 x64 Developer PowerShell:

~~~powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }

node .\tools\install-editor-diagnostics.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Diagnostics patch failed' }

node .\tools\install-object-transforms.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Object transform patch failed' }

$Client = Join-Path $AC 'metin2_client\Srcs\Client'
msbuild (Join-Path $Client 'WorldEditor\WorldEditor.vcxproj') /m /t:Build /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/"
if ($LASTEXITCODE -ne 0) { throw 'Editor build failed' }

$Bin = Join-Path $Client 'bin\WorldEditor\x64\Debug'
Copy-Item "$Bin\WorldEditor_Debug_x64.exe" "D:\ymir work\WorldEditor_W9_Diagnostics_x64.exe" -Force
$env:AMPHY_EDITOR_DETAILED_STAIRS = "1"
Start-Process -FilePath "D:\ymir work\WorldEditor_W9_Diagnostics_x64.exe" -WorkingDirectory "D:\ymir work"
~~~

The source installers produce restore manifests. Retain the previous
working editor EXE and DLL. No DLL/tools replacement for current users.
If installing the previous detailed-contact physics update separately, see
tools/fix-detailed-stair-contact.js and the previous 6983b811 commit;
build and test AmphyEditorPhysicsBridge, AmphyEditorStairReplay,
AmphyEditorPhysicsSmoke and AmphyEditorGroundControllerTest before
replacing the DLL. Do not rerun earlier patch stages over later stages.

## Smoke checks before release
1. Open a test map and select a GR2 in Assets. Inspector > Object transforms
   > Placement transform. Set height +100 cm, yaw 90, pitch/roll as desired.
   Click Apply placement. Place a new object; existing selected buildings
   must not move. Reset placement and Apply restores defaults.
2. Select an existing placed object in the viewport. In Selected objects
   set target Z and yaw, then Apply selected transform. Check appearance,
   save/reload and Undo/Redo. Test an object with a nonzero height bias.
3. Select several objects and apply a relative +20 cm / +15 degrees.
   Confirm each moves relative to its own transform and no unselected
   object moves. Test selection in adjacent loaded areas.
4. Save and prepare Jolt scene; verify model/physics agreement and both
   stair directions in playtest. No edits while playtest/preparation runs.
5. Check D:\ymir work\logs\WorldEditor.log for TRANSFORM, GR2 and IMGUI
   records. If a crash occurs, archive all *.log BEFORE restarting.
6. Restart editor; confirm old session records are gone and new session
   starts with SESSION BEGIN. Test long-session rotation with optional
   AmphyEditorDiagnosticsTest (see W9_EDITOR_DIAGNOSTICS.md).

~~~powershell
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
Compress-Archive -Path 'D:\ymir work\logs\*.log' -DestinationPath "$env:USERPROFILE\Desktop\WorldEditor-Crash-$Stamp.zip"
~~~

## Verification
Nine transform anchors across six files were checked against reconstructed
repository sources with the diagnostics edits for LF, CRLF and mixed line
endings; reapplication and diagnostics reinstallation were identical.
The prior diagnostics header plus the one-token CRT fix matches the new
header byte-for-byte in the repository. This is not a native Windows build
or runtime acceptance test; the local checkout can differ.
