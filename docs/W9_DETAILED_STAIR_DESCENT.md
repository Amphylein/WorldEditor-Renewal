# Detailed stair descent follow-up

After enabling the 35 cm detailed profile, user confirmed ascent succeeds but
descent is blocked. Exact asset centerline analysis: consecutive regular
tread rises about 29 cm; each is within existing 30 cm down limit (38 cm
including snap). Increasing max drop is not justified by this measurement.

Candidate source cause: a capsule can catch a convex edge of the upper tread.
For radius 35 and rise 29 cm, the separation normal may be below the 48-degree
slope threshold while the capsule still cannot safely settle on the lower
tread. The previous collector filters the separation normal before validating
the actual triangle face. This is a plausible cause, not a confirmed native
trace of the user's stuck frame.

The opt-in detailed profile enables a downward support fallback only after
regular checks fail. It accepts a steep positive separation normal from an
upward, front-facing geometric face on the lower hemisphere, rejects initial
overlap, and requires a real lower floor within the original drop envelope.
Vertical skin clearance is based on the actual contact normal; the final
position must not rise, overlap blockers or sweep through them. Also handles
idle ticks on a valid edge. The existing regular step-up path, geometry,
max step up/down, snap, slope, radius and default profile remain unchanged.
Shared source changes are restricted to the isolated editor-test checkout.
No production client/server updates.

## Installation after 66c029b and ground support v2
```powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }
node tools/fix-detailed-stair-descent.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Patch failed' }
cmake --build build-asset-tools --config Release --target AmphyEditorStairReplay AmphyEditorPhysicsBridge AmphyEditorPhysicsSmoke AmphyEditorGroundControllerTest --parallel
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
ctest --test-dir build-asset-tools -C Release -R "^(EditorGroundController|EditorPhysicsLivePlacement)$" --output-on-failure --no-tests=error
if ($LASTEXITCODE -ne 0) { throw 'Standard regression failed' }
$Stair = @(Get-ChildItem "D:\ymir work" -Recurse -File -Filter "ob-12-03stair.experimental.amphycol")
if ($Stair.Count -ne 1) { throw 'Select exact stair asset manually' }
& "$Repo\build-asset-tools\Release\amphy-editor-stair-replay.exe" "$($Stair[0].FullName)"
if ($LASTEXITCODE -ne 0) { throw 'Replay failed; retain old DLL' }
```

The replay independently spawns at top to test descent, even if ascent fails.
It also tests real walls and rejects a 100 cm drop using the detailed profile.
Standard baseline BLOCKED is not a failure of the detailed profile.
All four detailed runs must report ASCENT PASS DESCENT PASS. Build and
native tests not run here. Initial 11 installer anchors simulated for LF,
CRLF and mixed line endings with previous motion/drift/support patches;
repeat application identical. Actual asset read-only measurements verified.
If native tests pass, close editor, back up and replace only the existing
amphy-editor-physics.dll. Restart with AMPHY_EDITOR_DETAILED_STAIRS=1;
console should show detailed descent on. No editor EXE or asset rebuild.
