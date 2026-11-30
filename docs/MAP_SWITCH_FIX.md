# Map switching: terrain ownership fix

2026-11-30: local WorldEditor_Modern_x64 crash switching maps, stack
CMapOutdoorAccessor::Destroy -> CMapOutdoor::Destroy ->
CTerrain::DestroySystem -> CDynamicPool<CTerrain>::Delete, AV read
0xFFFFFFFFFFFFFFFF.

Source finding: the editor allocates CTerrainAccessor using new and deletes
its terrain vectors directly. The shared client async ProcessMapLoadQueue
instead allocates CTerrain from the static pool and adds it to the same
vector. Thus the editor can delete a pooled object while the pool retains
ownership; subsequent pool destruction deletes it again. The same object
can also be incorrectly treated as a CTerrainAccessor by editor code.
This is a demonstrated source ownership conflict, not a local heap dump.

AC_work dependency: c7ef750c9a5998d1309ddb55aa5f488d1347655d
makes QueueMapCell virtual without changing client behavior.
The editor overrides QueueMapCell with synchronous LoadTerrain/LoadArea,
preserving its derived object types. Cancel loader before editor deletion;
assert no pending client terrain queue. Also restore the garbage-access
flag on all exit paths, including early timer returns.
Do not globally disable client streaming or suppress invalid deletes.

## Local install
Close the editor. In a VS x64 Developer PowerShell, fetch the
feature/amphy-world-editor branch and run tools/Apply-MapSwitchFix.ps1
with -AC "$env:USERPROFILE\Desktop\AC_work-editor-test". It modifies
only GameLib/MapOutdoor.h, WorldEditor/DataCtrl/MapAccessorOutdoor.h
and .cpp using checked anchors; preserves the new-map/UI and SDK overlay.
The script creates backups in a unique directory. Do not mix the changed
header with old binary objects: rebuild the complete x64 Debug dependency
closure of the staged WorldEditor.vcxproj. For fresh staging use the
matching AC_work dependency above or run the local installer after staging.

## Acceptance pending
Native build and debugger test on the user's Windows machine:
- Original multi-sector map -> new 1x1 map -> original -> new (repeat 10x).
- Move across multiple terrain sectors, edit terrain and switch maps.
- Test both modern and legacy UI, close editor, save/reopen on copies.
- No access violations, no pool double-delete, no client CTerrain instances
  in editor vectors, no stale terrain garbage state.
- Client async streaming unchanged, separately retest client.
This is not a native-tested build; do not mark complete before the tests.
