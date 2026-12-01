# W9.7 — Experimental incremental live physics

## Accepted baseline
The user confirmed the Move/Rotate gizmo build works. Source checkpoint:
baseline/w9-gizmo-accepted at ad7aaeafbccad0575ea1bcfa770e7c1db24f615e.
Retain that EXE, the previously working tools/amphy-editor-physics.dll,
the old compiler script and all existing collision assets. This milestone
does not change stair controller code, the GR2 collision generator, or
the serialized AMPHYCOL/client/server format.

## Implemented
- Experimental isolated AC_work overlay adds per-instance static body
  tracking to the common RuntimePhysicsFacade. Same-cell replacements
  stage new bodies before removing old ones. Rejected batches keep the
  prior geometry; an unexpected commit failure disables the world.
  Insertions build only the new instance's bodies; cached geometry can be
  reused. Existing bodies/world are not rebuilt in the experimental path.
- The new compiler script writes an optional editor-only map.instances
  index tied to scene hash and verified saved-map input fingerprint.
  No changes to native map compiler plan or game package format. The index
  is checked against actual scene IDs/assets/cells. It is local metadata,
  not a security signature. IDs remain stable within one verified session,
  but are not persistent authored object UUIDs. Matching uses CRC, cell,
  old pose, and a narrow float tolerance; ambiguous exact overlaps fail
  closed. Newly added objects pass their CRC to the optional tracked Add
  export. Untracked old Add disables matching.
- Editor gizmo release, numeric selected-object Apply and Delete update
  the indexed in-memory scene. On mismatch/error, the prior normal visual
  edit is retained and the stale physics snapshot is discarded. The user
  can save/reprepare to restore a consistent scene. No silent wrong-body
  updates. Group edits are one native transaction.
- Inspector shows Live collision readiness and Play current scene (no
  compile). Normal Save and prepare and Compile & start remain available.
  Direct play is of the current in-memory scene, not a durable map export.
- Additive ABI exports preserve compatibility with old DLLs/packages.
  CMake AMPHY_EDITOR_LIVE_INSTANCES is OFF by default; enable explicitly
  after applying the backend installer. Compatibility build retains the
  previous whole-world Add path.
- The new EXE prefers tools/amphy-editor-physics-live.dll and
  tools/compile-map-live.js, with old filenames as fallback. No need to
  replace accepted DLL/script. Separate build directory suggested.

## Not covered yet
Free viewport drag, Undo/Redo, terrain editing, collision-sidecar changes,
cross-sector rehoming and unsupported/unmatched objects invalidate the
snapshot as before. The collision wireframe snapshot is not live-updated;
reload the debug overlay after recompilation. Full map package and
server_attr still require save/compile. Persistent object IDs and undo
journal reconciliation are the next dependency for grouping/prefabs.
The backend replaces only affected bodies, but still copies instance and
body-list metadata for validation/transaction. No measured performance
claim or native Windows acceptance is made.

## Install on accepted gizmo checkout (VS 2026 x64 Developer PowerShell)
Close all editors. First patch the isolated shared library and build tests
in a separate folder. Do not copy any DLL before the native tests pass.

~~~powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }
node .\tools\install-live-instance-backend.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Backend patch failed' }

$env:AMPHY_EDITOR_DETAILED_STAIRS = "1"
cmake -S native -B build-live-physics -A x64 -G "Visual Studio 18 2026" "-DM2PHYSICS_ROOT=$AC" -DAMPHY_EDITOR_LIVE_INSTANCES=ON
if ($LASTEXITCODE -ne 0) { throw 'Configure failed' }
cmake --build build-live-physics --config Release --target AmphyEditorPhysicsBridge AmphyEditorPhysicsSmoke AmphyEditorGroundControllerTest AmphyEditorLiveInstanceTest AmphyEditorLiveIndexTest AmphyEditorLiveBridgeTest AmphyTransformGizmoMathTest --parallel
if ($LASTEXITCODE -ne 0) { throw 'Native build failed' }
ctest --test-dir build-live-physics -C Release -R "^(EditorLiveInstances|EditorLiveIndex|EditorLiveBridge|EditorGroundController|EditorPhysicsLivePlacement|EditorTransformGizmoMath)$" --output-on-failure --no-tests=error
if ($LASTEXITCODE -ne 0) { throw 'Regression failed' }
~~~

Then patch/build the editor. Do not rerun earlier installers over later ones.

~~~powershell
node .\tools\install-live-physics-ui.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Live UI patch failed' }
$Client = Join-Path $AC 'metin2_client\Srcs\Client'
msbuild (Join-Path $Client 'WorldEditor\WorldEditor.vcxproj') /m /t:Build /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/"
if ($LASTEXITCODE -ne 0) { throw 'Editor build failed' }

$Tools = "D:\ymir work\tools"
foreach ($File in @("compile-map.js","map-compile-core.js","map-input-fingerprint.js","amphy-editor-map-compile.exe","amphy-editor-physics.dll")) {
    if (!(Test-Path -LiteralPath (Join-Path $Tools $File))) { throw "Missing runtime dependency: $File" }
}
Copy-Item "$Repo\build-live-physics\Release\amphy-editor-physics.dll" "$Tools\amphy-editor-physics-live.dll" -Force
Copy-Item "$Repo\tools\compile-map.js" "$Tools\compile-map-live.js" -Force
$Bin = Join-Path $Client 'bin\WorldEditor\x64\Debug'
Copy-Item "$Bin\WorldEditor_Debug_x64.exe" "D:\ymir work\WorldEditor_W9_Live_x64.exe" -Force
$env:AMPHY_EDITOR_MULTIVIEWPORT = "0"
$env:AMPHY_EDITOR_DETAILED_STAIRS = "1"
Start-Process -FilePath "D:\ymir work\WorldEditor_W9_Live_x64.exe" -WorkingDirectory "D:\ymir work"
~~~

The accepted W9 Gizmo EXE still uses the original tools names. In the new
EXE, if live tools are not present, the old path is used. Installer source
backup manifests are created as in previous milestones.

## Acceptance
1. Open a disposable Jolt map and Save and prepare Jolt scene once. Check
   Inspector Live collision ready. This requires new compiler + new DLL.
2. Select a building, drag its Z gizmo, release. Status should report
   Move + live collision applied. Rotate, use numeric Apply, insert and
   delete one object. No separate map compile between these operations.
3. Play current scene (no compile), check collision at the changed heights
   and positions, and try existing stair geometry. Stop playtest.
4. Two copies of the same building: edit one, the other must remain
   unchanged. Deliberately coincident copies must reject live matching and
   require reprepare. Undo/redo must invalidate rather than leave stale
   colliders. Save/compile after final edits; reload and verify persistence.
5. Check WorldEditor.log LIVEPHYSICS entries. Archive logs before restart
   on failure. Use the accepted Gizmo EXE if the new version is unstable.

## Verification status
Portable index test compiled with GCC C++20, -Wall -Wextra -Werror
-pedantic -fsanitize=undefined -DNDEBUG, verified exact repository blob
hashes, and passed. Backend and UI patch anchors/reapplication checked on
reconstructed predecessor source blocks including LF/CRLF/mixed endings.
Native Jolt test verifies changed instance, unchanged body IDs/world,
insert/remove/reload, invalid batches. DLL test exercises verified index,
tracked insertion, ambiguous coincident objects, and old-package fallback.
Both real Jolt tests and the Windows editor build remain pending locally.
No release tag; this is the next testable increment of step 3. Steps 4–7
(duplicate/group/prefabs, collision editor, asset manager, autosave) remain
open.
