# W9 — Spawn catalogue and draft overview

Install after the corrected spawn draft stage. The draft's pending state
is named regenDraftPending/pendingRegenDraft, avoiding the existing
playtest spawn state. The original 13e28bd installer must not be used.

A one-pass read-only snapshot of the editor's existing mob and NPC group
registries supplies VNUM, localized name, level range, rank/type or group
leader and follower count. Search by name or VNUM, select an entry to
populate the record. Names are decoded as UTF-8 or Windows ACP. Unloaded
IDs remain manual and must be checked against server data. Group-group
IDs remain manual because the editor does not load that registry.
Refresh is explicit; no per-frame registry scan.

The draft overview shows a proportional map-local sector grid with
spawn rectangles and center dots. Select by clicking a marker; during
record editing, click the grid to change its center. Selected records
are highlighted. This is a schematic map, not terrain imagery or a
3D viewport. At most 5,000 markers drawn, 100,000 catalogue entries per
type, all editable rows stay in the table. No change to native spawn
areas, server code, map files or physics.

Native acceptance: catalogue search, unknown ID, group selection,
non-ASCII names, map sizes, coordinate mapping and draft export.
Native Windows build and GUI behavior still need verification.
