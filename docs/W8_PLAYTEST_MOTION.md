# W8 Playtest motion and stair follow-up

Experimental source candidate, apply after W9 asset workspace. Only the
isolated AC_work-editor-test checkout is modified. No production client/server
or map file changes. The ABI of the editor bridge is unchanged.

## Changes

- Monotonic high-resolution frame clock, fixed 60 Hz simulation and interpolation
  of completed ticks for the character/capsule/camera. The displayed pose is
  intentionally at most one physics tick behind. No physics extrapolation.
- Main-window foreground gating rather than exact view HWND focus. Active UI
  controls/text entry still pause movement; a reason is displayed.
- Ground support uses capsule cast fraction/center, not the surface contact
  point. Select upward-facing contacts before collector early-out; ignore
  separating/tangent zero-fraction contacts for movement queries.
- Step state is per substep; bounded step attempts also negotiate walkable
  blocker slopes. Vertical clearance and landing overlap checks are retained.
  No increase in profile step/drop limits, no gravity, no collision bypass.
- Existing native ground-controller regression suite registered with CTest,
  plus new bidirectional synthetic stair flights and separate mesh slope/
  terrain seam cases. Real pavillon collision must still be inspected if
  blocked. Motion diagnostics throttled to one line per 0.75 seconds.

## Install / test (VS x64 Developer PowerShell)

```powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }
node tools/install-playtest-motion.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Patch failed' }
cmake -S native -B build-asset-tools -A x64 -G "Visual Studio 18 2026" "-DM2PHYSICS_ROOT=$AC"
if ($LASTEXITCODE -ne 0) { throw 'CMake failed' }
cmake --build build-asset-tools --config Release --target AmphyEditorPhysicsBridge AmphyEditorPhysicsSmoke AmphyEditorGroundControllerTest --parallel
if ($LASTEXITCODE -ne 0) { throw 'Native build failed' }
ctest --test-dir build-asset-tools -C Release -R "EditorGroundController|EditorPhysicsLivePlacement" --output-on-failure
if ($LASTEXITCODE -ne 0) { throw 'Native tests failed; keep old DLL' }
$Client = Join-Path $AC 'metin2_client\Srcs\Client'
msbuild (Join-Path $Client 'WorldEditor\WorldEditor.vcxproj') /m /t:Build /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/"
if ($LASTEXITCODE -ne 0) { throw 'Editor build failed' }
```

With the editor closed, back up D:/ymir work/tools/amphy-editor-physics.dll
and copy build-asset-tools/Release/amphy-editor-physics.dll in its place.
Keep old editor executable and copy the new Debug x64 build to a separate
test executable beside it. Launch from the existing map working directory.
No map compiler, SpeedTree, or asset regeneration required.

## Acceptance

Test capsule first (eliminates GR2 animation), then character, on flat terrain,
slow/fast movement and diagonals, both stair directions, terrain transitions,
and genuine wall blocking. Test focus after clicking speed controls and after
moving an external asset window. Compare at different frame rates.
If a blocked position remains, record grounded/blocked/step/slide/drop rejected
flags and syserr Playtest motion lines plus the model's AMPHYCOL/MDATR.
The current controller still rejects drops outside its bounded support policy.

24 exact anchors across 7 source files simulated on LF/CRLF/mixed with prior
docking and asset-workspace changes; repeated application identical.
Jolt v5.6.0 collector interface reviewed. Native tests added but not executed
here; MSVC compile and actual pavillon/second-monitor runtime acceptance pending.
