# W9 — Sky gradient bands

After W9_IMGUI_ENVIRONMENT_EXPORT. Upper and lower sky bands can be added,
selected, edited (two RGBA colors) and removed, with at least one band
retained and a maximum total of 255. Zero-band skies can be initialized.
New bands inherit the neighboring color, or a blue sky default.
The manager validates the original vector and counts, map identity,
all colors and texture mode before constructing and swapping a new
vector. Avoids the legacy lower-gradient insertion out-of-bounds copy.
The exported MSENV includes the applied bands through the existing
verified writer. No physics change.

Applying one environment group now refreshes that group only. Other
drafts are preserved. Failed applies retain drafts for correction;
global Reload controls refreshes groups, textures and gradients.
Pending or stale gradient drafts block export.

    node --test .\tools\imgui-environment-gradient.test.js
    node .\tools\install-imgui-environment-gradient.js "$AC" --check
    node .\tools\install-imgui-environment-gradient.js "$AC"

Native acceptance: add upper/lower bands from empty and existing layouts,
edit both colors, remove a nonfinal band, switch mode, export/reopen,
verify separate pending group edits survive applying one group. Loading
an alternate environment in ImGui and blend controls remain pending.
Source contract tests only.
