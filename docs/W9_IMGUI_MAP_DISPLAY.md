# W9 — Native map information and viewport visibility

Source candidate after W9 ImGui map file workspace. No native Windows build
or visual acceptance claimed.

The Workspace now exposes live map metadata (map name, dimensions, base XY,
view radius, cell size, encoded maximum height, environment, physics mode) and
12 existing rendering options directly in ImGui. Checkboxes read the actual
scene/map state, not independent UI caches. The deferred command validates the
option index and map workspace, refuses changes during playtest or preparation,
and calls existing scene setters. The retained legacy file page is mirrored
only for F12 fallback; it is not the command source. Legacy collision visibility
is explicitly distinct from the Jolt overlay.

Not migrated in this slice: base XY editing (existing UpdateMapInfo can
reapply old metadata), sector navigation, environment selection, atlas,
default attribute reset, terrain initialization and height arrangement, portal
editing and safe Save As. These need individual review before removing their
legacy UI. No map format, asset, physics, or Playtest change.

## Install after map file workspace, before the next build

See W9_IMGUI_MAP_FILES.md for isolated checkout and build instructions.

~~~powershell
node --test .\tools\imgui-map-files.test.js .\tools\imgui-map-display.test.js
if ($LASTEXITCODE -ne 0) { throw 'ImGui source regressions failed' }
node .\tools\install-imgui-map-files.js "$AC" --check
if ($LASTEXITCODE -ne 0) { throw 'File workspace preflight failed' }
node .\tools\install-imgui-map-files.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'File workspace install failed' }
node .\tools\install-imgui-map-display.js "$AC" --check
if ($LASTEXITCODE -ne 0) { throw 'Map display preflight failed' }
node .\tools\install-imgui-map-display.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Map display install failed' }
~~~

Rebuild the editor once after both steps; keep previous EXE and DLL.
Rollback in reverse order using each installer --restore and its own backup.

## Windows acceptance

- Open legacy and Jolt maps. Compare all metadata to the legacy file page.
- Toggle each of the 12 checkboxes both ways. Verify actual visibility,
  including separate legacy collision and Jolt overlay. Switch maps and check
  the new panel reads current state; compare F12 fallback.
- Toggle rendering during editing; no object placement, transform, undo or
  map-content mutation is expected. Test input focus and DPI changes.
- During physics preparation and playtest, verify visibility commands do not
  alter the editing scene. Re-test current flight/no-collision/speed controls.
- Preserve working binaries; log any failed native compile or UI acceptance.

Repository hook anchors, LF/CRLF/mixed line endings, and repeated installation
of both incremental patches were checked in a source reconstruction. This is
not a native compile or an actual ImGui interaction test.
