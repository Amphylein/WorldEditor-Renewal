# W9 — Workflow 2 gallery and console

After corrected workflow2. Asset library supports list or thumbnail grid,
adjustable tile width, 256 value-owned thumbnail entries of up to 160
projected raw triangles each. A successful existing independent GR2 model
preview populates the cache; a grid browse does not bulk-decode resources.
Existing optional automatic preview remains opt-in because the older
Granny resource preview could access released file sections. These are
untextured wireframes, not material/bone-correct screenshots. Refresh
catalogue and clear thumbnail cache invalidate cached representations.
Selected preview reports processed mesh/vertex/face counts and raw sample
bounds (bounded and not necessarily complete). Preview window can dock.

Tools > Editor console tails the current existing diagnostic log (read-only,
last 256 KiB / 2,000 lines, optional once-per-second refresh). Filter text,
warning/error-like keywords and copy the filtered text. Severity is a
keyword heuristic. No change to log writer, map format or physics.

Native acceptance remains required; no new bulk decoder or server changes.
    node --test .\tools\imgui-workflow2-gallery.test.js
    node .\tools\install-imgui-workflow2-gallery.js "$AC" --check
    node .\tools\install-imgui-workflow2-gallery.js "$AC"
