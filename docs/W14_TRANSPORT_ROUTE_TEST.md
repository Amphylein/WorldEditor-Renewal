# W14 – Same-map Transport Route / M9 test deck

Date: 2026-12-03. Isolated source candidate based on editor 670f450.
Do NOT merge or deploy before native tests and visual acceptance.
Active private AC_work and main were not changed. The staged local adapter
requires the existing W10 platform backend and M9 TransportManager.

## Included

- ImGui Transport Routes draft window on a loaded absolute-Z Jolt map.
- One active route draft; 2–128 XYZ waypoints, map-local cm/Z-up, adjustable
  speed, hold times, boarding metadata, loop or terminal hold.
- 3D polyline and moving preview marker; preview is an authoring ruler only.
- Version-1 JSON export to <map>/transport-<id>.draft.json and reload by ID,
  strict schema/field order, map identity and duration consistency. Existing
  files are not overwritten. Choose another ID to export another revision.
- Optional physical wireframe test deck: the shared M9 TransportManager
  creates and moves a Jolt kinematic box at the common Playtest 60 Hz tick.
  The editor uses the actual snapshot for display. It carries a grounded
  rider using the same body-identity/support-ray method as W10. It does NOT
  yet use the M9 network passenger admission or Board/Exit API.
- An additive local read-only DeckBody accessor; no change to the actual
  shared route movement algorithm. Existing native elevator path preserved.
- One deck only, linear translation, fixed orientation, max 1200 cm/s for
  physical prototype. No coexistence with a W10 native elevator in the
  registered set or collision lab. No automatic GR2 binding yet.

## Windows build (on top of the accepted staged W10 editor)

Close all editors/debuggers. Save your existing map and source modifications.
Use your existing WorldEditor-Renewal checkout, with a clean branch switch,
and the existing isolated AC_work-editor-test (not Codex's worktree).

    git fetch origin
    git switch --track origin/feature/transport-route-authoring
    $AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"

If the local branch already exists use git switch feature/transport-route-authoring
and git pull --ff-only. Do not reset dirty trees.

    node .\tools\install-transport-route-authoring.js "$AC" --check
    if ($LASTEXITCODE) { throw "Authoring preflight failed" }
    node .\tools\install-transport-route-authoring.js "$AC"
    if ($LASTEXITCODE) { throw "Authoring install failed" }
    node .\tools\install-transport-physics-test.js "$AC" --check
    if ($LASTEXITCODE) { throw "M9 adapter preflight failed" }
    node .\tools\install-transport-physics-test.js "$AC"
    if ($LASTEXITCODE) { throw "M9 adapter install failed" }

Both installers verify anchors and back up changed files. If W10 or M9 APIs
are missing, stop rather than forcing anchors or restaging over a working
editor. The second installer is required even if you only want a preview.

    cmake -S native -B build-adaptive-stairs "-DM2PHYSICS_ROOT=$AC" -DAMPHY_EDITOR_LIVE_INSTANCES=ON -DAMPHY_EDITOR_ADAPTIVE_STAIRS=ON
    if ($LASTEXITCODE) { throw "CMake configure failed" }
    cmake --build build-adaptive-stairs --config Release --target AmphyEditorPhysicsBridge AmphyEditorTransportDraftTest AmphyEditorTransportRouteRideTest AmphyEditorNativePlatformTest AmphyEditorNativePlatformRideTest AmphyEditorGroundControllerTest AmphyEditorLiveInstanceTest AmphyEditorLiveBridgeTest AmphyEditorAdaptiveStairTest
    if ($LASTEXITCODE) { throw "Native build failed" }
    ctest --test-dir build-adaptive-stairs -C Release -R "EditorTransport|EditorNativePlatform|EditorGroundController|EditorLiveInstances|EditorLiveBridge|EditorAdaptiveStairs" --output-on-failure
    if ($LASTEXITCODE) { throw "Regression tests failed; do not install" }

The existing build-staged-editor helper compiles the staged Debug x64 editor
and copies the tested Release DLL to the live local editor folder with backup.
Use a distinct exe name; the DLL is still shared, so the existing editor must
be closed and its previous DLL preserved for rollback.

    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -AC "$AC" -ExeName WorldEditor_Transport_Test_x64.exe -Install -UpdatePhysics -Launch

## First Playtest

1. Open a disposable flat/clear absolute-Z map without a native M2 elevator.
2. In Transport Routes - Draft enter ID 1, set Speed to 200 cm/s and half
   extents to 200, 200, 20 cm. Choose two or more points fully inside the map.
   For an example flat ground Z=0 use (1000,1000,100) and (1800,1000,200);
   adapt to the actual terrain and avoid buildings. Waypoint XYZ is deck center.
3. Set first hold to 10 seconds, second hold to 3 seconds, loop enabled.
   Mark boarding allowed on both. This metadata is saved but not enforced
   by the current editor support-ray prototype. Preview route, pause, scrub.
4. Export new JSON. Change map and reopen, enter ID, Load saved draft ID.
   Loading intentionally disables physical mode; opt in again. Save before
   switching map; unsaved drafts may be discarded.
5. Enable Physical deck in Playtest. Spawn XYZ at the first deck top:
   (1000,1000,120) in the example. Compile/start using the existing explicit
   spawn workflow. Stay on deck, then walk a short distance during motion.
   The wireframe follows the actual shared M9 snapshot, not preview time.
6. Verify departure/dwell, return, rider staying grounded, walking on deck,
   Esc stop/cleanup, start again, and map change. Then disable Physical deck
   and repeat the existing W10 elevator acceptance separately.

## Verification performed in this development environment

- Exact portable header blob 3c416113392ab2ca7af847161c5efa85f2a7a1a3
  and test blob 07e04a2554750e4aeaae2c0e13e06710c5936d28 matched local copies.
- GCC 14.2.0 Linux, C++20, -Wall -Wextra -Werror -pedantic,
  -fsanitize=address,undefined: compile and test PASS (validation, linear
  duration, dwell, loop/once, JSON round-trip and malformed/tampered input).
- V8 installer source-anchor tests passed on actual editor base files and
  actual M9 files plus W10 source-derived fixture; CRLF and idempotence
  checked. No Windows filesystem installer execution or native MSBuild.
- Real Jolt DLL deck ride CTest is present but NOT executed here. Windows
  editor GUI, native test deck, elevator regressions and full runtime remain
  mandatory manual gates. No real asset flight or multiplayer claim.

## Remaining work

Shared production JSON loader with config identity/hash and map compiler
publication; multiple editable routes; spline/arc-length and acceleration;
rotation; imported moving GR2 visual instance and compound collision without
a static duplicate; real boarding/exit gates and jump/fall handling; M9
passenger/network integration, server-authority and P6/P7/P8 acceptance.
Map-crossing and Detour are intentionally not part of this stage.
