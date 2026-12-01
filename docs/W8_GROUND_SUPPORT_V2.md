# W8 ground support v2: investigation and acceptance

User repro: on the pavilion both GR2 and displayed physics capsule hover;
Grounded=yes, Blocked=no, center Z=16575.2 cm, calculated feet Z=16484.7 cm.
The actual model and collision data were not supplied, so the exact cause
cannot be established from the screenshot.

## Source findings

- GroundCharacterController uses custom shape queries, not JPH::CharacterVirtual.
  It is ground-constrained and has no vertical gravity/fall state.
- Jolt ShapeCastResult contact normal is the separating normal, not necessarily
  the geometric face normal. Fraction zero may represent initial overlap.
  Previous support filtering used the separating normal alone; the previous
  center ray tolerance allows about 43 cm for valid slope/step edge support.
  The new filter also checks the geometric normal, backface and contact
  location relative to the lower hemisphere at impact. This is a conservative
  change and must pass stair tests; do not disable real blocker shapes.
- The previous exact-floor branch could add the skin offset to an uncertain
  center. Flat tread hits at matching ray/contact elevation now use an
  absolute floor reference; zero-fraction center rays are rejected. Rejected
  horizontal motion rechecks support rather than preserving stale Grounded.
- Legacy MDATR collision records become Blocker, height records become Ground.
  Legacy CAttributeInstance::GetHeight evaluates the highest triangle in XY
  without an upward-face normal test; conversion preserves triangle winding.
  Hence old assets may have inconsistent winding or simplified height surfaces
  above visual stairs. Compiler reflects Y and reverses indices; Z+height bias
  is used for both model and compiler. No generic Z-offset correction justified.
- Jolt 5.6 docs: https://jrouwe.github.io/JoltPhysicsDocs/5.6.0/class_shape_cast_result.html
  and https://jrouwe.github.io/JoltPhysicsDocs/5.6.0/class_shape_cast_settings.html
  distinguish contacts and initial overlap. Upstream issue
  https://github.com/jrouwe/JoltPhysics/issues/2122 (2026-09-12) concerns similar
  edge/ground misclassification in CharacterVirtual and recommends a supporting
  plane at the lower sphere center. This is analogous, not proof of an upstream
  Jolt bug in the current custom controller.

## Install after W8 collision lab (b7d71cb)

```powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }
node tools/install-ground-support-v2.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Patch failed' }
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
replace with build-asset-tools/Release/amphy-editor-physics.dll, copy new editor
EXE under separate test name. No asset regeneration, production changes,
gravity, or bridge version change. New optional diagnostic export.

## Acceptance / distinguish asset from controller

Test flat collision-lab box, stairs both ways, platform above terrain, then
pavilion. Use Show physics capsule and Log ground diagnostics while hovering.
The active play-world ray starts at the lower sphere center and looks down
400 cm. The sweep is an independent support query from above the current
center, not a record of the actual previous controller tick. If the ray
starts in solid collision, its hit height is explicitly flagged unreliable.
Otherwise the displayed feet gap compares capsule feet (minus skin) with the
actual collision surface, NOT the visual GR2 floor. Near-zero gap with a
floating visual capsule suggests incorrect/offset asset or map geometry;
large gap on a flat surface suggests support selection or controller error.
Step edge and sloped surfaces may legitimately yield a nonzero vertical gap.
If the issue remains, collect syserr Ground probe v2 lines and the exact
pavilion GR2/MDATR/AMPHYCOL plus compiled map.amphycol and saved instance
position/rotation. Do not overwrite or regenerate original collision blindly.

## Verification

Nine anchors in seven files simulated against prior docking/asset/motion/
drift/lab patches for LF, CRLF and mixed line endings; second application
identical. Native regression cases added: high-coordinate flat floor with
vertical ground-only mesh, unsupported rollback, independent diagnostic
against temporary platform. Native Jolt/MSVC execution and actual asset
acceptance not performed here. The proposed filter may change edge/step
behavior; existing regression suite must pass before deployment.
