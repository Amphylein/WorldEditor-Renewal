# W9 — Registry-backed ImGui asset catalogue

Source candidate after W9_IMGUI_TERRAIN. No native Windows build or GUI
acceptance claimed. No new source content from the private client is
published; only a minimal checked header insertion is staged locally.

- ModernCollectAssets now enumerates registered engine properties instead of
  traversing the hidden MFC CTreeCtrl. The visitor is read-only and bounded
  by the catalogue consumer; the UI retains copied CRC and path strings,
  not property pointers.
- Retains the five property extensions supported by the legacy tree.
  Uses the full registered filename/path for searching and sorts by path
  with CRC tie-breaker. Duplicate CRCs are resolved by the existing registry.
- Stale or invalid CRC selection is rejected before changing editing mode or
  cursor. Preview and physics placement remain on their existing paths.
- The existing MFC tree loader still registers properties on startup.
  Registry loading, refresh from disk, creation/edit/delete of properties,
  and empty directory management still need migration before MFC removal.
  Refresh catalogue refreshes the registered snapshot, not disk registration.
- The new inline visitor is inserted locally in GameLib/PropertyManager.h.
  It adds no data members, changes no DLL interfaces or map formats and
  does not alter registration semantics. Do not mutate the registry while
  visiting; use on the editor UI thread only.

## Install

Close editor and debugger. Use the existing AC_work-editor-test setup.

~~~powershell
node --test .\tools\imgui-map-files.test.js .\tools\imgui-map-display.test.js .\tools\imgui-terrain.test.js .\tools\imgui-assets.test.js
if ($LASTEXITCODE -ne 0) { throw 'Source regression failed' }
node .\tools\install-imgui-assets.js "$AC" --check
if ($LASTEXITCODE -ne 0) { throw 'Asset preflight failed' }
node .\tools\install-imgui-assets.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Asset install failed' }
~~~

Rebuild the editor and its referenced client libraries if required by the
changed header. Preserve the working executable and existing Jolt DLL.
The checked installer creates hash-guarded backups of all touched files;
restore this stage before rolling back earlier stages.

## Windows acceptance

Compare registered assets and CRCs with the retained legacy tree (tree,
building, effect, ambience, dungeon-block). Search paths with duplicate
filenames, select preview, place and undo in both legacy and Jolt maps.
Refresh after a property is created/deleted in the old editor; stale CRC
must not arm a cursor. Test empty catalogue, many properties, map switch,
object selection and F12 fallback. Verify no change in placement,
collision or playtest behavior.

Anchors were checked against the authorized private client header and
public editor sources with the prior object/asset patches reconstructed
(LF/CRLF/mixed, repeat installation). The committed test uses a small
synthetic registry header, not a native client build.
