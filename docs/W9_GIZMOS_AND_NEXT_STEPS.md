# W9 next milestone — accepted baseline and transform gizmos

## 1. Baseline
The user confirmed the signed height fix works. The immutable reference for
the last accepted source is f3678276d2d03f1d494bd162541b401d4ef83e4c,
also reachable as baseline/w9-height-accepted. This is a source checkpoint,
not a verified release tag. Keep the actual working Windows EXE and DLL,
including the current detailed stair contact fix. The local backup helper
copies the deployed editor and essential tools into a new desktop directory,
verifies each SHA-256, records local repository heads and never edits assets
or maps. It is not a full SDK/source/asset backup; user retains local staged
source and original runtime.

## 2. First transform gizmos
- Move: projected X/Y/Z world axes (renderer coordinate system); a selected
  object or group can be moved by dragging a visible axis.
- Rotate: projected yaw/pitch/roll rings for one selected object, following
  the original D3DX Euler composition. Angle changes are integral degrees,
  consistent with the AreaData loader. The existing numeric multi-object
  rotation remains available. Group-pivot and arbitrary world/local
  quaternion rotations are not implemented.
- Optional independent translation/angle grid. Actual model remains
  unchanged during the drag: the overlay shows the intended move/angle.
  Releasing commits one existing undo transaction; Escape/focus loss,
  stale selection, map generation, or camera change cancels preview.
- No cross-sector movement through the gizmo until safe rehoming exists.
  The same-area check uses the renderer Y sign and 25600 cm map sectors.
- Reuses existing height-bias fix and signed-height mutators. Jolt is
  invalidated as before; reprepare after edits. No DLL/asset changes.
- Scale is intentionally not exposed yet. It requires compatible render,
  map serialization, collision compilation and client/server runtime.
- Native GUI acceptance pending. Pure math header/test blobs were verified
  against locally compiled GCC C++20 with -Wall -Wextra -Werror -pedantic
  -fsanitize=undefined and -DNDEBUG; all assertions passed. Installer
  anchors were simulated with LF/CRLF/mixed line endings on the exact
  earlier generated blocks, including repeat application.

## Install on accepted f367827 staged checkout
Close the editor. VS 2026 x64 Developer PowerShell:

~~~powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }

powershell -ExecutionPolicy Bypass -File .\tools\backup-w9-baseline.ps1 -AC "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Baseline backup failed' }

node .\tools\install-transform-gizmo.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Gizmo patch failed' }

$Client = Join-Path $AC 'metin2_client\Srcs\Client'
msbuild (Join-Path $Client 'WorldEditor\WorldEditor.vcxproj') /m /t:Build /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/"
if ($LASTEXITCODE -ne 0) { throw 'Editor build failed' }

$Bin = Join-Path $Client 'bin\WorldEditor\x64\Debug'
Copy-Item "$Bin\WorldEditor_Debug_x64.exe" "D:\ymir work\WorldEditor_W9_Gizmo_x64.exe" -Force
$env:AMPHY_EDITOR_MULTIVIEWPORT = "0"
$env:AMPHY_EDITOR_DETAILED_STAIRS = "1"
Start-Process -FilePath "D:\ymir work\WorldEditor_W9_Gizmo_x64.exe" -WorkingDirectory "D:\ymir work"
~~~

The backup helper assumes the accepted editor filename and the standard
tools layout. If the editor filename differs, pass -Editor with its actual
filename. Missing tools cause an explicit refusal rather than a partial
successful backup. No tools or DLL replacement is needed for this increment.

Optional independent math test:
~~~powershell
cmake -S native -B build-asset-tools -A x64 -G "Visual Studio 18 2026" "-DM2PHYSICS_ROOT=$AC"
cmake --build build-asset-tools --config Release --target AmphyTransformGizmoMathTest
ctest --test-dir build-asset-tools -C Release -R "^EditorTransformGizmoMath$" --output-on-failure --no-tests=error
~~~

## Acceptance
Select / move objects (disarm placement), select a castle, enable Transform
gizmo in Inspector, choose Move and drag Z down. Test X/Y within one sector,
a group selection, snap 100 cm, undo/redo and save/reopen. Choose Rotate on
one object and drag the Roll ring; check numeric Inspector and saved model.
Check that moving through an area boundary is rejected and Escape cancels.
Verify no edit when clicking panels, rotating camera or playing. Reprepare
Jolt and check collision alignment and previously accepted stairs. If a
crash occurs, copy the session logs before restarting. No verified GUI or
native Windows build is claimed here.

## Remaining sequential work
3. Live physics: current native Add copies and rebuilds the entire scene;
   moving/deleting/rotating invalidates it. Introduce stable authored object
   identity independent of CRC and vector index; validate compiler
   correspondence, then transactional per-instance Jolt updates, rollback,
   undo and save/reload verification. Do not equate asset CRC with instance ID.
4. Duplication/group/prefabs: reusable object commands, atomic insertion,
   group pivot and safe rehoming, portable prefab schema with property refs.
5. Collision editor: textured transformed GR2 + collision overlay, editable
   mesh/material/role choices and candidate validation, preserving standard.
6. Asset manager: thumbnail cache keyed by source content, categories,
   favorites, batch jobs and bounded resource use.
7. Autosave/recovery: recoverable separate snapshots and transactional
   publish, no silent writes to original map, bounded retention and tests
   for interrupted saves. Existing per-file save is not whole-map atomic.
These items are open; do not mark as shipped before implementation and
acceptance. This milestone deliberately does not alter working physics.
