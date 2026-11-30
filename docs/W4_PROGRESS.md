# W4 progress — collision preview and viewport bridge

Date: 2026-11-30.
Base: 1d7c3c5c57ef411458bc9bfe9c84abf180ab4cd2.
Implementation commits:
- 37a08c115eadfd1f3ec96a70fd3bad7c1c29f3db — local shared-reader bridge and wireframe
- 4a85cfe4cdac1597d611e55ca085bc505bdc51b2 — map-scoped viewport snapshot

Inspected actual shared codec and facade at private AC_work ea688bfc.
No private sources, SDKs or assets copied. No deployment.

## Implemented source interfaces

- native/CMakeLists.txt builds AmphyEditorCollisionDump against a locally
  supplied M2PhysicsLib. M2PHYSICS_ROOT is a checkout path.
- native/CollisionDump.cpp calls the common reader with bounded limits,
  emits versioned JSON (hash, assets, shapes, instances, transforms),
  uses classic locale and float max_digits10, Windows wide path entry.
  It never writes collision source files.
- tools/collision-geometry.js expands the shape local transform followed
  by the instance transform, full dimensions converted to half extents.
  Triangle edges exact to the numeric input; analytic sphere/cylinder
  wireframes are sampled display approximations. Box/plane thickness
  clamp follows the currently inspected shared facade. No map origin,
  no unit conversion, no physics simulation.
- tools/collision-preview.js invokes an explicit local executable without
  shell, timeout and stdout cap, writes a new .html or .aclines only.
- tools/collision-preview-html.js offline Canvas wireframe with orbit,
  pan, zoom and independent Ground/Blocker/Both role visibility.
- tools/collision-overlay-format.js writes AMPHYLINES 1 with map name,
  scene hash, explicit render-Y choice, count and role/XYZ line tuples.
  This is a debug interchange format, NOT a new collision format.
- DataCtrl/CollisionOverlay.h validates header, map key, hash syntax,
  roles, coordinates, count and trailing content. Failed read leaves
  previous output unchanged. CSceneMap loads via file dialog, checks
  map name and renders with existing RenderLine3d when Object Collision
  is enabled. Map manager generation invalidates on LoadMap and
  CreateNewOutdoorMap. Manual clear shortcut. No project mutation.
- MapManagerAccessor.h/.cpp and SceneMap.h/.cpp updated; new header
  registered in vcxproj.

## Actual verification

PASS — isolated V8 test execution with assertion shim, reloaded exact
remote JS files from implementation commit 4a85cfe4:
19 collision geometry/HTML assertions and 7 overlay-format assertions.
Tested rotated local and instance translations, all five shape kinds,
multiple instances, missing asset, invalid index, reserved role,
invalid quaternion, line limit, map-name/path rejection and explicit Y flip.
This is not a full Node CLI process/FS test.

PASS — actual portable C++20 parser test, GCC Debian 14.2.0-19 on Linux:
  g++ -std=c++20 -Wall -Wextra -Werror -pedantic -fsanitize=address,undefined -g tests/collision-overlay.cpp -o test-overlay
  ./test-overlay
Exit 0. 11 assert statements, including invalid count/role, truncation,
trailing data, non-finite/out-of-range coordinate and unchanged old state.
Local test sources verified against remote Git blob SHAs:
  CollisionOverlay.h 54f8d8c387b97dd82576296aadb7cdba8b4ef5c3
  collision-overlay.cpp 6d50084a49070dd3fe17fded3b3b831554f24885

## Remaining gates and design limitations

- BLOCKED/MANUAL: actual native shared-codec bridge build requires local
  AC_work dependencies. Native Windows MFC build and actual GUI still open.
- MANUAL: real WoW-derived and converted MDATR assets, rotated
  boxes/cylinders/meshes, stacked floors, local vs world Y convention.
  Compare against Ducky and actual runtime; preview uses converted MDATR
  via existing converter, not independent legacy MDATR geometry.
- MANUAL: verify scene map rendering state, depth, camera, key dispatch,
  modal focus, cancellation and reset. The debug path uses existing
  per-line rendering, capped to 10000 lines; performance unmeasured.
- Debug snapshots are not automatically refreshed when objects or terrain
  change. Map-name match and generation are not scene-hash verification.
  Do not feed snapshot geometry into physics, server_attr or map saving.
- Source path lengths, ABI, renderer compatibility and existing W2/W3
  runtime gates remain. No release claim.
- Next W4: native build and visual acceptance; bind live object-level
  asset overlays, share transform with actual render instance, compare
  original MDATR independently, cache by asset/hash/cell, GPU line batches.
- Next W5: use actual common physics facade for placement and raycasts
  with explicit XYZ/anchor mode. W6 requires validated full-map snapshot
  and terrain/cell compiler. W7 server_attr rules remain separate.
- W11 quest areas, W12 discovery/achievements and W13 MCP still planned.
