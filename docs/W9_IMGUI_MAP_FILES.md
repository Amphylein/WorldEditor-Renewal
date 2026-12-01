# W9 — ImGui map file workspace, first MFC removal slice

Status: incremental source candidate; native MSVC build and GUI acceptance pending.
Base: feature/amphy-world-editor at 4888757b1e38f6edc3fecc467cac14c0b8a1c579.
Do not rerun earlier staging scripts over an updated test checkout.

## Scope

- Open Map now opens an ImGui modal with a bounded list of map directories in the
  editor working directory and manual map-folder entry. Preflight checks both
  MapProperty.txt and Setting.txt; current-map replacement requires explicit
  consent. Existing map names outside the ASCII identifier policy still need
  the retained legacy picker.
- Open and Save invoke the existing map accessor directly, not the hidden
  MFC file buttons. Open preserves camera reset, load event, legacy portal
  bookkeeping and automatic Jolt scene preparation without saving.
- Legacy .mdc collision export has its own ImGui modal, local-drive path
  validation, explicit overwrite consent, and direct backend dispatch.
  It exports saved AreaData, not the Jolt package. The backend returns void:
  the panel reports completion of dispatch, not unverified export success.
- Deferred command requests are value-owned, checked against map generation
  and refused while physics preparation is active. No raw posted pointers.
- Save As remains in legacy tools pending an actual safe map clone: existing
  SaveMap(name) writes metadata to the target but terrain/area routines use
  the current map context. Do not treat it as a verified copy.
- Other legacy file settings, native error dialogs, new-map resource dialogs,
  portal synchronization and specialist editors remain. Do not delete MFC
  resources yet. No changes to Jolt, playtest navigation, assets or map format.

## Install on the existing isolated test checkout

Close editor and debugger. In VS 2026 x64 Developer PowerShell:

~~~powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }
node --test .\tools\imgui-map-files.test.js
if ($LASTEXITCODE -ne 0) { throw 'Installer regression failed' }
node .\tools\install-imgui-map-files.js "$AC" --check
if ($LASTEXITCODE -ne 0) { throw 'Source check failed; keep working editor' }
node .\tools\install-imgui-map-files.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'File workspace staging failed' }
$Client = Join-Path $AC 'metin2_client\Srcs\Client'
msbuild (Join-Path $Client 'WorldEditor\WorldEditor.vcxproj') /m /t:Build /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/"
if ($LASTEXITCODE -ne 0) { throw 'Build failed; keep working executable' }
$Bin = Join-Path $Client 'bin\WorldEditor\x64\Debug'
Copy-Item "$Bin\WorldEditor_Debug_x64.exe" 'D:\ymir work\WorldEditor_ImGuiFiles_x64.exe' -Force
Start-Process -FilePath 'D:\ymir work\WorldEditor_ImGuiFiles_x64.exe' -WorkingDirectory 'D:\ymir work'
~~~

Retain previous EXE, physics DLL and environment settings. The installer
preflights all anchors before writing and saves SHA-256 verified originals.
To restore this stage only, with editor closed:
node .\tools\install-imgui-map-files.js "$AC" --restore "<printed backup directory>"
Restore refuses if later edits changed the installed files.

## Windows acceptance (disposable map and output)

1. Open a legacy map via ImGui; verify list, manual entry, cancel, invalid
   folder rejection, and no MFC file panel appearing. Open a Jolt map;
   verify automatic collision preparation and map switch repeated three times.
2. With a loaded map, opening another map requires explicit consent.
   Click cancel and verify current placement, map data and selection stay.
3. Edit, save, reopen and compare terrain, objects and collision manifest.
   Use both menu and workspace Save. Try Save while preparation is active.
4. Save map, export .mdc to a new file, verify M2CD header and expected
   sectors; deny then allow overwrite, try missing directory and cancel.
   Backend error log may still open a legacy modal; that is a remaining
   migration item, not an accepted UI behavior.
5. While modal is open, type and click outside it; no scene edits, camera
   movement or placement should occur. Cancel and verify viewport input.
6. Re-test Jolt playtest flight, no collision, speed, object placement,
   asset selection, undo/redo and specialist legacy fallback.
7. Test normal and DPI-scaled displays. If a failure occurs, retain the
   previous EXE and archive editor logs before restarting.

Next: replace new-map resource selection, safe Save As, navigation,
render toggles and remaining file actions; then migrate terrain and
property catalogue without legacy control state.
