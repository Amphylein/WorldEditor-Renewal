# W9 Asset workspace follow-up

Source candidate. Requires the staged W8 polish, docking/perf (and its compile
hotfix), ViewRadius and placement-ray fixes. Use only the isolated
AC_work-editor-test checkout. Do not rerun earlier base installers over it.

## Install / deploy (VS 2026 x64 Developer PowerShell)

```powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
node --test tools/asset-collision.test.js
node tools/install-asset-workspace.js "$AC"
cmake -S native -B build-asset-tools -A x64 -G "Visual Studio 18 2026" "-DM2PHYSICS_ROOT=$AC"
cmake --build build-asset-tools --config Release --parallel
ctest --test-dir build-asset-tools -C Release --output-on-failure
powershell -ExecutionPolicy Bypass -File tools/Deploy-EditorTools.ps1 -EditorRoot "D:\ymir work" -NativeBuild "$Repo\build-asset-tools"
$Client = Join-Path $AC 'metin2_client\Srcs\Client'
msbuild (Join-Path $Client 'WorldEditor\WorldEditor.vcxproj') /m /t:Build /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/"
```

Check exit status after every command, do not deploy after a failure.
Keep old executable; copy the new editor output to a separate test name
beside the installed x64 dependencies. Start with working directory containing
the map folders and property directory (D:/ymir work for the current setup).

The local runtime tools directory is resolved from the actual executable path
(GetModuleFileNameW), not CWD. Known binaries and scripts are copied with
hash checks and a backup. Existing absolute AMPHY_EDITOR_* variables are
compatibility fallbacks when the installed fixed tool is absent.
plugins/ is reserved; arbitrary DLL loading is not implemented.

## Asset workflow

- Click a Building property in Assets; the separate ImGui Asset Preview opens
  and can be dragged outside the host window. Multi-viewports are now enabled
  by default (experimental DX9Ex); AMPHY_EDITOR_MULTIVIEWPORT=0 opts out.
- Preview reads bounded raw Granny mesh triangles, orbit and zoom. This is
  untextured, may be sampled, and omits bone/model transforms; it is not an
  authoritative render-geometry/collision comparison.
- Status shows local same-stem GR2, MDATR, AMPHYCOL. File presence is not proof
  of geometry validity. MDATR conversion and explicit same-stem OBJ exact
  generation require user confirmation of render basis / cm. The current
  generator is not a GR2 importer. No unsafe generation from sampled raw mesh.
- Native process runs without waiting in the render loop, candidate is
  readback-validated with the native codec before publication. Atomic no-overwrite
  hard-link publication requires filesystem support (NTFS expected).
  Existing GR2, MDATR, OBJ and AMPHYCOL are not overwritten.
  Native codec readback does not establish correct ground/walkability.
- Preview refreshes and current placement cursor is reloaded when the same
  asset is still selected and editing is allowed. New placement reads the
  sidecar from disk; preexisting map instances are not retroactively rebuilt.
  Separate browser collision preview uses existing native wireframe dump.
  Job logs/report: %TEMP%/AmphyWorldEditor-assets/<job>/asset.log.
- Map-open prepares the saved explicit Jolt scene asynchronously without
  saving the map. Missing bindings fail with existing build diagnostics.
  Inspector "Save and prepare Jolt scene" builds a verified scene without
  starting Playtest. Save/prepare after edits when the scene is stale.
  Compile and playtest remain available; old manual snapshot import remains.

## W9 UI increment

Texture selection / paint / erase, water height / paint / erase, painted
block/water/PvP/event attributes exposed in ImGui. Existing map engine and
legacy handlers still back these controls. Disabled roadmap buttons for
3D quest zones, exploration, vegetation and MCP. Advanced legacy panels
remain deliberately reachable pending migration and native acceptance.
No new independent map state or automatic production deployment.

## Tests and limitations

26 patch anchors on seven existing staged source files (plus new AssetPreview.h)
were simulated on repository baselines with prior docking edits and embedded
FrameHooks on LF, CRLF and mixed line endings; second application was identical.
Six actual Node v22.16.0 Linux filesystem tests pass, native calls mocked:
MDATR, OBJ, existing sidecar, validation failure, concurrent publication,
read-only preview. Both JS files matched their Git blob hashes.
No native MSVC build, actual Granny mesh rendering, DX9Ex second-monitor
operation, native conversion or Jolt placement/paint acceptance yet.
Test on copies, not production maps. Remaining: textured and transform-correct
GR2 preview, direct GR2 generation with full renderer transforms, live
scene update after all geometry edits, inspector/gizmos/undo, specialist
UI migration, persistent layouts, Release and client/server acceptance.
