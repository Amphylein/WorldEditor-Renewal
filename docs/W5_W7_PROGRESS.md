# W5–W7: integrated editor build candidate and local acceptance

Date: 2026-11-30. This is source implementation, NOT a verified Windows build.
Target private interfaces inspected at AC_work ea688bfcf227dc1f5a26a8bfe88a62f5b49b614f.
Keep the active game repo/worktree unchanged. No deployment.

## Implemented in this checkpoint

- W5: explicit absolute-Z mode; DLL bridge to the shared M2PhysicsLib, versioned C ABI, all cells active; real Jolt Ground raycast for building placement. A same-stem asset collision is read, transformed and added to a replacement validated scene before visual insertion. Successive placements can query previously inserted geometry. Visual insertion failure invalidates the bridge. Legacy maps retain the legacy path.
- W6: saved map snapshot, strict terrain/attr/AreaData parsers, CRC binding catalogue, one collision asset per property with reusable instances, shared terrain builder and AMPHYCOL writer/readback. Client and server receive identical collision bytes. Every cell is activated by Jolt before publishing. New output only; INCOMPLETE marker on failure. No game pack/deployment.
- W7: actual server_attr file layout from the current server loader, local miniLZO compression, complete compressed-block readback in native tool. Painted rules separate from collision. No 3D quest-area server protocol yet.
- Staged per-file writes for height.raw, AreaData.txt, AreaAmbienceData.txt and Setting.txt; no map-wide save transaction. Ctrl+Shift+F6 saves map and starts the compiler in a separate console. It reports launch, not completion.
- Existing GR2/DDS building-property workflow retained; same-stem AMPHYCOL discovery helper added. Does not convert GR2 or generate collision from a render model automatically.

## 1. Build on Windows

Use VS 2026 Developer PowerShell, C++ Desktop + MFC x64, Windows SDK,
CMake, Git, Node.js (24 recommended; 22 also used for isolated tests).
Ensure matching x64 client libraries, Granny, Miles, SpeedTree, DevIL/ILU,
Python and DX9Ex compatibility. Use a disposable local AC_work checkout
with the advanced physics branch and initialized Jolt submodule; copy or
configure your authorized external dependencies locally. Do not use the
working tree Codex is actively modifying.

~~~powershell
git clone --branch feature/amphy-world-editor https://github.com/Amphylein/WorldEditor-Renewal.git
cd WorldEditor-Renewal
$AC = "C:\DeinPfad\AC_work-editor-test"
git -C $AC submodule update --init --recursive
powershell -ExecutionPolicy Bypass -File .\tools\build-editor.ps1 -AC $AC
~~~

If already cloned, use git pull --ff-only on this branch. The helper
runs JS tests, preflight, creates an isolated WorldEditor project overlay,
builds the native tools (Release x64), runs the real native compiler smoke
test, then builds the editor (Debug x64). A nonzero exit stops the sequence.
The overlay refuses an existing WorldEditor directory unless explicitly
passed -ReuseStagedEditor. Reusing an old overlay does NOT update it; for
the first build of a new source revision prefer a fresh disposable checkout.
No solution modifications outside the staged project; no automatic deletion.
See README_AMPHY.md for dependency preflight details and W2 caveats.

Native output targets:
- amphy-editor-physics.dll (ABI v3; must match this editor revision)
- amphy-editor-map-compile.exe
- amphy-editor-collision-dump.exe
- amphycol-converter.exe and m2-collision-generator.exe

The helper prints actual output paths. For separate CLI/GUI compiler use:

~~~powershell
$Repo = (Get-Location).Path
$compiler = (Get-ChildItem .\build-editor-tools -Recurse -Filter amphy-editor-map-compile.exe | Where-Object { $_.Directory.Name -eq 'Release' } | Select-Object -First 1).FullName
$bridge = (Get-ChildItem .\build-editor-tools -Recurse -Filter amphy-editor-physics.dll | Where-Object { $_.Directory.Name -eq 'Release' } | Select-Object -First 1).FullName
$env:AMPHY_EDITOR_NODE = (Get-Command node.exe).Source
$env:AMPHY_EDITOR_MAP_SCRIPT = Join-Path $Repo 'tools\compile-map.js'
$env:AMPHY_EDITOR_MAP_COMPILER = $compiler
node --test tools/map-pipeline.test.js
~~~

Launch the newly built editor from THIS PowerShell so it inherits the
environment. Configure the normal local editor asset workspace, working
directory, required DLLs and legacy D:\ymir work paths before opening a map.
Do not use bundled 32-bit binaries with the x64 process.

## 2. First map (small, isolated, not production)

Create and save an empty 1x1 outdoor map with CellScale 200, valid HeightScale
and BasePosition divisible by 6400 cm. Use an ordinary ASCII map directory
name. In the saved map folder add the explicit marker and reload in the editor.

