# W9 — Verified MSENV Save As

After environment sky. Export a new filename (ASCII letters, digits,
underscore, hyphen; no extension) under D:/ymir work/environment.
Optionally assign the new environment to the current map. Save Map
after assignment to persist the reference. Existing scripts are never
overwritten. Applied values only; uncommitted drafts block export.
No automatic assignment unless requested.

The native supported fields are serialized using locale-independent
float precision, separate character/background light colors and alpha,
density fog, filter blend factors, sky faces, gradient levels and colors,
cloud and flare settings, Reserved and optional Wind. The common
direction is the background direction (MSENV stores one shared vector).
The editor writes a unique staged file via SafeFileOutput, reads it
through its native parser into initialized data, compares the complete
supported serialized state, then publishes via MoveFileExW without
replace. Failure cleans up its own staging file. Unknown source script
fields/comments are not copied; original file remains intact.

The companion MapUtil.cpp loader accepts optional Wind Strength/Random
and rejects malformed cloud-color lengths, initializing the direction
fallback. Old clients ignore the optional Wind group unless rebuilt
with this loader change. Editor map loading resets to fresh defaults
and loads into a separate candidate rather than retaining the previous
map's values. A zero-gradient sky can now receive face paths before
switching to textured mode. Existing scripts are not rewritten.
The old MFC save routine is unchanged.

    node --test .\tools\imgui-environment-export.test.js
    node .\tools\install-imgui-environment-export.js "$AC" --check
    node .\tools\install-imgui-environment-export.js "$AC"
    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -Install -Launch

Native acceptance: export a disposable environment, compare independent
lights and alpha, fog, cloud colors/paths, wind, gradient, and flare;
reject an existing name; assign, Save Map, restart/reopen and compare
appearance. Verify original script unchanged. Load-other-environment
dialog, gradient editing, overwrite, and legacy MFC replacement pending.
Tests are source contracts; no native parser or MSVC runtime verified.
