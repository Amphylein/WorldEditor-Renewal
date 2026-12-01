# W8 Ground drift and AMPHYCOL Builder / Test Lab

Apply after install-playtest-motion.js (d06b279) to the existing isolated
AC_work-editor-test checkout. The user's existing asset workspace is retained.

## Ground drift

Initial capsule contacts (fraction zero) cannot be interpreted as measured
floor height. The support helper now re-anchors these cases to a downward
ray under the lower sphere, without adding skin repeatedly. A second
center-foot ray checks plausible support within the step/edge allowance.
This is a candidate fix for floating/height drift, not a confirmed diagnosis
of the supplied pavilion. The original ground-controller slope and drop limits
remain. The new native regression checks 3600 idle/short-movement ticks on an
elevated floor. Use "Show physics capsule" to distinguish physics position
from GR2 mesh/animation offset. No new gravity or falling mode.

## Temporary test lab

Open a Jolt map and wait for its current compiled scene, then open
"AMPHYCOL Builder / Test Lab" in ImGui. Add axis-aligned boxes with XYZ center,
full XYZ dimensions in centimeters and Ground, Blocker or both roles. Select
a box to edit/delete it; use cursor for the base. Stair flight creates 1..20
boxes at configurable run/rise/width and cardinal direction. Limit 128 boxes.
Add elevated platforms for additional floors. Use cursor or selected box top
to select a precise spawn, then Start collision lab playtest.

The DLL builds a separate validated AMPHYCOL scene from the current map and
temporary boxes. Only play queries use that scene. Regular map placement
and ground rays continue to use the original scene. Stop clears the temporary
physics world but retains the editable boxes until a map/geometry generation
change. Wireframe box display: green ground, orange blocker, blue both.
No GR2 creation, map save, server export, arbitrary mesh, rotation, ramp,
mouse gizmo or persistent AMPHYCOL file export in this first iteration.
The separate scene increases peak memory while active; test on small maps.

## Install / test (VS 2026 x64 Developer PowerShell)

```powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }
node tools/fix-playtest-ground-drift.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Ground patch failed' }
node tools/install-collision-lab.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Lab patch failed' }
cmake -S native -B build-asset-tools -A x64 -G "Visual Studio 18 2026" "-DM2PHYSICS_ROOT=$AC"
if ($LASTEXITCODE -ne 0) { throw 'CMake failed' }
cmake --build build-asset-tools --config Release --target AmphyEditorPhysicsBridge AmphyEditorPhysicsSmoke AmphyEditorGroundControllerTest --parallel
if ($LASTEXITCODE -ne 0) { throw 'Native build failed' }
ctest --test-dir build-asset-tools -C Release -R "EditorGroundController|EditorPhysicsLivePlacement" --output-on-failure
if ($LASTEXITCODE -ne 0) { throw 'Native tests failed; keep working DLL' }
$Client = Join-Path $AC 'metin2_client\Srcs\Client'
msbuild (Join-Path $Client 'WorldEditor\WorldEditor.vcxproj') /m /t:Build /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/"
if ($LASTEXITCODE -ne 0) { throw 'Editor build failed' }
```

With editor closed, back up D:/ymir work/tools/amphy-editor-physics.dll,
replace it with build-asset-tools/Release/amphy-editor-physics.dll, and
copy the new editor Debug x64 binary under a separate test name. No collision
asset regeneration needed. If CTest fails, retain previous binaries.

## Verification

13 installer anchors in six files were simulated with previous docking,
asset workspace and motion patches on LF, CRLF and mixed line endings.
Idempotence checked. Native smoke test covers lab-only floor, invalid
replacement, idle height and original scene restoration. Tests were added
but not executed against Jolt/MSVC here. Actual pavilion and UI acceptance
remain pending. No production client/server changes.