~~~powershell
$Map = "D:\TestMaps\amphy_test_map"
Copy-Item .\examples\amphy-editor-mode.txt (Join-Path $Map 'amphy-editor-mode.txt')
$Bindings = "D:\TestMaps\empty-bindings.json"
'{"version":1,"attributePolicy":"3d-painted","assets":{}}' | Set-Content -Encoding Ascii $Bindings
node tools/compile-map.js $compiler $Map $Bindings "D:\TestMaps\build-001"
~~~

The empty bindings apply ONLY to a map without objects. Missing decisions
fail compilation. Output directory must not exist, and must be separate
from the editable map. A complete manifest.json and absence of INCOMPLETE
are required. Do not edit the generated client copy as a replacement for
the original authoring folder. Do not use a generated build folder as input.

## 3. Place new GR2 buildings with Jolt

1. Put GR2 and DDS in your usual Ymir Work asset structure; the GR2 material
   paths need to resolve the DDS. Add the matching asset-local AMPHYCOL with
   exactly the same stem, e.g. house.gr2 / house.amphycol. Do not scale one
   independently. Existing MDATR can be converted via the shared converter,
   but its source basis must be reviewed. Never assume every asset is valid.
2. Create/register a Building property in the existing editor, select its
   model. For the live placement path the BuildingFile must resolve to a
   local GR2 and same-stem AMPHYCOL in renderer basis.
3. In the loaded map, Ctrl+Shift+F7, select the local physics DLL and then
   build-001/client/amphy_test_map/map.amphycol. This activates the complete
   compiled collision scene. The editor saves the current map after
   confirmation and verifies the compiler package's map.inputs against
   Setting.txt, map mode, every sector's height.raw, attr.atr, AreaData.txt,
   and AMPHYCOL scene hash. Missing/mismatching files or INCOMPLETE reject
   activation. Recompile after any mismatch. This does not independently
   verify external GR2/AMPHYCOL asset changes; recompile if assets changed.
4. Select a Building property and right-click the desired surface in the
   viewport. Uses the actual ray hit, not the terrain resnap. The model
   offset is the existing cursor height; rotation is rounded to integral
   degrees for the current game AreaData loader. Instance scale is 1;
   bake other scales into the matching GR2 and collision beforehand.
5. The shared physics scene is rebuilt on each successful new building
   placement, so a new surface becomes queryable immediately. This is
   synchronous, unoptimized and may be slow. Other geometry edits,
   moves/deletes, terrain changes and undo/redo invalidate the scene;
   save, compile and load again before using Jolt placement. The existing
   cursor preview/brush and legacy selection behavior are not all physics-
   aware. No runtime fallback when the absolute-Z placement ray fails.
6. Save the map. Generate/update the collision binding catalogue:

~~~powershell
$Props = "D:\DeinEditor\property"
$Ymir = "D:\ymir work"
$Bindings = "D:\TestMaps\bindings-002.json"
node tools/generate-bindings.js $Map $Props $Ymir $Bindings
~~~

The helper reads registered YPRT property files, uses their CRC and
BuildingFile, and resolves same-stem GR2/AMPHYCOL. Effects are explicitly
noncolliding; other property types and missing or MDATR-only sidecars
are unresolved. Review the JSON (including basis), resolve all entries,
remove the unresolved array, then compile. Legacy ANSI property files
may need explicit conversion to UTF-8 for this tool. Manual bindings
are supported; see examples/collision-bindings.json. The automatic and
live placement basis is render; map-local is available only for explicit
manual compile bindings. Keep the two paths consistent.

7. Ctrl+Shift+F6 saves current map and prompts for bindings and a NEW
   output directory name ending in .amphybuild. Alternatively:

~~~powershell
node tools/compile-map.js $compiler $Map $Bindings "D:\TestMaps\build-002"
~~~

Check the compiler console and manifest; successful process launch does
not mean successful compile. Use Ctrl+Shift+F7 to reload fresh output.
For optional debug line overlay, see W4 instructions (Ctrl+Shift+F9/F10).

## 4. Output

~~~text
build-002/
  manifest.json
  client/amphy_test_map/
    Setting.txt
    000000/AreaData.txt
    000000/height.raw
    000000/attr.atr
    ... original saved files
    map.amphycol
    map.inputs
  server/amphy_test_map/
    Setting.txt
    server_attr
    map.amphycol
~~~

Compiler reads every saved sector, not just currently loaded MFC areas.
Existing legacy editor save coverage across streamed sectors still needs
verification. Asset files/properties/textures/texture sets/environment
resources remain external. No map index, spawn/regen or pack generation.
No production deployment. Manifest worldOrigin = BasePosition XY, Z=0;
collision stays map-local, same bytes on client and server. Current
private runtime is restricted to test map 9001 and explicit scene/origin
configuration. Real two-client acceptance and current server loader run
are separate from native compiler readback.

## 5. Attribute policy (critical)

