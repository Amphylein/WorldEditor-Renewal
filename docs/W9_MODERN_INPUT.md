# W9 — Modern input and object editing follow-up

Applies after W9 diagnostics and object transforms (35e34f0) on
feature/amphy-world-editor. Do not rerun earlier patch stages over this one.
Keep the currently working Jolt DLL, generator and assets.

## Changes
- Hidden legacy object page no longer changes ImGui's armed placement
  cursor. Modern object commands directly enter the object mode and
  synchronize the retained legacy tab state without showing its panel.
- Separate mouse gesture ownership between ImGui and the scene. The
  ImGui backend no longer acquires/releases capture for viewport-owned
  mouse presses. UI gestures remain owned until release even outside
  the panel. Focus/capture loss cancels incomplete gestures safely.
  Pending UI focus protects early keyboard messages from scene shortcuts.
- Continue the existing frame pump while the modern editor is visible,
  unlocked and initialized, even without additional MFC idle messages.
  Retain approximately 60 Hz throttle, including early-return frames.
- Detached platform windows disabled by default (explicit opt-in
  AMPHY_EDITOR_MULTIVIEWPORT=1). Docking remains enabled.
- Compile/start request ends active editing/drag. Successful prepared
  builds defer spawn while mouse capture is owned instead of silently
  dropping the start. Log the request, wait, start, and rejection.
- In modern object mode: LMB places an armed asset using the existing
  Jolt/legacy placement backend; without an armed asset, LMB selects
  an existing object or starts a marquee in empty space. Drag a selected
  object to move the group on the terrain plane. Shift+drag forces a
  screen-space marquee even over an object; Ctrl+click adds selection.
  RMB orbits, MMB pans, wheel zooms; Esc disarms or clears selection,
  Delete uses the existing delete/undo path. Existing terrain and
  specialist editors retain their legacy interactions.
- Screen marquee selects projected authored object origins in the nine
  loaded sectors. It does not test occlusion or full mesh bounds.
  Single click uses the existing ray picker (central sector first,
  then neighbors), with projected-origin fallback for unsupported
  objects. Not a nearest-hit or per-triangle selection overhaul.
- Use the actual view projection/client size when picking. Guard stale
  selection indices and null instances. Show armed CRC and selected
  count across loaded sectors; catalogue preview may remain highlighted
  after disarming. Inspector transforms remain explicit Apply operations.
- Existing object move/rotate/delete methods and undo are reused;
  cross-sector rehoming, gizmos and full GR2 scale are not introduced.
  Reprepare Jolt after edits to existing geometry.

## Incremental installation
Close all editor instances. Visual Studio 2026 x64 Developer PowerShell:

~~~powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }
node .\tools\install-modern-input.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Modern input patch failed' }

$Client = Join-Path $AC 'metin2_client\Srcs\Client'
msbuild (Join-Path $Client 'WorldEditor\WorldEditor.vcxproj') /m /t:Build /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/"
if ($LASTEXITCODE -ne 0) { throw 'Editor build failed' }

$Bin = Join-Path $Client 'bin\WorldEditor\x64\Debug'
Copy-Item "$Bin\WorldEditor_Debug_x64.exe" "D:\ymir work\WorldEditor_W9_Input_x64.exe" -Force
$env:AMPHY_EDITOR_MULTIVIEWPORT = "0"
$env:AMPHY_EDITOR_DETAILED_STAIRS = "1"
Start-Process -FilePath "D:\ymir work\WorldEditor_W9_Input_x64.exe" -WorkingDirectory "D:\ymir work"
~~~

The installer creates source backups and a restore manifest. No physics
DLL, converter, map compiler, sidecar or asset replacement is required.

## Acceptance checks
1. Open a test map; click buttons, checkbox, and type into transform
   fields without moving the mouse. Apply placement and verify values
   persist. Log input ownership should be imgui.
2. Select an asset, prepare Jolt if needed, LMB place on valid ground.
   RMB drag rotates camera without inserting or deleting objects.
3. Esc or Select / move objects disarms placement. Single-click a placed
   GR2, drag it, set Z/rotation in Inspector and Apply. Test Undo/Redo.
4. Drag a marquee from empty space or Shift+drag over a building.
   Drag selected group, rotate, delete and undo. Use a disposable map.
   Test adjacent loaded sectors; avoid moving objects across sector
   boundaries until the existing sector storage behavior is validated.
5. Compile & start Jolt playtest after choosing an asset. Verify
   continuous build polling and capsule checkbox state. Confirm stair
   ascent/descent still works with the unchanged physics DLL.
6. Verify dragging in UI never places/moves geometry. Alt-tab during
   a drag and verify no stuck mouse gesture. Test F12 legacy fallback.
7. Save/reload, reprepare Jolt, and verify visual/physics alignment.
8. If an issue remains, archive D:\ymir work\logs\*.log BEFORE restarting;
   inspect INPUT, COMMAND, TRANSFORM and PLAYTEST entries.

## Verification status
Source anchors validated against reconstructed staged repository sources
for LF, CRLF and mixed line endings, including repeat application. Native
Windows compilation and real ImGui/MFC event/viewport acceptance are still
pending. The legacy cursor reset and idle pump limitations are confirmed
in source; the user's actual checkbox reset has not been reproduced under
Windows here. No claim that all input or crash bugs are resolved.
