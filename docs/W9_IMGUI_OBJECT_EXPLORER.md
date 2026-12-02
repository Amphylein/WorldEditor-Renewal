# W9 — Scene object explorer

Scene hierarchy now lists placed instances in all nine loaded area slots,
not just model CRCs. IDs are sector X:Y / zero-based object data index.
Two objects with the same CRC have different IDs. IDs are session/structure
addresses, not permanent serialized GUIDs: insertion, deletion, reload or
undo may renumber them. Search instance ID, property path or CRC.
Single click selects the exact existing object and opens Object transforms
without stealing hierarchy focus; double click also centers the existing
camera on its authored origin (preserving angle, distance 180..900 cm).
The normal object selection, gizmo, undo/redo, collision invalidation and
Save Map path remain authoritative. No duplicate geometry or new map format.

Optional viewport ID labels project authored origins in the central dock,
including occluded objects; labels are noninteractive and can overlap.
Up to 2,500 nonselected on-screen labels plus selected ones, 100,000
loaded rows. Full-map unloaded sectors are not listed or edited. Labels
are disabled by default; no label collection when hierarchy is closed
and labels off. A request copies map generation, name, sector, count,
index, CRC and transform; stale or invalid records are refused before
selection. No borrowed pointers in queued requests. In playtest use
Object Correction mode first. No physics DLL changes.

    node --test .\tools\imgui-object-explorer.test.js
    node .\tools\install-imgui-object-explorer.js "$AC" --check
    node .\tools\install-imgui-object-explorer.js "$AC"
    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -Install -Launch

Native acceptance: place two identical GR2 props in same and different
sectors; show IDs, filter and select either, double click, edit Z and
rotation, undo/redo, save/reload; verify only chosen instance changed.
Check stale request on deletion, sector change and map reload. Windows
build and GUI acceptance pending.

Dense imports reuse a value snapshot for up to 250 ms, refreshed immediately on generation/loaded-sector changes or an explorer selection result. Search results are cached with the snapshot and query. The selected ID and a Focus selected object shortcut are also shown in the transform panel. Native selection revalidates the live record even if the snapshot has not refreshed yet. The initial 2136d50 installer was superseded before native acceptance; install the current branch version once.

## Windows macro compile fix

The Windows SDK function-like `max` macro expands a local direct initializer named `max(...)`. Use `clipMin` and `clipMax` instead. For already installed explorer run `node .\tools\fix-object-explorer-winmacros.js "$AC" --check` then the same command without `--check`. This only changes the ID overlay, with backup. Fresh installations include the correction. Do not rerun the full installer on the broken installed version before the repair. Native MSVC build pending.
