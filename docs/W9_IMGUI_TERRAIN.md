# W9 — Direct ImGui brush commands and hidden MFC isolation

Incremental source candidate after W9_IMGUI_MAP_FILES and W9_IMGUI_MAP_DISPLAY.
No changes to Jolt, physics DLL, map formats or playtest controller.
The installer explicitly includes MapAccessorTerrain.h in ModernUI.cpp for
brush enum definitions, rather than relying on transitive headers.

- Hidden MFC map pages no longer run UpdatePage in response to scene
  refresh callbacks while the ImGui context is active. Previously this
  re-read stale radio buttons and checkboxes, and could reset cursor or
  brush settings after a viewport wheel/key event.
- Map workspace activation, height, texture, water and attribute brush
  commands use the actual editor data model without temporarily showing the
  MFC map bar. Existing legacy setters and map editing routines are preserved.
- Brush shape no longer implicitly changes editing mode. Existing terrain
  radius/strength limits (30/128) and attribute radius limit (120) are applied
  on mode transition; size is clamped via existing setters. UI sliders read
  actual limits and radio buttons read actual brush state.
- Single-texture brush now supports the legacy Only blank tiles option.
  Existing erase, water height and attribute flags are retained. The existing
  absolute-Z restriction for flag 8 remains.
- Workspace Terrain tools button focuses the ImGui panel. Advanced terrain
  settings and advanced attributes/spawns intentionally still open MFC.
- F12 and explicit legacy panel access still refresh the visible legacy
  page. Passive state mirrors do not invoke button message handlers. Legacy
  texture multi-selection and event-ID slider are not fully synchronized.

## Install after previous two stages

Close WorldEditor and debugger. In the existing repository:

~~~powershell
node --test .\tools\imgui-map-files.test.js .\tools\imgui-map-display.test.js .\tools\imgui-terrain.test.js
if ($LASTEXITCODE -ne 0) { throw 'Source regression failed' }
node .\tools\install-imgui-terrain.js "$AC" --check
if ($LASTEXITCODE -ne 0) { throw 'Terrain preflight failed' }
node .\tools\install-imgui-terrain.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Terrain install failed' }
~~~

Rebuild WorldEditor Debug x64 only, retain old EXE and DLL. Backup and
hash-guarded restore use the same contract as the preceding two installers.
Do not rerun old modern-ui/asset-workspace staging over these changes.

## Native acceptance

Use a disposable legacy map and Jolt map. Switch repeatedly among object,
height, texture, water and attribute modes; change brush radius, strength
and shape; exercise wheel/key commands without the MFC map bar appearing.
Verify the actual painted result and undo/redo. Test erasing and blank-only
painting on occupied/empty tiles. Verify switching shape does not arm a brush
or change attribute mode. Check attribute radius 120 and terrain clamp to 30.
Check F12/advanced panel fallback and re-enter a modern tool. Verify collision
invalidation after height edits, map save/reload and current Jolt playtest.
Native Windows compile/runtime and full texture management, asset registry
loading, legacy spawns, effect/animation editors and final MFC removal remain
open. Tests reconstruct relevant source anchors rather than claiming a native
GUI run.
