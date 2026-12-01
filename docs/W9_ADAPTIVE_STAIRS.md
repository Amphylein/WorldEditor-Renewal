# W9 — Adaptive stair traversal (experimental)

The existing detailed stair profile is retained (35 cm ascent, 30 cm
descent). This opt-in controller fallback extends the per-substep reach
only when actual nearby Ground collision rays find a sequence of
approximately horizontal treads with consistent signed height changes.
At least two matching transitions are needed, forward or across the
current tread, plus lateral samples. First version: rises 12–85 cm,
sample spacing 8 cm, tread spacing 16–168 cm, near the capsule; not
arbitrary stair recognition. Real capsule sweeps/overlap checks remain
required. Descending capsule edge support and stationary edge support
are retained with bounded landing heights.

This is NOT a collision generator change, a ramp replacement, or a
persistent stair label. Existing meshes/map packages are unchanged. The
active sidecar must contain real upward walkable tread surfaces; if
exported collision omits them, recognition will fail. Curves, winding,
very narrow/irregular stairs and crowded multilevel layouts need
individual validation. Geometry-only matching can misclassify repeated
step-shaped obstacles; keep the feature experimental until accepted.

Shared PlayerCharacterProfile defaults unchanged. Editor opt-in only,
requires CMake option and AMPHY_EDITOR_ADAPTIVE_STAIRS=1 in launching
PowerShell. With the variable absent or 0, the existing detailed profile
is retained when AMPHY_EDITOR_DETAILED_STAIRS=1. No EXE rebuild.

## Install on the existing isolated live physics checkout
Close all editor processes before replacing any DLL. Use VS 2026 x64
build tooling. Preserve the accepted live and standard DLLs.

~~~powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }
node .\tools\install-adaptive-stairs.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Adaptive stairs patch failed' }

$env:AMPHY_EDITOR_DETAILED_STAIRS = "1"
$env:AMPHY_EDITOR_ADAPTIVE_STAIRS = "1"
cmake -S native -B build-adaptive-stairs -A x64 -G "Visual Studio 18 2026" "-DM2PHYSICS_ROOT=$AC" -DAMPHY_EDITOR_LIVE_INSTANCES=ON -DAMPHY_EDITOR_ADAPTIVE_STAIRS=ON
if ($LASTEXITCODE -ne 0) { throw 'Configure failed' }
cmake --build build-adaptive-stairs --config Release --target AmphyEditorPhysicsBridge AmphyEditorAdaptiveStairTest AmphyEditorGroundControllerTest AmphyEditorPhysicsSmoke AmphyEditorLiveInstanceTest AmphyEditorLiveBridgeTest AmphyEditorLiveIndexTest --parallel
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
ctest --test-dir build-adaptive-stairs -C Release -R "^(EditorAdaptiveStairs|EditorGroundController|EditorPhysicsLivePlacement|EditorLiveInstances|EditorLiveBridge|EditorLiveIndex)$" --output-on-failure --no-tests=error
if ($LASTEXITCODE -ne 0) { throw 'Regression failed; do not deploy' }

$Tools = "D:\ymir work\tools"
$Live = Join-Path $Tools "amphy-editor-physics-live.dll"
$Backup = "$Live.before-adaptive-$(Get-Date -Format yyyyMMdd-HHmmss).bak"
Copy-Item -LiteralPath $Live -Destination $Backup -ErrorAction Stop
Copy-Item -LiteralPath "$Repo\build-adaptive-stairs\Release\amphy-editor-physics.dll" -Destination $Live -Force -ErrorAction Stop
$env:AMPHY_EDITOR_MULTIVIEWPORT = "0"
Start-Process -FilePath "D:\ymir work\WorldEditor_W9_PreviewFix_x64.exe" -WorkingDirectory "D:\ymir work"
~~~

The old original tools/amphy-editor-physics.dll and all assets remain
unchanged. To disable the experiment, exit editor, set the adaptive
environment variable to 0 and restart. For binary rollback, close the
editor and copy the saved $Backup to $Live.

## Verification
Source anchors/repeat application verified against the reconstructed
earlier staged patches in LF/CRLF/mixed line endings. New actual Jolt
regression fixture includes 50/70/85 cm flights, mirrored directions,
200/450 cm/s, ascents/descents independently, idle support, isolated
70 cm obstacle and drop, low ceiling, and unchanged ordinary profile.
Windows compilation and actual Jolt execution remain pending; no claim
the imported Stormwind Jail staircase is already traversable. If native
tests pass but dungeon stairs still block, inspect the active
stormwindjail.metin2.amphycol and playtest coordinates at the blocked
stair, rather than globally increasing the step height.
