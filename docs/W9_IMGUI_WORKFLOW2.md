# W9 — Workflow 2, first integrated UI/object/transform/asset increment

After the current object explorer including Windows macro repair.
Layout & appearance provides dock layout presets and session theme/scale.
ImGui saves its current dock state to amphy-editor-layout.ini in the
editor working directory and restores it if a valid dock node exists.
Presets arrange existing panels, not new specialist editors. Theme and
scale settings are session-local. Existing F12 fallback remains.

Object explorer Ctrl-click toggles the specific validated loaded
instance; select all loaded instances of this model is bounded to 512
and refuses before changing selection if over limit. Double-click remains
single-object focus. IDs remain sector/index addresses, not permanent.
Selected transform inspector accepts numeric relative X/Y translations
in centimeters, including groups. Existing undo transaction applies
X/Y, Z and rotation together; all target sectors must remain unchanged.
No scale or cross-sector movement is introduced.

Asset browser filters by property type, favorites, and recently armed
assets. Favorites and recent history are session-local. Single click
selects for existing preview only; double-click or Arm selected asset
activates placement. Existing property management and 3D preview are
retained. No thumbnail generation or file deletion implemented.

Source contract checks only; native Windows GUI and save/reopen
acceptance required. No physics DLL changes. Install once:

    node --test .\tools\imgui-workflow2.test.js
    node .\tools\install-imgui-workflow2.js "$AC" --check
    node .\tools\install-imgui-workflow2.js "$AC"

Then compile using build-staged-editor.ps1 -Install -Launch.

The initial 501851a source candidate was superseded before native acceptance: the workflow installer now anchors the existing modern-input armed-cursor label, uses actual panel names, and counts selection across all loaded sectors. Use the current branch version once.
