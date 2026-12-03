# W14B – visible GR2 transport with embedded animations

Upgrade of the already installed W14A test editor. Stay on
feature/transport-route-authoring; no new branch or change to Codex's
private AC_work feature branch. This is a source candidate, not an
accepted Windows release.

## What this builds

- Independent visible GR2 instance following the real M9 route snapshot in
  physical Playtest, and the route ruler in normal editor preview.
- Local GR2 resource path or building property CRC; no separate animation
  GR2 files are necessary. Imported native M2 Granny 2.11 models with
  embedded clips use explicit pose sampling. Scan shows actual embedded clip
  index, name and duration. Static GR2 models can also be displayed.
- Manual clip preview, plus five optional clip mappings: idle/docked,
  takeoff/departure, flight/cruise, landing/approach, stop/arrival.
  Takeoff and landing occupy the beginning/end of the scheduled leg;
  pass-through waypoints do not deliberately replay them. Animation does not
  control or extend route travel time. Short legs can truncate clips.
- Version-2 draft JSON records model resource, pivot offset, yaw, visual
  scale and clip indices; version-1 files still load with default visuals.
  Initial W14B used no-overwrite export. The W14B polish upgrade below
  replaces the same transport ID atomically and retains its previous JSON
  in a .draft.json.bak file.
- Shared M9 route tick now accepts an optional movement guard; ordinary Tick
  keeps its existing API. On predicted deck/player contact the route clock
  pauses without stepping into the obstruction. The Jolt world still steps
  once; stationary targets are explicitly held to avoid residual velocity.
  Logs distinguish paused/resumed, and actual Jolt step errors.
- Additional native side-contact pause/resume test and portable phase/schema/
  geometry assertions.

## Limitations

This is a **visible model + adjustable proxy deck**, not a full moving
AMphyCol mesh. Offset, yaw and scale change the visual only. They do not
resize or rotate collision automatically. Do not place a second static
copy of the GR2 on the route; this preview instance is created separately
and never written into areadata or the static collision snapshot. The user
must align the deck to the visible walkable floor. Root animation or moving
bones must not be used as collision geometry in this stage. Native elevator
coexistence, exact compound moving model collision, spline routes and
production server JSON/animation protocol remain separate tasks.

The guard is conservative: a nearby capsule can pause a moving box before
contact. It is not a full dynamic pushing/crush/fall solution. It only
supports one translation-only proxy deck in the current W14 test.
No collisions are bypassed by switching to no-clip unless the user chooses
the existing no-clip mode.

## Install on your existing W14A staged editor

Close WorldEditor and debugger. From WorldEditor-Renewal:

    git pull --ff-only
    $AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
    node .\tools\install-transport-visual.js "$AC" --check
    if ($LASTEXITCODE) { throw "W14B preflight failed" }
    node .\tools\install-transport-visual.js "$AC"
    if ($LASTEXITCODE) { throw "W14B install failed" }

The installer upgrades the previous known draft header, adds the visual
header, and patches the existing staged editor and local M2PhysicsLib.
It backs up changed files. No reinstall of the W14A overlays is necessary.
Stop if preflight fails, and supply exact affected local source snippets.

    cmake --build build-adaptive-stairs --config Release --target AmphyEditorPhysicsBridge AmphyEditorTransportDraftTest AmphyEditorTransportRouteRideTest AmphyEditorNativePlatformRideTest
    if ($LASTEXITCODE) { throw "Native build failed" }
    ctest --test-dir build-adaptive-stairs -C Release -R "EditorTransport|EditorNativePlatform|EditorGroundController|EditorLiveInstances|EditorLiveBridge" --output-on-failure
    if ($LASTEXITCODE) { throw "Transport regression failed; do not install" }

The known preexisting EditorAdaptiveStairs failure remains tracked;
run it separately before integration/production release.

    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -AC "$AC" -ExeName WorldEditor_Transport_Test_x64.exe -Install -UpdatePhysics -Launch

## Preview / Playtest workflow

1. Open a clear absolute-Z map without a native animated elevator.
   Load an existing draft or create a route with >=2 points. Example:
   1000,1000,100 to 1800,1000,200 (cm), speed 200, first hold 15s.
   Enable Loop and set second hold 5s. Adjust to terrain.
2. In Transport Routes - Draft enable Show GR2 model. Paste the actual
   GR2 resource path (e.g. d:/ymir work/zone/.../zeppelin.gr2; example
   only), or leave blank and enter the registered building property CRC.
   Do not insert this GR2 as a static map object.
3. Click Scan embedded GR2 animations. Use Preview clip to inspect each
   embedded clip. Map actual names/indices to the five slots; not every
   model has all five. Switch Preview clip to Automatic route phases.
4. Click Play preview. The model should move along the route, independently
   of its own animation. Use Visual pivot offset, Visual yaw, Visual scale
   to line up the ship's deck with the configured proxy. Export a new ID
   if the original JSON file already exists (before the polish upgrade).
5. Enable Physical deck in Playtest; spawn at first route XYZ + deck
   half-height Z (120 cm in this example). Walk on deck. Move a pedestrian
   into the route from the ground; the prototype should pause and resume,
   not terminate Playtest. Inspect the console on any remaining failure.

## Verification

Installer source-anchor and repeat-install checks were exercised on
retrieved M9 and editor/W14A-derived source variants. The exact local
Windows checkout, actual GR2 asset, D3D rendering, native C++ build and
new side-contact CTest have not been executed here. The previous W14A
native ride regression passed on the user's Windows machine, but the
actual map contact failure prompted this change. Do not treat the
new candidate as validated until the Windows tests and asset preview pass.


## W14B polish: safe overwrite and automatic visual heading

Apply only after W14B is installed. This is a staged editor-only update,
not a new physics DLL or branch.

    cd "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
    git pull --ff-only
    $AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
    node .\tools\install-transport-polish.js "$AC" --check
    if ($LASTEXITCODE) { throw "Polish preflight failed" }
    node .\tools\install-transport-polish.js "$AC"
    if ($LASTEXITCODE) { throw "Polish install failed" }
    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -AC "$AC" -ExeName WorldEditor_Transport_Test_x64.exe -Install -Launch

Close the editor/debugger before installing. Do not pass -UpdatePhysics
for this visual-only change. The installed DLL must already be the W14B
transport-compatible version, not an earlier or scaling-only DLL.

- Save transport updates the existing transport ID, with a bounded backup
  of the previous JSON and a staged replacement. Unsafe paths are refused.
- The model now faces the horizontal direction of the current route leg,
  with the previous incoming heading retained during a stop. Purely vertical
  legs use a previous horizontal direction where available. Yaw correction
  compensates for the GR2's authored forward axis. Try 0, 90, -90 or 180.
- Heading is visual only, uses straight-leg turns (no angular interpolation),
  and does not rotate the physical proxy deck or add model collision.
- Installer anchor tests on W14A/B-derived source fixtures passed for LF,
  CRLF and mixed line endings, including repeat installation. Heading test
  assertions were added to the portable suite; actual local Windows save
  and visual rendering still need acceptance.
