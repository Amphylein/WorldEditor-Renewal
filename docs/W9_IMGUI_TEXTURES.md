# W9 — ImGui texture set management

Source candidate after W9_IMGUI_NEW_MAP and the diagnostic-anchor fix.
No native build/runtime result claimed.

The Terrain tools workspace gains a Texture set management section with
current set filename, number of entries, selected index, and a native
ImGui property dialog. Existing entries can be edited in place (U/V
scale, U/V offset, splat flag and begin/end raw height with meter display).
Add texture accepts an existing image resource path and appends a slot.
The deferred dispatcher validates map generation, name, set filename,
count, original slot identity, finite values, limits, duplicate resource
names and a loaded D3D texture before calling the existing texture APIs.
No raw GPU pointer is retained by the UI. Cancel makes no changes.
Save Map persists the existing shared TextureSet as before.

Deliberately no delete/reorder: byte-valued tile map indices would shift
and affect other maps that reference the same set. The old delete handler
was commented out for good reason. Index-safe deletion/remapping needs
a separate audited disk migration. Multi-texture brush selection and
whole-map base texture initialization remain separate migration work.
File input currently uses a typed/pasted image path, not a browsing tree.
Changes are not integrated into the existing map undo buffer.

## Install

Close editor/debugger, after the five prior W9 stages and their fixes:

    node --test .\tools\imgui-textures.test.js
    node .\tools\install-imgui-textures.js "$AC" --check
    node .\tools\install-imgui-textures.js "$AC"

Check exit code after each command. Then use the user-confirmed vswhere
build helper, preserving the existing live physics DLL:

    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -Install -Launch

## Native acceptance

Use a disposable TextureSet and map (shared sets affect other maps).
Test edit/cancel, scale/offset/splat/height controls, invalid or missing
image, duplicate path, maximum 255 textures, adding then painting, save
and reopen, map switch, Jolt playtest and F12 fallback. Verify indices
and old tile.raw are not shifted, compare rendering and saved TextureSet.
The installer uses exact checked source anchors and backups. Tests are
source contracts, not actual D3D rendering tests.
