# W9 — Property folders

After property edit. Browse one directory level at a time under Property,
refresh, navigate to parent, create a validated child, or explicitly
remove the current empty directory. Root cannot be removed. No recursive
deletion, reparse directories or unsupported path components. Directory
listing is bounded (20,000 scanned, 2,000 listed). The selected folder
is prefilled in new property and variant dialogs. Registry and CRCs
remain unchanged. Existing MFC tree may require restart.

Actual property-file deletion remains deliberately disabled. CRCs may
be referenced by maps outside the current editor tree or by collision
bindings. Empty-folder removal uses RemoveDirectoryA, which refuses
nonempty directories; it is not property deletion.

    node --test .\tools\imgui-property-folders.test.js
    node .\tools\install-imgui-property-folders.js "$AC" --check
    node .\tools\install-imgui-property-folders.js "$AC"

Native acceptance: create/browse/refresh folders and defaults, reject
duplicate/invalid names, nonempty removal and root removal. Source
contract tests only; Windows build/runtime still required.
