# W9 — Native property creation

Install after W9_IMGUI_TEXTURE_PALETTE. Assets gains Create property,
supporting building (.prb), tree (.prt), effect (.pre), dungeon block
(.prd) and ambience (.pra, one sound per new property). Existing resource
paths are entered directly; existing folders under Property are used.
Tree size/variation, building shadow and basic ambience controls are
included. No native file picker or MFC tree command is used.

The editor validates the folder components and rejects reparse directories,
existing destinations, invalid extensions and missing resources. It uses
the existing YPRT format, allocates a unique positive CRC compatible with
the old signed parser, round-trips via CProperty and the type-specific
native reader before writing. SafeFileOutput publishes with no overwrite.
The new file-mode registry insertion refuses existing/reserved CRCs and
takes ownership only on success. A failure after publication leaves the
file intact and reports the partial state; restart and inspect before
retrying. The ImGui asset catalogue refreshes after success.

Existing property editing, deletion, directory creation, multiple sounds,
disk rescan and full MFC startup loader replacement remain separate work.
New assets are not automatically placed or assigned Jolt bindings. No
collision generation or GR2 conversion occurs in this dialog. The old
tree may not show newly created entries until editor restart.

    node --test .\tools\imgui-property-create.test.js
    node .\tools\install-imgui-property-create.js "$AC" --check
    node .\tools\install-imgui-property-create.js "$AC"
    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -Install -Launch

Windows acceptance: create one of each type in an existing test folder,
cancel, reject duplicate name, traversal, missing/wrong resource, verify
native preview and placement after creation and restart, check generated
CRC persists, and ensure existing properties/collision bindings are
unchanged. For Jolt buildings use the existing collision generation and
placement workflow. No native compile or parser runtime claimed from
the source-only tests.
