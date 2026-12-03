# World Editor roadmap

2026-12-03: main consolidates common W9/W10, static native object scaling and
W14 transport. See [MAIN integration](MAIN_INTEGRATION.md). Combined Windows
acceptance is open; previous individual builds are not evidence of it.

Status: 30 Nov 2026. Preserve upstream editor functionality, build on existing
map/terrain/effect/object systems, and add the shared 3D runtime in stages.
No invented percent-complete estimate.

| Phase | Deliverable | Gate |
|---|---|---|
| W1 baseline audit | Build inventory, local preflight, port plan | Native baseline/build reproduction |
| W2 x64 port | C++20/v145/MFC x64; DX9Ex client library compatibility | Debug native build, then Release x64 |
| W3 legacy fixes | Configurable workspace paths, ANSI/Unicode, pointers/counts, lifetime, save/undo | Open/edit/save/reopen legacy map; no data loss |
| W4 asset collisions | MDATR and AMPHYCOL asset-local overlay, independent geometry view | Same transformed geometry as actual client |
| W5 placement physics | Jolt picking, absolute XYZ and terrain-relative anchoring, rotations, scale policy | Stacked floors, bridge underside, placement on slopes |
| W6 map compiler | Complete map source, deterministic visual placement/collision/terrain/cells, manifest and hashes | Full map artifacts match client/server loader; isolated P6-style map |
| W7 attributes | Preserve attr.atr, server_attr semantics; explicit zones | Legacy byte/semantic tests; no XY projection blocking upper/lower floors |
| W8 playtest | Same common Jolt controller; character/avatar, spawn/debug, cell readiness | Walkable rooms/steps/bridges with actual runtime |
| W9 UI modernization | Property inspector, asset search, collision layers, diagnostics, optional later ImGui | Existing map/effect/animation operations preserved |
| W10 stabilization | Large-map memory/time, undo/redo, save recovery, repeatable native builds | Regression matrix, no release without runtime acceptance |
| W11 quest areas | Visual 3D zone editing, quest catalogue and binding, controlled patches | Server dispatch, isolated quest compile, enter/exit tests |
| W12 exploration | Persistent discovery, achievements, client notifications/map reveal | Idempotent reward/persistence tests, relog and instance lifecycle |
| W13 MCP | Shared editor command API, read-only MCP, preview/apply transaction tools for map/effect | Schema, permissions, rollback, undo, adversarial input, no arbitrary code |

W1 and W2 are only partly done; W3 started with legacy per-file save safety and collision record lifetime fixes. W4 started with the shared-codec dump bridge, standalone wireframe and map-scoped MFC snapshot import. W5–W7 first integrated source candidate exists (see W5_W7_PROGRESS.md); native Windows and actual runtime gates remain open. W8 onward planned. W11–W13 depend on
validated map/runtime contracts and are separate from active physics work.
Design shared commands and stable IDs from W3 onward, do not bolt MCP on
as mouse automation. No mass rename or new UI framework before baseline
functionality works. The build helper now builds the local Jolt DLL and native map compiler against the authorized checkout. No successful native build is claimed.

## Source entry points (original fork)
- WorldEditor.vcxproj, StdAfx.h: MFC/SDK/client dependencies.
- DataCtrl/MapManagerAccessor.{h,cpp}: map load/save, object placement,
  terrain refresh, selection, collision export, undo hooks.
- DataCtrl/MapAccessorOutdoor.cpp: areas/terrain save, picking.
- DataCtrl/MapAccessorTerrain.cpp: attr.atr, terrain files.
- DataCtrl/MapAccessorArea.cpp: object data and collision export.
- DockingBar/MapFilePage.cpp, MapAttributePage.cpp, MapObjectPage.cpp:
  existing UI commands.
- Scene/SceneMap.cpp: input, update, render, picking.
- Scene/SceneEffect.cpp, SceneEffectGizmo.cpp, DataCtrl/EffectAccessor.cpp,
  DockingBar/Effect*Page.cpp: effect editing.
