# Map and physics contracts

Current implemented subset and build/acceptance guide: [W5_W7_PROGRESS.md](W5_W7_PROGRESS.md). The following describes the broader target architecture, not all completed features.

The legacy editor is not yet a 3D map compiler. Actual source:
CTerrainAccessor::SaveAttrMap writes sector attr.atr (magic 2634,
width/height WORDs and byte grid); CMapManagerAccessor::SaveCollisionData
writes M2CD and area collision records. MapFilePage's collision button
saves .mdc; its attribute button resets attributes after confirmation.
These are not a direct server_attr writer and not AMPHYCOL. W3 now stages these legacy files before publish and validates the attr.atr input; M2CD export rejects unsupported record kinds. These changes do not introduce a new server format or complete map-level transactions.

## One authoritative editable map
Stable map ID, project version, unit cm, right-handed Z-up, explicit map
origin, terrain sectors, visual asset references, object instance IDs,
position XYZ, quaternion, anchoring mode, collision reference/hash,
gameplay zones, spawns and transport metadata. Persist stable IDs across
save/reload and never derive them from transient vector indexes.
Use the same placement transform for model and collision. Existing legacy
area convention has Y sign differences: map adapter must normalize at one
boundary. InsertObject currently assigns terrain height to Position.z and
uses fz as height bias; RefreshObjectHeight resets Z from terrain.
Preserve old behavior for old maps, add explicit absolute placement mode
for bridges and interior floors. No accidental terrain resnap.

Use the private shared codec/controller via local library adapter or
separate local physics/compiler process. Prefer the process boundary for
the public editor fork while licensing is resolved; no private source or
SDK publication. Runtime and format integration must be coordinated with
the separate private physics project after its P5–P9 contracts are stable.
Do not invent an incompatible AMPHYCOL format. If current instance schema
lacks scale, bake it into collision and matching visual asset or reject.
Terrain collision uses the shared terrain sampling/conversion semantics,
including sector seam tests, not a second hand-written height formula.

## Compiler output
Compile from an immutable complete map snapshot, not only loaded 3x3 sectors.
Emit client settings, terrain/texture/area placement data, property/asset
references and required map resources. Emit server map/sectree settings,
server_attr and spawn/zone data as supported by actual loaders. Emit
shared AMPHYCOL assets/instances/cells and compatible manifest/scene hash,
actual map bounds, generation and coordinate origin. Validate references,
cross-cell objects, initial cell readiness, missing sidecars, invalid
positions and hashes. Stage complete output; publish only validated files
into a new build folder. No production deployment. Legacy roundtrip tests
must show no unintentional format or gameplay changes.

## Attribute semantics
Do not discard all attr bits or blindly project triangle meshes onto XY.
On legacy maps preserve current ATTR_BLOCK/ATTR_OBJECT and logical rules.
On 3D maps Jolt handles geometry; explicit map-border/no-entry rules
remain separately authoritative. Keep server_attr where the current
runtime needs legacy flags and event values, but audit each consumer,
including combat, spawns, warp, quests, PvP, NPC movement. Geometry-derived
XY blockers must not deny a valid route on another Z level. Preserve
ATTR_BANPK and other logical semantics; add true 3D volumes where needed.
The new 3D painted compiler implements the inspected server loader layout: width/height in sectrees, LZO-compressed 128x128 DWORD blocks. Each 100 cm painted client cell is expanded to 2x2 50 cm server cells; low block/water/PvP bits and high-nibble event semantics are mapped explicitly. It does not import server-only attributes. Native/actual server acceptance remains a gate.

## Acceptance
Map with two levels at same XY, doorways, steep slope, stairs, terrain
seams, objects spanning cells, nonzero map origin, PvP/quest volumes
at different Z, missing scene hash, incompatible clients, save/reload.
Compare editor vs real client/server transform and gameplay. A visual
overlay or editor-only controller test is not a two-client test.
