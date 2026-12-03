# MAIN integration — 3 December 2026

This is the consolidated **development source**, not a production release.
The owner explicitly requested a single main branch for the WorldEditor.
The older feature and accepted baseline refs are retained as recovery points,
not deleted or rewritten.

## Included histories

- Common editor development: `670f4501d63071fd083a46232c01e521721bc9b0` (W1-W10, W9 UI workflow
  overlays, terrain tools, SpeedTree guard and documentation).
- Native object scaling: `093217aaad6048bd16c0741b426522aac8d0bd17` (static building uniform
  scale, AMPHYCOL 1.1 and live ABI V2).
- Transport: `8f8e4ae8e4fbc3ed4a6eca438635de7eef1ce53c` (W14 draft, physical deck, visible
  GR2 and embedded clips, contact guard, safe overwrite and heading).

Both accepted baseline histories are already ancestors of the common
editor development. The merge retains both feature histories. Independent
files are taken from the exact Git blobs. Both edits to
native/EditorPhysicsBridge.cpp and native/CMakeLists.txt are integrated,
including the legacy ABI wrapper and route/live-edit mutual exclusion.
The native moving platform loader also explicitly rejects scaled moving
sidecars; static scaling does not imply scaling of elevators or transport
collision.

## Existing Windows editor checkout

Use the existing staged AC_work-editor-test, not Codex's private game
worktree. Do not copy the repository's raw ClientSource directory over the
staged editor: earlier ImGui/SpeedTree/Jolt changes are incremental overlays.
The common build script checks the important local source markers and
reports missing UI panels in one pass. It refuses to build an incomplete
core. This is intentionally a read-only audit, not a reconstruction of a
partially installed checkout. The previous working local patches and SDK
dependencies are preserved.

From the WorldEditor-Renewal checkout (close editor and debugger):

    git status --short
    git fetch origin
    git switch main
    git pull --ff-only
    powershell -ExecutionPolicy Bypass -File .\tools\build-main-editor.ps1 -CheckOnly

Do not reset or discard tracked changes if Git refuses the switch.
If the audit reports gaps, keep its full output. Repair the identified
missing overlay(s) against the actual staged sources before building.
Do not rerun an older bundle over an already patched newer source.

For the specific 33/40 audit result (property folders already installed,
seven environment/spawn UI markers absent), use the transactional completion
installer rather than running eight older patches individually:

    $AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
    node .\tools\install-main-ui-completion.js "$AC" --check
    if ($LASTEXITCODE -ne 0) { throw "UI preflight failed" }
    node .\tools\install-main-ui-completion.js "$AC"
    if ($LASTEXITCODE -ne 0) { throw "UI completion failed" }

It checks all eight dependent stages in memory, including optional environment,
validates the resulting feature audit and creates one verified source backup.
The newer object explorer hierarchy hook is preserved. An unknown local anchor
or partially installed sequence is refused without source writes; send the
reported stage/anchor rather than restoring or reinstalling unrelated patches.
The local Windows build and actual UI remain to be tested.


Build the matched main native tools, all public Node regression files,
native CTest suite, and staged Debug x64 editor:

    powershell -ExecutionPolicy Bypass -File .\tools\build-main-editor.ps1 -Launch

The known EditorAdaptiveStairs STALL regression is tested separately and
blocks install by default. For local QA only, after reviewing the failure:

    powershell -ExecutionPolicy Bypass -File .\tools\build-main-editor.ps1 -AllowKnownAdaptiveStairsFailure -Launch

If an optional W9 UI panel is missing, the default audit also blocks.
Only if deliberately testing an incomplete UI, pass -AllowMissingUi.
The script does not suppress any other failing regression.

The new executable is WorldEditor_Main_x64.exe. Native compiler and DLL
are built from the same commit under build-main/<commit>/Release. The
launcher sets the scaling opt-in and explicit paths to the merged
compile-map.js, map compiler and physics DLL. Native map-pipeline tests
run only after those paths point to the newly built artifacts. A versioned
asset-collision tool bundle pins the converter, GR2 collision generator,
collision dump and JS preview tools. Its small local launcher patch is
preflighted and backed up; old tool paths remain available only to legacy
launches. A missing Granny generator stops the full build rather than
silently reusing an old binary. It leaves the old shared
live DLL and separately named editor binaries unchanged. The manifest
records executable, native tool bundle and compiler hashes, commit and
adaptive-stair result. To relaunch use:

    powershell -ExecutionPolicy Bypass -File .\tools\build-main-editor.ps1 -LaunchOnly

Do not double-click a previously named editor or manually mix DLLs.
The direct process environment is required. After a new main commit,
rebuild; the launch-only hash check rejects mismatched artifacts.

## Acceptance and boundaries

- All previous repository source and overlays retained. The public Git
  history is not a copy of the user's staged Windows source or SDK.
- Verify actual Windows build, full UI, static scale 0.5/1/1.5 and
  save/reload/undo, live collision, elevator, route preview/animations,
  JSON replacement, and contact pause/resume on the user's map.
- Full AMPHYCOL moving ship geometry, coexistence of elevators with route
  decks, spline/acceleration and authoritative multiplayer remain open.
  The visible Zeppelin still uses a translation-only proxy deck.
- Adaptive stairs had a prior failed CTest; do not label it fixed by merge.
- No changes to private AC_work or wow.export branches, no deployment.
- Keep main as the single development base. Before editing, fetch it;
  avoid concurrent edits to the same file. Review and integrate small
  commits against the current head; never force-push or overwrite another
  session's changes. Fresh-checkout reproduction of all historical local
  overlays remains a separate task, because the actual staged Windows
  source is not available in GitHub here.

## Verification scope

The integration uses a three-way line merge against the exact common
ancestor and a complete non-truncated Git tree inventory. Unchanged
feature files retain their original blob IDs. Initial merged tree audit:
562 files, no deletion, exact original blobs for 516 common, 18 scaling
and 16 transport files; two shared code files combined, six intentional
integration adjustments and four new files. On that candidate, 27 targeted
JS source tests and 203 assertions passed in a V8 harness with synchronous
Node API shims (not an actual filesystem or native test). The subsequent
launcher/tool routing refinement adds further source checks. Source/installer contract
checks are not an MSVC/Granny/Jolt run. Native acceptance must occur
locally using the above matched build and tests.
