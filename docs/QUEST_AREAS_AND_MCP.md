# Quest areas, exploration, achievements and editor automation (planned)

These features are owner-requested later milestones, not existing runtime APIs.
Do not start server modifications in the active physics branch. Coordinate
and separately approve game-side work when the map/physics contract is stable.

## W11 — Zone authoring and quest binding
In the map viewport draw a box or polygon with minimum/maximum Z; optionally
attach to a stable static object. Start with map-local static AABB and
polygon prisms; rotated/complex/moving volumes later. Inspector: stable
zone ID (UUID), human-readable key, localized name, purpose, map/instance
scope, dimensions, priority/overlap rules, enabled flag, enter/leave policy.
Support quest trigger, discovery region, PvP protection and explicit restricted
zone as separate typed policies; overlapping regions must not conflate rules.
Persist a versioned zone catalogue independently from collision shape flags.

Quest browser: local allowed quest source root, read-only scan of .quest/.lua
and compiler metadata; search quest/state/event and show existing bindings.
Never execute Lua while importing or previewing. Parse using actual supported
quest grammar; existing file encodings and comments retained. Prefer stable
zone IDs/keys and a generated binding manifest (quest, state, event, zone)
over injecting arbitrary Lua. Optional source patch only via explicit diff,
backup/hash check and compile with actual quest compiler in isolated test
workspace. Do not silently overwrite quest sources or compiled files.

Proposed future event semantics (not existing Lua syntax):
area_enter(zone_id), area_leave(zone_id), area_discovered(zone_id).
Server event registry resolves authorized bindings; validate quest state
and map/instance identity. Evaluate committed authoritative XYZ root only,
not client-sent flags. Handle high-speed crossing (swept segment test),
overlap/hysteresis, warp/relog/reconnect policy, instance teardown and
re-entrancy; bounded dispatch, no duplicate event per movement packet.
Test two stacked floors, repeated entry/exit, teleport and relog.
Quest actions run in existing quest manager, not the editor or network bridge.

## W12 — Exploration and achievements
Define regions independently of geometric blockers; stable IDs are persistent
across display name changes and map edits. Server stores discovered IDs with
character scope by default; account-wide achievements may be explicit later.
On first valid discovery, perform idempotent transaction/unique constraint
on player/zone, persist timestamp and progress, deliver notification to client.
Achievements reference required region IDs or groups (e.g. discover every
region in a map); awards/rewards use unique completion key and transactional
grant or durable outbox. Reconnect/retry must not grant rewards twice.
Client receives authoritative discovery state, localized area title,
map/fog reveal and achievement progress; no trust in client claims.
Design migrations/versioning for old regions, map revisions and deleted keys.
Admin diagnostics are read-only by default. No live DB updates from editor.

Example: place "Ruinen – obere Kammer" above "Ruinen – Keller"; both share
some XY. Entering upper chamber fires its binding once per entry, first
visit sets discovery. Completing all 8 configured region IDs grants an
achievement exactly once, including after relog. No implementation claim.

## W13 — MCP and shared commands (map, effects, later other tools)
Build editor domain command layer before MCP; same methods used by GUI,
headless tests, CLI and agent adapter. All mutations have validated typed
parameters, stable object/zone/effect IDs, project revision, deterministic
results, undo/redo and auditable change sets. Keep engine operations on
editor main thread via bounded queue. No raw pointer or widget coordinates.

First read-only tools: project.info, assets.search, map.list_objects,
map.get_object, map.list_zones, map.raycast, map.validate,
effect.list, effect.inspect. Resource snapshots contain bounded data and
relative references, no private paths/credentials. Later preview tools:
map.plan_place_objects, map.plan_zone, effect.plan_edit, compiler.plan_build.
Use schema-checked input, explicit coordinate frame, seed for procedural
operations and limits. Return proposed diff, counts, bounds, collisions and
warnings; no write on preview.

Write phase: transaction.preview returns revision-bound plan ID and digest.
transaction.apply requires matching project revision/digest, explicit
human approval according to local permission policy, and restricted write
scope. Apply atomically to editor state, support undo, reject stale plans.
project.save and compiler.build are separate approved commands to local
sandbox outputs. Quest source patches require separate approval and compile.
No arbitrary shell, Lua execution, unrestricted filesystem, network access,
server commands or automatic production deployment.

Local-first MCP server via stdio or authenticated loopback only; default
read-only, opt-in write capabilities per workspace, tool allowlist,
rate/size/time limits, schema validation, path canonicalization and symlink
escape checks, cancellation, bounded task queue and audit log. Treat asset
names, quest comments and tool results as untrusted data, not instructions.
Never expose tokens or private source in public MCP docs/logs. External
connections and broader permissions must be explicitly configured by owner.

Example desired workflow (future): "Place 12 torches along this corridor,
space by 250 cm, align to wall, attach warm flickering effect." Agent reads
map/asset IDs and surface queries, proposes placement/effect edits, editor
shows ghost preview and validation report; after approval applies one undoable
transaction. The effect editor exposes typed particle emitter, color/scale
curve, lifetime, texture reference, light and mesh commands, not arbitrary
source edits. Export native effect formats only after readback and render
checks. Existing SceneEffect, EffectAccessor and Effect*Page are starting
points. Test GUI and MCP applying identical command -> identical project diff.
