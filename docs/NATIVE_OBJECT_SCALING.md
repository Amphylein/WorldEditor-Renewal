# P0 native object scaling — native compiler staging contract

Experimental branch, paired with AC_work feature/native-object-scaling
commit 2fb82e306badcedb6ccf5680151c4cee2e20013f. Do not install into the
existing staged WorldEditor yet. No visual AreaData persistence or UI
is enabled by this step.

The native compiler accepts AMPHYMAPPLAN 1 unchanged (implicit scale=1)
or AMPHYMAPPLAN 2. Version 2 adds one binary32-compatible positive
decimal uniform scale after quaternion w in each object row. Header,
asset basis rows, coordinate units, terrain, cell assignment and attributes
are unchanged. Example object rows in a v2 plan:
```
1 500 600 100 0 0 0 1 0.5
1 1000 600 100 0 0 0 1 1
1 1500 600 100 0 0 0 1 1.5
```
One asset id, three instances. The native compiler sets the shared
Instance.uniformScale. Asset-local input sidecars must contain an
identity instance with scale=1, rejecting double-scaling. The shared
writer retains AMPHYCOL 1.0 for unit-only scenes and emits 1.1 for scaled
ones. Native compiler already reads back and activates the generated
collision using the shared facade. It does not publish visual scaling.
The ordinary JS map compiler intentionally continues to emit plan v1:
no end-to-end scaled map should be published before native visual
loading, editor save/reload and package admission are integrated.

Next: define a versioned visual storage format separate from portals,
positive building-only uniform scale initially, client/WE transform,
picking/culling/shadows, live collision instance edits, undo/redo,
stable instance identity and validation. Add explicit version gate for
old client/editor builds, shared client/server collision file, then
enable plan v2 in the ordinary map compiler. Nonuniform scale later.
Test 0.5/1/1.5 on the same GR2/AMPHYCOL plus rotated offsets and stairs.
Existing local terrain and physics builds remain unchanged.

Native compiler code not yet built or run with the scaled shared library.
