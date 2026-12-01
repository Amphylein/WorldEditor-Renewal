# W9 — Monster and spawn draft editor

After optional environment. Open Monster / spawns in Workspace. Read
regen.txt from the loaded map, or start an empty draft. Edit or add m/ma,
g/ga, r/ra records (monster/NPC, group, group-group), including center
and half sizes in meters, Z section, direction, respawn time, count,
legacy percent and aggression. Remove/restore editable records.
Other lines, comments, exceptions, anywhere spawns, unsupported
suffixes and rows with extra columns remain read-only and byte-preserved.
Unchanged records retain the original time representation. The current
server ignores the percent field; it is retained, not a probability control.

Export under a new name (default regen_amphy.txt). Original regen.txt
is never changed, and existing output is never overwritten. Validates
source bytes, map identity/generation, map bounds, count and time for
changed/new rows only. Existing opaque/untouched lines are preserved,
not server-validated. Numeric VNUMs require review against mob/group
data. 4 MiB/20k line limits, 1..1000 count, 1s..24h for edited records.
Source and candidate paths local to loaded map. No automatic server
deployment. Native editor's old SaveMonsterAreaInfo is a no-op; this
patch does not activate the lossy legacy writer.

The overlay toggle displays existing loaded native monster areas,
not draft edits. Live marker synchronization, viewport placement,
mob/group catalogue, other regen types and publishing reviewed
candidates are remaining steps. No physics or server code changes.
Native Windows compile/runtime not yet verified.

    node --test .\tools\imgui-spawn-draft.test.js
    node .\tools\install-imgui-spawn-draft.js "$AC" --check
    node .\tools\install-imgui-spawn-draft.js "$AC"

Test with a disposable map including comments, m/g/r/e/s rows, CRLF
and mixed time syntax; edit/add/remove, export, compare untouched
lines byte-for-byte; reject stale source, invalid bounds and existing
filename; verify original unchanged and overlay display.
