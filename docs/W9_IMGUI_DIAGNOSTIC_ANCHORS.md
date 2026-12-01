# W9 — diagnostic wrapper compatibility fix

The Windows preflight reported a missing terrain brush anchor in
ModernUI.cpp. The earlier install-editor-diagnostics stage transforms
Button, MenuItem, Selectable and Checkbox calls to AmphyEditorDiagUI
wrappers. The incremental installers had expected only the original
ImGui calls.

The common patch function accepts both exact spellings, preserves wrappers
when replacing a wrapped anchor, and refuses duplicate/unknown anchors.
Mixed files are supported (prior incremental installs inserted plain
widgets). Terrain, asset catalogue and new-map creation use the same
corrected patch helper. Backups and preflight remain unchanged.
The asset guard also preserves the existing ChooseAsset(0) select/move
sentinel instead of rejecting it as an invalid CRC.

Run from WorldEditor-Renewal after git pull --ff-only, with the editor closed:

    node --test .\tools\imgui-map-files.test.js .\tools\imgui-map-display.test.js .\tools\imgui-terrain.test.js .\tools\imgui-assets.test.js .\tools\imgui-new-map.test.js .\tools\imgui-diagnostic-anchors.test.js

Resume with install-imgui-terrain.js <AC_work-editor-test> --check, then
install, followed by assets and new-map. No need to undo the successful
map-files and map-display stages.

The diagnostic transformation and exact anchor replacements were tested
in a JavaScript isolate, including CRLF and repeat installation. Native
MSVC build and the user's actual staged checkout remain unverified.