- DataCtrl/ObjectAnimationAccessor.cpp and DockingBar/ObjectAnimationPage.cpp:
  animation authoring.
- DataCtrl/UndoBuffer.cpp, MapManagerUndo.cpp, MapAccessorUndo.cpp:
  integrate command transactions with existing undo, do not assume undo covers
  all operations before tests.

## W2/3 first review targets
Remap all 12 project refs from local solution, not hardcoded GUID copies.
TerrainLib -> PRTerrainLib. Build /MTd compatibility; correct DLL architecture,
#pragma comment libraries, old SDK headers, x64 LPARAM/DWORD pointer casts,
MFC resources and project reference settings. Compare fork EterBase/Filename.h
with local file; selectively adapt only necessary functionality.
Review original D: paths, hardcoded output, legacy fixed-size buffers and
unchecked token counts. Original SaveCollisionData uses fopen wb, emits M2CD,
iterates every area, and does not consistently propagate failed area saves.
Don't replace originals without a recoverable export path and fixture tests.


## Vegetation follow-up (V1–V10)

See [SpeedTree fix and SDK 4.1 guide](SPEEDTREE_FIX.md) and the [shared vegetation roadmap](https://github.com/Amphylein/AC_work/blob/feature/advanced-3d-physics/README_VEGETATION.md). V1 can unblock W3; V2–V10 follow the playable 3D physics and map pipeline. No SDK replacement or modern vegetation renderer is implemented yet.

## W9 staged UI migration
See [W9_MODERN_UI.md](W9_MODERN_UI.md). W9.1–W9.3 first source candidate, W9.4 read-only hierarchy/inspector, W9.5 property search, W9.7 basic brush tools, W9.8/10 build and physics controls. W9.6 gizmos, W9.9 full timeline, W9.11 W8 integration, W9.12 removal of MFC remain open. Local native build and GUI acceptance pending.


## W8 implementation checkpoint
Shared ground-controller playtest, precise multi-floor spawn, orbit/zoom and ImGui diagnostics source candidate published; see [W8_PLAYTEST.md](W8_PLAYTEST.md). New-map ImGui Jolt selection implemented. Native Windows acceptance, animated Metin2 avatar, camera collision, detachable asset preview and complete legacy replacement remain open. No server runtime acceptance implied.


## 2026-12-03 — transport, quest and encounter expansion

The same-map transport source candidate is tracked separately in
[W14_TRANSPORT_ROUTE_TEST.md](W14_TRANSPORT_ROUTE_TEST.md). It uses the
existing M9 shared transport implementation from the private physics checkout,
not a new independent runtime. Native acceptance remains open.

| Milestone | Scope | Gate |
|---|---|---|
| W14A | Transport route authoring, JSON round-trip, physical test deck | User: native draft/ride/elevator PASS; real map contact FAIL, W14B addresses |
| W14B | Visible GR2 transport, embedded animation mapping, contact pause/resume, draft v2 | Source candidate; Windows and actual zeppelin acceptance OPEN ([guide](W14B_GR2_TRANSPORT_VISUAL.md)) |
| W14B follow-up | Shared canonical JSON loader, multiple routes, Catmull-Rom/arc-length, acceleration, rotations | Same config and shared route output in editor and server |
| W14C | Real imported ship/zeppelin models and compound kinematic collision, boarding/exit, walking/jump | Visual and collision transforms agree, no duplicate static collision |
| W14D | Flight taxi paths and transport events, game/packet/passenger integration | P6/P7/P8 and two-client authoritative acceptance |
| W15 | Data-driven quest engine and visual quest/dialog/chain editor, retain existing Lua quests | Server-authoritative quest persistence, validated content and regression |
| W16 | Dungeon/encounter engine, boss phases, triggers, telegraphs, visual designer | Instance lifecycle, gameplay safety, end-to-end multiplayer tests |

Recast/Detour remains a separate navigation milestone, not a prerequisite for
fixed transport routes. Cross-map and cross-core transport are deliberately
deferred. No production deployment until required gates pass.
