# W9 — Playtest object correction mode

From active Jolt playtest, click **Pause & edit map objects**. The scene
stops simulation, preserves the current camera, releases the player
visual and native platform bindings (if installed), resets the physics
bridge, clears the placement cursor/selection and enters the normal
modern map object mode. Select existing objects in the viewport, use
Move / Rotate gizmo, snap, selected-object height and rotation inspector,
and ordinary undo/redo. This is the actual AreaData authoring path, not
a temporary render transform or a second set of map objects.

The correction panel offers:
- Save & resume at previous position (only when the prior character was
  grounded; narrow +/- 30 cm floor probe).
- Save & resume near camera (normal prepared-playtest spawn search).
- Continue editing (no restart): closes the correction session, retains
  normal unsaved authored edits.

The two resume operations explicitly run the existing StartPlaytest(true,true)
pipeline: save map, rebuild collision package from saved data, verify and
start. No stale physics world is reused. If save/build/spawn fails, stay
in editing mode; retry near camera if the original floor has changed.
Map reload clears the resume marker. No raw object pointer is retained.
Object editing is paused simulation, not live manipulation while walking.
Existing gizmo limits remain (rotation one object, same-sector translations);
arbitrary model scaling is not introduced. A knife baked into a table GR2
cannot be moved separately without editing/splitting the asset.
Native Windows build and runtime acceptance are pending.

    git pull --ff-only
    node --test .\tools\playtest-object-correction.test.js
    node .\tools\install-playtest-object-correction.js "$AC" --check
    node .\tools\install-playtest-object-correction.js "$AC"
    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -Install -Launch

This stage does not change the physics DLL. If other unapplied updates
require a new DLL (e.g. W10 elevator), follow their build instructions.

Acceptance: place independent prop above table, start playtest, enter
correction, lower Z by a small amount, rotate, undo/redo, save & resume;
check visual alignment and Jolt ray/collision at new position; reload
saved map and verify transforms. Also exercise failed compile, changed
floor, fly/no-clip entry and map reload. No claim of native test success.
