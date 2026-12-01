# Detailed stair traversal — opt-in editor profile

The supplied ob-12-03stair.experimental.amphycol was parsed and its SHA-256
payload hash verified. It contains 112 triangles (56 Ground+Blocker,
56 Blocker), 216 vertices and an identity instance. Central tread rises
are about 28.9–29.5 cm, runs about 39.6–39.8 cm. Original MDATR contains
eight height triangles, including two ramp surfaces, and two collision
planes. Default player step-up 25 cm is below the actual rise. The 70 cm
capsule diameter also spans more than one tread. No change to generator,
sidecars, shared controller or production player profile in this increment.

The editor DLL has a separate opt-in profile, selected when a scene opens:
AMPHY_EDITOR_DETAILED_STAIRS=1 sets maxStepUpCm to 35 cm. All other
parameters are identical (including 30 cm maxStepDown and 8 cm snap).
Absent variable retains default behavior. This is a candidate correction
for a measured limit mismatch, not proof that all exact stair mesh contacts
are resolved. It applies to every asset in that editor session, not only
the experimental collision. Restart with variable removed for standard.
The DLL logs the selected profile on playtest start.

## Build and gate
Developer PowerShell:

```powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }
cmake -S native -B build-asset-tools -A x64 -G "Visual Studio 18 2026" "-DM2PHYSICS_ROOT=$AC"
if ($LASTEXITCODE -ne 0) { throw 'CMake failed' }
cmake --build build-asset-tools --config Release --target AmphyEditorStairReplay AmphyEditorPhysicsBridge AmphyEditorPhysicsSmoke AmphyEditorGroundControllerTest --parallel
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
ctest --test-dir build-asset-tools -C Release -R "^(EditorGroundController|EditorPhysicsLivePlacement)$" --output-on-failure --no-tests=error
if ($LASTEXITCODE -ne 0) { throw 'Standard regression failed' }
$Stair = @(Get-ChildItem "D:\ymir work" -Recurse -File -Filter "ob-12-03stair.experimental.amphycol")
if ($Stair.Count -ne 1) { throw 'Select the exact experimental stair sidecar manually' }
& "$Repo\build-asset-tools\Release\amphy-editor-stair-replay.exe" "$($Stair[0].FullName)"
if ($LASTEXITCODE -ne 0) { throw 'Detailed stair replay failed; do not deploy' }
```

Replay is read-only. Uses the actual asset, adds a flat terrain floor at
Z=16383.5, starts at local Y=-1000, ascends both flights to +700 and
descends to -1000. Checks floor height at top and bottom; runs the 25 cm
baseline once and 35 cm at 200/450 cm/s in both original and Y-reflected
bases. On repeated failure prints exact local position, feet height and
controller flags. This isolates geometry from map transforms, editor input,
and animation; it is not a full map acceptance test.

Only after passing, close editor, back up D:/ymir work/tools/amphy-editor-physics.dll
and replace with new build. No editor EXE build or asset regeneration.
Set env var to 1 before launching existing WorldEditor_Experimental_x64.exe
from D:/ymir work. Confirm log "step up 35.0 cm".
To restore normal profile remove env var and restart. Original DLL backup
also remains available. Re-test aligned pavilion and normal wall blocking.

Verification: binary measurement completed here; native MSVC/Jolt replay
and runtime acceptance not executed here. If replay fails, retain previous
DLL and collect output; next investigation is capsule edge contacts and
step negotiation, not a further blind increase of allowed step heights.
