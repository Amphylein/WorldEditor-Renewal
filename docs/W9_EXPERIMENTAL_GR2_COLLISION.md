# Experimental GR2 collision generation (opt-in)

The confirmed pose-aligned pavilion standard must be preserved. This change
does not modify the GroundCharacterController, MDATR conversion or the current
sidecar unless the user explicitly applies a candidate. The checkbox selects
generation and preview mode, not a global map-wide physics override.

## Workflow
1. Click a Building asset. Check Experimental: exact GR2 mesh.
2. Generate experimental GR2 collision. Writes same-stem
   .experimental.amphycol independently of the active .amphycol.
3. Preview experimental collision (the existing interactive collision viewer).
4. Apply experimental collision and confirm. If an active standard exists,
   save an independent byte-for-byte .standard.amphycol copy on first switch.
   The compiler and live placement continue using .amphycol.
5. Save and prepare Jolt scene again (or Compile & start Jolt playtest).
6. Uncheck Experimental and Restore standard collision to return to the
   saved version, then prepare again. With no original standard file there is
   no standard to restore; use only a test asset in this case.
The editor invalidates the snapshot and reloads the cursor on completed
switch. Existing authored object data and the GR2 are not modified.
Switches refuse unexpected external changes. Keep an independent asset backup
and use one editor instance. Do not edit sidecars concurrently. Candidate
generation refuses overwrite; archive a candidate manually before regenerating
after model changes. No persistent per-map or per-instance selection yet;
the active sidecar is shared by every map referencing the asset.

## Native geometry
Uses the same Granny position format, source skeleton, default pose,
rigid mesh binding and composite transform as the working geometry probe.
Single-model static GR2 only; rejects animated, skinned, unbound, ambiguous
multi-model or oversized assets. Limits: 250k source vertices, 100k triangles,
64 MB GR2. No convex hull, ramp substitution or simplification. Corrects
winding for reflected composite matrices, removes zero-area faces, and
preserves the rest. Ground+Blocker for upward normals within 45 degrees,
Blocker for other faces. All surviving faces, including roof and underside,
are included with their original orientation. Material opacity and decorative
mesh exclusions are not yet supported; meshes may be one-sided and tiny
steps can still affect gameplay. No claim of perfect gameplay collision.
Native codec roundtrip and Jolt shape construction are required for each
candidate. The synthetic --self-test checks transformed triangle roles,
mirroring, treads, roof and riser shape creation, not the actual pavilion.
The UI uses existing preview viewer (not textured GR2 overlay).

## Install after existing asset workspace and motion fixes
VS 2026 x64 Developer PowerShell:

```powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }
node --test tools/asset-collision.test.js tools/asset-gr2-collision.test.js
if ($LASTEXITCODE -ne 0) { throw 'Script tests failed' }
node tools/install-experimental-gr2.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Patch failed' }
cmake -S native -B build-asset-tools -A x64 -G "Visual Studio 18 2026" "-DM2PHYSICS_ROOT=$AC"
if ($LASTEXITCODE -ne 0) { throw 'CMake failed' }
cmake --build build-asset-tools --config Release --target AmphyGr2Collision --parallel
if ($LASTEXITCODE -ne 0) { throw 'Generator build failed' }
ctest --test-dir build-asset-tools -C Release -R "^EditorGr2CollisionMath$" --output-on-failure --no-tests=error
if ($LASTEXITCODE -ne 0) { throw 'Native tests failed' }
$Client = Join-Path $AC 'metin2_client\Srcs\Client'
msbuild (Join-Path $Client 'WorldEditor\WorldEditor.vcxproj') /m /t:Build /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/"
if ($LASTEXITCODE -ne 0) { throw 'Editor build failed' }
```

With editor closed, back up tools/asset-collision.js, then copy updated
script and build-asset-tools/Release/amphy-gr2-collision.exe to D:/ymir work/tools.
Copy new editor EXE to a separate test name. Do not replace the existing
physics DLL, converter, map compiler or standard pavilion collision.
 
## Verification
Source anchors checked against existing workspace header and repository scene
anchors for LF, CRLF and mixed line endings; actual Windows staged checkout
may differ. Node filesystem tests added with mocked native tools; native
build and test execution pending. Actual pavilion stair/roof geometry,
Jolt walkability, and UI switching must be accepted in the editor before
using on production maps. No global client/server changes.
