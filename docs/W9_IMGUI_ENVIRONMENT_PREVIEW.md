# W9 — Native environment preview

After W9_IMGUI_PROPERTY_FOLDERS. The Workspace Environment button opens
an ImGui environment panel instead of the legacy MFC page. Six independent
draft groups: background directional lighting, material colors, fog
(including density flag and distances in meters), color filter, wind,
and lens flare controls with existing texture. Apply preview is deferred;
reload controls/group discards draft changes, not applied previews.
The group snapshot, map generation, map name, environment name and
workspace are checked before mutation. Finite values, color bounds,
direction length, fog range, and existing flare path are checked.
Wind random updates its own field rather than the old strength setter.
Render patch refresh avoids the manager's collision snapshot invalidation.
No Jolt DLL or collision-data changes.

Preview only: the legacy MSENV writer loses character light and some
alpha fields, omits density fog, and the engine loader does not read
wind. A verified persistence migration is still required. Save Map does
not save these environment changes. Character light, blend modes,
skybox faces/gradients, cloud textures, flare texture selection, save
and load are remaining work. F12/legacy tools retained during migration.
No undo of applied previews is provided; reload the map for disk state.

    node --test .\tools\imgui-environment-preview.test.js
    node .\tools\install-imgui-environment-preview.js "$AC" --check
    node .\tools\install-imgui-environment-preview.js "$AC"

Native acceptance: test groups separately, invalid fog/direction,
separate wind fields, flare with valid existing texture, reload draft,
map switch, resize, F12, Jolt playtest without recompiling physics.
Source tests do not establish native build or rendering behavior.
