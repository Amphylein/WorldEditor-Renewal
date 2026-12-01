# W9 — New map creation entirely in ImGui

Incremental source candidate after ImGui terrain and asset catalogue.
No native Windows build or GUI acceptance claimed.

- The existing Create map modal now also lists existing TextureSet .txt
  files and .msenv environments in the exact directories expected by
  the map loader. Explicit resource selections, supported filename
  validation, size limits and refresh are in the same ImGui modal.
- A value-owned deferred request carries both names. The map backend
  receives them directly and revalidates canonical path, extension,
  regular file and texture set header before any map directory is created.
- Existing staged creation, no-overwrite publication, blank sector
  writer, Jolt marker and binding format are unchanged. The open map
  is not automatically replaced or saved. The new map is opened explicitly.
- The legacy overload retains its original MFC resource dialogs for F12
  fallback. The modern overload does not invoke them; it returns status
  text rather than opening LogBox for success/failure of map creation.
- Removes the remaining hidden file-button WM_COMMAND dispatch helper.
  Other legacy specialist and backend dialogs remain.
- Resource listing is bounded to 20000 directory entries / 2000 eligible
  files per directory and supports the existing ASCII filename policy.
  No disk import, environment creation, or texture set editing in this slice.

## Install

Close editor and debugger. After preceding four ImGui installers:

~~~powershell
node --test .\tools\imgui-map-files.test.js .\tools\imgui-map-display.test.js .\tools\imgui-terrain.test.js .\tools\imgui-assets.test.js .\tools\imgui-new-map.test.js
if ($LASTEXITCODE -ne 0) { throw 'Source regression failed' }
node .\tools\install-imgui-new-map.js "$AC" --check
if ($LASTEXITCODE -ne 0) { throw 'New map preflight failed' }
node .\tools\install-imgui-new-map.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'New map install failed' }
~~~

Rebuild WorldEditor Debug x64. Keep current Jolt DLL and working EXE.
Hash-guarded backups/restore follow the previous installers.

## Windows acceptance

- Create disposable legacy and Jolt 1x1 maps with valid texture and
  environment selections. Confirm no MFC file chooser appears; verify
  current map and assets are unchanged until explicit Open map.
- Cancel with incomplete resources; no folder is created. Try duplicate
  name, invalid name, missing resource, malformed texture set and excessive
  Jolt sector count. Verify existing folder is unchanged.
- Open created maps, paint terrain, save/reopen, prepare Jolt and play.
  Confirm legacy fallback still creates a map through its old dialogs.
- Compare generated map files and Jolt binding/marker to previous creation.
- Test modal focus and keyboard input, including no scene editing through
  the modal and cancellation during physics preparation.

Source anchors were checked against actual repository map backend and
reconstructed file-workspace source (LF/CRLF/mixed, repeat installation).
Native runtime and full MFC removal remain pending.
