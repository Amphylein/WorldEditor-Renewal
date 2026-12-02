# W9 — Workflow 2 selection and persistent preferences

After workflow2 and gallery. Layout & appearance > Save UI preferences
stores versioned, bounded preferences in amphy-editor-preferences.txt in
the editor working directory. Atomic one-file publication uses existing
SafeFileOutput. Restored at initialization only after full validation.
Stores theme, UI scale, chosen layout preset, asset category/collection,
grid size, favorites and recent CRCs. Dock positions still use the
separate ImGui layout file. No map files are changed.

Shift-click selects a contiguous range in the currently filtered list
(up to 512); the anchor includes map generation, sector, index, CRC,
object count and transform, and every range member is revalidated before
selection is changed. Ctrl-click toggles one object; double-click focuses
one object. Selected-only filter and adjustable label density.
Numeric XY translation can snap relative deltas to a grid. Existing
same-sector validation and undo transaction stay authoritative. Not a
surface snap, local-space transform, persistent object ID or scale change.
Native Windows build and acceptance pending.

    node --test .\tools\imgui-workflow2-selection.test.js
    node .\tools\install-imgui-workflow2-selection.js "$AC" --check
    node .\tools\install-imgui-workflow2-selection.js "$AC"