Actual server source inspected: sectree_manager.cpp LoadAttribute,
sectree.h and sectree.cpp GetAttribute/GetEventAttribute. Server file:
little-endian int32 width and height in 6400 cm sectrees, row-major
(y then x); each block has uint32 compressed length + LZO1X payload
decompressing to 128x128 DWORDs. At 50 cm per cell, one 25600 cm terrain
sector = 4x4 sectrees. attr.atr is 256x256 bytes (100 cm per cell);
replicate each painted cell into 2x2 server cells.

- low bits 0/1/2 = block/water/PvP prohibition, preserved;
- high nibble = event number, moved to bits 8+ as server expects;
- unknown painted bit 3 = rejected;
- no geometry-derived ATTR_OBJECT or automatic XY building block mask.
  Jolt collision is the source of 3D geometry. Current server still
  enforces explicit XY BLOCK/OBJECT rules on map 9001, so do not paint
  a bridge/building footprint as blocked if walking underneath is intended.
- This is a new 3D-map painted-attribute export, NOT lossless migration
  of an existing server_attr with server-only bits/quests/regions.
  Legacy editor export remains unchanged. 3D logical zones later (W11).

The native compiler checks LZO compression/decompression and reads back
each saved compressed block. This code has not been built/run here.
Current server loader format was inspected; actual server acceptance
remains unverified.

## 6. Test status and next gates

Actually run in Linux Node v22.16.0: node --test map-compile-core.test.js
property-bindings.test.js — 2/2 files, 30 assertions passed. The four
source/test files were Git-blob verified against the pushed versions.
Tests cover strict settings, sector order, height padding/seams, attr
flags and cell expansion, object parsing and rotation, property parsing.
map-pipeline.test.js adds real temporary-filesystem staging and an
optional native terrain compiler/Jolt/LZO smoke test; added as a build
gate, execution not yet verified here. No Windows native build, DLL
load, real GR2, GUI placement, native LZO, actual server or two-client
gameplay results are claimed.

First acceptance on your Windows system:
- all build targets and smoke tests pass, editor launches with x64 libraries;
- flat 1x1, then two sectors with seam; paint block/water/PvP/event;
- load and place known asymmetric GR2 + collision at XYZ, save/reopen;
- verify rotated asset, height bias, upper/lower bridge ray and stair;
- move/delete/undo, confirm stale scene invalidation, rebuild;
- compare with actual game renderer and server loader in isolated map 9001;
- verify player can walk above AND below bridge, logical restrictions work.
Do not mark W5/W6/W7 complete before these gates. The 64-sector cap,
full-scene activation, per-placement rebuild, integral rotation, map-local
bounds and fixed asset scale are deliberate first-candidate restrictions.
Stable object IDs, live edits beyond insertion, efficient streaming,
character playtest, 3D quest zones, editor UI/asset automation and MCP
remain future work. No private code or assets published.

## Additional native acceptance gate

The Windows build now also builds amphy-editor-physics-smoke.exe and executes it against the actual local DLL. It generates an asymmetric triangle and blocker, tests renderer reflection, rotated instances, ground-filtered upper/lower surfaces, repeated insertion, invalid cells/quaternions, rollback and source immutability. A second native integration test compiles a saved map with two instances of that asset and runs the same ray checks through the DLL, including fractional height bias. Both are required by the build helper; neither was executed on Windows in this authoring session. This is a gate, not evidence of a passing native build.

## Saved-map freshness (ABI 3)

The native bridge now has a strict verified-open API for authored maps. The compiler emits map.inputs, a bounded versioned list of SHA-256 hashes with fixed sector paths, plus the shared scene hash. The existing unverified API is retained only for generated standalone native fixtures. Native pipeline tests now require stale-file rejection and INCOMPLETE rejection. Hashes detect inconsistent local files, not malicious tampering; external asset files are not checked by this gate. Native Windows tests remain pending.

## 2026-11-30 follow-up evidence

Current shared interfaces rechecked at AC_work 32d4fb4323bda0bb49843e3dd2f735f9d771a6b9 (read-only). The terrain diagonal matches the current client's GetHeight interpolation. Native bridge/compiler smoke gates added, including ground-only rays through two levels and live-vs-saved transformed geometry, stale snapshot rejection and incomplete package rejection. No native Windows execution was possible here. PASS: 8 JS fingerprint assertions in isolated V8 with assertion shim; PASS: 9 C++ assertions in tests/map-inputs.cpp, actual Linux GCC 14.2.0, C++20 with -Wall -Wextra -Werror -pedantic -fsanitize=address,undefined, exit 0. Both C++ files verified against Git blobs 3b9b05d0a4fe114e2ca9f7630341d2bcf85c1224 and ca62604b4bcc1ba410f3097c258c8c3329c99392. Build helper now includes the CTest parser and native live-placement gates. Corrected diagnostic evaluation order in the smoke and compiler so failures report the actual returned error. All tests with actual private native dependencies remain pending.
