# W9 — multi-texture brush palette

Install after W9_IMGUI_TEXTURES. Replaces the single-texture dropdown
with a filtered, checkbox-based palette. Select visible, clear selection,
paint selected, erase selected, and only blank tiles are explicit actions.
The current engine brush selection is read from the map accessor; draft
selection is separate until armed. Engine random distribution and selective
erase remain unchanged. No texture indices are reordered.

The request copies indices and filenames, checks map generation, map and
set identity, count, sorted unique byte indices (1..255) and resource
identity before switching mode. Empty selection is disabled. Texture set
changes reset the draft to valid active indices or the first texture.
The installer accepts the exact plain, diagnostic and mixed widget
anchors created by the earlier stages. Backups and hash-checked restore
are unchanged. No DLL update or new file format.

    node --test .\tools\imgui-texture-palette.test.js
    node .\tools\install-imgui-texture-palette.js "$AC" --check
    node .\tools\install-imgui-texture-palette.js "$AC"
    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -Install -Launch

Windows acceptance: select two distinct textures, paint random mixture,
erase only one, blank-only brush, filter/clear/select visible, switch maps
and add a texture, verify actual active selection and Jolt playtest.
Native Windows build and rendering are not verified here. Legacy MFC
texture-list selection is not mirrored, and full removal of fallback
terrain panels is pending. Whole-map base texture initialization remains
out of scope.
