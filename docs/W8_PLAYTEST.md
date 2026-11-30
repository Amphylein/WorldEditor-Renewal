# W8 first interactive ground playtest

Source candidate, native Windows acceptance pending. Uses the actual shared
GroundCharacterController and PlayerCharacterProfile from local AC_work.
No independent physics implementation. Optional additive ABI-3 exports:
PlayStart and PlayStep. Older ABI-3 DLLs still support placement but not
playtest. The test character is a visible exact-size wire capsule (no GR2
animation yet), fixed-follow camera, WASD/arrows, Shift, Escape. Spawn
near the current camera target using an upward-facing ground ray. Reject
overlap and stale scene; bounded 60 Hz simulation; stop on generation
change. No map modifications from play controls. No jumping/gravity beyond
the shared ground controller; drop rejection follows game controller.
No server parity claim. Scene-wide authoring lock/legacy accelerator audit,
camera collision, animated avatar, orbit, play spawn picking, multi-monitor
asset preview and full legacy dialog replacement remain open.

UI increment: hide old map bar after modern New/Open/Map/ChooseAsset actions.
Existing specialist panels remain available deliberately.

Build from current UI checkout and local AC_work-editor-test, close editor:
    node tools/install-playtest.js <AC_work-editor-test>
    cmake -S native -B build-playtest-tools -A x64 -G "Visual Studio 18 2026" -DM2PHYSICS_ROOT=<AC_work-editor-test>
    cmake --build build-playtest-tools --config Release --parallel
    ctest --test-dir build-playtest-tools -C Release --output-on-failure
    msbuild staged WorldEditor.vcxproj /t:Rebuild /p:Configuration=Debug /p:Platform=x64
Use new bridge DLL under build-playtest-tools/Release; keep old EXE/DLL.
Rebuild all consumers after prior map-switch virtual method change.
See W5_W7_PROGRESS.md for absolute-Z map and compile/load instructions.
In Inspector start playtest only when verified scene is ready and DLL exports
are present. Keep old maps and editor binaries. Test on copies only.

Acceptance: floor spawn and movement; wall slide, step, bridge above/below,
stairs, safe edge, stop/restart, focus loss, stale scene, map switch,
no changes to saved inputs, old bridge rejects play. Native smoke extended
for spawn, velocity bounds, movement, world replacement; no native execution
here. Existing map switch accepted locally by user, not independently run.

## ImGui map creation
New map now opens an ImGui name/dimensions/mode dialog, Jolt selected by default.
The existing native asset file pickers remain for TextureSet and environment.
The new blank-map transaction writes absolute-z-v1 and empty collision bindings
only when requested, before publication. 64-sector current compiler limit.
Open the resulting map and compile using the generated bindings; then load the
verified scene. No auto-compile yet. Legacy New Map still defaults to legacy.
The modern toolbar/status bar and routine map actions hide old panels; full
legacy migration and native menu removal are still open.

Native smoke additionally checks wall blocking and overlap-rejected spawn. Source anchor dry run: 39 changes on LF and CRLF baseline (before two final render guards). Native tests still pending.

## W8 follow-up: precise floors and camera controls

Install tools/install-playtest-controls.js after tools/install-playtest.js (or on a previously staged W8 baseline). Close the editor; do not rerun the base installer after applying controls. Both scripts back up touched files and verify anchors. New precise floor spawn in Inspector accepts map-local XYZ in cm, positive Y, floor Z (not capsule center). Probe +/-30 cm; no snapping to another storey. Cursor coordinates are a starting point, not verified floor height. Q/E orbit, R/F zoom, camera-relative WASD, Shift sprint, Esc stop. Fixed camera still has no wall avoidance. Native test adds two stacked walkable floors with clearance and checks both spawn heights and rejection between floors. Native compilation and actual GUI test still pending. No new AC_work changes.

## W8 one-click compile and playtest
Source candidate: Inspector **Compile & start Jolt playtest** saves the current explicit Jolt map, generates a fresh binding catalogue (existing reviewed decisions retained; missing building decisions resolved from same-stem AMPHYCOL, effects visual only), builds a unique local temporary package, polls the child process without blocking render frames, and activates only a completed verified scene matching the current saved map/generation. The precise floor control remains available once loaded. No silent legacy conversion, no ignoring missing collision, no server deployment. Empty maps need no property catalogue. The old compiler and manual snapshot tools remain available. Failed builds leave playtest.log and resolved-bindings.json under the run folder printed by the editor; temporary packages are retained for diagnosis and may be deleted after closing the editor. Requires W8 DLL and existing AMPHY_EDITOR_* variables, current tools/compile-map.js path. Environment warning is unrelated to collision; choose a valid .msenv separately. Native compile and GUI acceptance pending. Install tools/install-one-click-playtest.js AFTER install-playtest.js and install-playtest-controls.js on an already staged UI. Full native W8 bridge build and editor build required if not yet installed. Use D:/ymir work as working directory when maps live there. The candidate intentionally rejects unresolved vegetation/other property types; no universal spawn guarantee.

Run `node --test tools/one-click-playtest.test.js` (set AMPHY_EDITOR_MAP_COMPILER for native case). Tests added for no property folder, explicit decision retention, unresolved sidecars, and optional full terrain-only package. The tests have not been executed in this session. Old manual workflow remains available. The map can change while compiling; generation/fingerprint mismatch prevents activation. Temporary packages are not automatically deleted. The default spawn is clamped within map bounds and uses terrain height as a lower bound, but still rejects blocked/unsafe spawn.

## W8 movement/camera/GR2 and legacy collision dialog update
Install after one-click playtest: node tools/install-playtest-polish.js <AC_work-editor-test>. Full Debug x64 editor rebuild. No native bridge ABI change; keep matching W8 bridge. Fix Save Collision Data: remove invalid multiselect on save, valid extension/filter, explicit IDOK, map readiness. This exports legacy MDC, not a Jolt map package. Right-handed camera basis corrected to map velocity (-x*cos-y*sin,-x*sin+y*cos). Base speed 50–450 cm/s, Shift doubles (below 1000 bridge limit), +/- steps 25, RMB orbit, wheel and R/F zoom 120–12000 cm; Q/E yaw. Camera orbit only begins outside ImGui panels, ends on release/focus/capture loss. Character body is a standalone GR2 visual, no root motion or collider changes; model chooser plus optional matching wait/walk animations, capsule fallback if missing model. No hair/equipment/MSM assembly, custom scale/forward axes and animation skeleton compatibility not verified, no camera wall collision, settings session-local. Native Windows build/visual tests pending; test cardinal yaw WASD, diagonal/sprint, RMB panel vs world, focus loss and stop, slider and +/- boundaries, model load/release and map switches, save/cancel legacy MDC. Existing playtest/map/SDK paths retained.
