# W9 — Environment load and blending

After environment gradient. Load existing environment lists at most 2,000
plain MSENV files under D:/ymir work/environment (20,000 entries scanned).
Select a file, confirm discard of applied and unapplied previews, then
Load and assign environment. Save Map persists the new reference. No file
is overwritten. The editor checks bounded file structure and native parse,
serialized finite fields, gradient layout, blend values, scales, fog and
image resources before replacing the current environment. Header validation
is conservative: standard separate-line braces, ASCII file basename, max
1 MiB. Other legacy scripts may be refused. This is not a full grammar or
malicious-input parser; use trusted project scripts.

Filter source/destination D3D9 blend factors are selectable. Standard
factors 1–10 plus source alpha saturation (source only). Rare legacy
factors outside these ranges require conversion. Sky/cloud clearing and
missing texture cache lookup are fixed in the native renderer; empty
diffuse skies clear prior geometry while retaining cloud refresh. Main
flare requires a texture while enabled. Gradient count overflow refused.
No physics changes. Shared engine source changes require native build.

    node --test .\tools\imgui-environment-load.test.js
    node .\tools\install-imgui-environment-load.js "$AC" --check
    node .\tools\install-imgui-environment-load.js "$AC"

Native acceptance: load valid existing files, reject malformed/missing
files, cancel discard confirmation, switch textured and diffuse skies,
clear cloud, compare blend modes, Save As, assign/save map/restart.
No native runtime verification in source-only tests. Save As deliberately
does not overwrite existing scripts. F12 fallback remains until overall
MFC parity and native acceptance.
