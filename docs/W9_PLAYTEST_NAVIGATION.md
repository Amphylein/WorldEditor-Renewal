# W9 — Playtest navigation

Additive editor-only ABI-3 exports: AmphyEditorBridgePlaySetMode and
AmphyEditorBridgePlayStepEx. Existing walking/spawn exports keep their
original limits and behavior. No shared gameplay profile changes, no
collision files or map formats changed.

Walk (Jolt): existing character controller. Fly (collision): free 3D
movement, small capsule sweeps against all roles, stops before surfaces,
no automatic floor snap or stairs. No collision: intentional 3D free
movement without collision queries. All three are editor debug modes.
F6 switches walk/fly, F7 switches no collision/fly. Space ascends, Ctrl
or C descends in free modes. WASD/arrows, existing orbit/zoom and Escape
remain. Speed 50–5000 cm/s; Shift doubles, +/- changes by 25% (minimum
25 cm/s). No change to initial default 200 cm/s. Input normalized in
3D, high-speed walk uses 60 Hz substeps. Free movement is bounded to map
XY extent outside the lab and native finite coordinate limits.

Return to a colliding mode requires a clear capsule. Return to walking
also needs a walkable floor within 2000 cm and a clear landing sweep.
If rejected, current mode/position remains; fly clear or descend first.
New playtest always starts in Walk. With an old DLL, advanced mode
controls are disabled and the old speed cap remains during playtest.

## Install on the existing adaptive-stairs test checkout
Close the editor. Do not rerun previous patch installers.
~~~powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }
node .\tools\install-playtest-navigation.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Navigation patch failed' }

$env:AMPHY_EDITOR_DETAILED_STAIRS = "1"
$env:AMPHY_EDITOR_ADAPTIVE_STAIRS = "1"
cmake -S native -B build-adaptive-stairs -A x64 -G "Visual Studio 18 2026" "-DM2PHYSICS_ROOT=$AC" -DAMPHY_EDITOR_LIVE_INSTANCES=ON -DAMPHY_EDITOR_ADAPTIVE_STAIRS=ON
if ($LASTEXITCODE -ne 0) { throw 'Configure failed' }
cmake --build build-adaptive-stairs --config Release --target AmphyEditorPhysicsBridge AmphyEditorPlayNavigationTest AmphyEditorPhysicsSmoke AmphyEditorGroundControllerTest AmphyEditorLiveInstanceTest AmphyEditorLiveBridgeTest AmphyEditorLiveIndexTest --parallel
if ($LASTEXITCODE -ne 0) { throw 'Native build failed' }
ctest --test-dir build-adaptive-stairs -C Release -R "^(EditorPlayNavigation|EditorGroundController|EditorPhysicsLivePlacement|EditorLiveInstances|EditorLiveBridge|EditorLiveIndex)$" --output-on-failure --no-tests=error
if ($LASTEXITCODE -ne 0) { throw 'Navigation or existing physics regression failed' }
~~~
The known EditorAdaptiveStairs failure is NOT fixed by this change.
It remains a separate tracked acceptance failure; the user reported
working dungeon playtest but 50/70 cm descent and 85 cm ascent/descent
regressions. Keep adaptive stairs experimental; repeated decor/ledges
still require testing.

~~~powershell
$Client = Join-Path $AC 'metin2_client\Srcs\Client'
$VsWhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
$MSBuild = & $VsWhere -latest -products '*' -requires Microsoft.Component.MSBuild -find 'MSBuild\Current\Bin\amd64\MSBuild.exe' | Select-Object -First 1
if (!$MSBuild -or !(Test-Path $MSBuild)) { throw 'MSBuild not found' }
& $MSBuild (Join-Path $Client 'WorldEditor\WorldEditor.vcxproj') /m /t:Build /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/"
if ($LASTEXITCODE -ne 0) { throw 'Editor build failed' }

$Live = "D:\ymir work\tools\amphy-editor-physics-live.dll"
$Backup = "$Live.before-navigation-$(Get-Date -Format yyyyMMdd-HHmmss).bak"
Copy-Item -LiteralPath $Live -Destination $Backup -ErrorAction Stop
Copy-Item -LiteralPath "$Repo\build-adaptive-stairs\Release\amphy-editor-physics.dll" -Destination $Live -Force -ErrorAction Stop
$Bin = Join-Path $Client 'bin\WorldEditor\x64\Debug'
Copy-Item "$Bin\WorldEditor_Debug_x64.exe" "D:\ymir work\WorldEditor_W9_Navigation_x64.exe" -Force -ErrorAction Stop
$env:AMPHY_EDITOR_MULTIVIEWPORT = "0"
Start-Process -FilePath "D:\ymir work\WorldEditor_W9_Navigation_x64.exe" -WorkingDirectory "D:\ymir work"
~~~

Verify wall/ceiling stop in Fly, intentional pass-through in No collision,
blocked re-entry inside geometry, valid landing, maximum speed, walk and
existing stair behavior. The installer anchors were checked against
reconstructed predecessor source with LF/CRLF/mixed endings and repeated
application. Native Windows compilation and Jolt execution remain pending;
no claim of passing navigation tests yet. Roll back by closing the editor,
restoring the saved live DLL and launching the previous PreviewFix EXE.
