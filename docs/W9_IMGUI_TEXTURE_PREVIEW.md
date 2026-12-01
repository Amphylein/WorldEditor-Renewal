# W9 — Terrain texture preview

After W9_IMGUI_PROPERTY_CREATE. The terrain palette shows 56-pixel
thumbnails next to each texture, clicking the image toggles the draft
selection, and hovering the image/name shows a 224-pixel preview and
full resource path. The current texture-set selection has a 144-pixel
preview and the properties dialog has a 224-pixel preview. Aspect ratio
is retained, unavailable textures show N/A. No extra image copy,
disk reload, texture cache, or resource ownership is added; the
existing engine-owned DX9 texture is borrowed during the current render.
The existing ImGui DX9 renderer consumes the draw list. Commands still
execute outside rendering. Only visible items query the texture size.

Add-texture paths are not previewed until the image is added to the set.
The native texture alpha is displayed (unlike the opaque old DevIL
preview). Device reset/map switch behavior and actual image rendering
require Windows acceptance. No change to brush, texture indices, Jolt,
or map save.

    node --test .\tools\imgui-texture-preview.test.js
    node .\tools\install-imgui-texture-preview.js "$AC" --check
    node .\tools\install-imgui-texture-preview.js "$AC"
    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -Install -Launch

Verify thumbnails, hover, image-click selection, missing textures,
scroll/filter, edit-dialog preview, map reload/switch, F12, resize and
device reset, and both legacy/Jolt painting. Source tests only.
