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

## Visual persistence and opt-in compiler source candidate

Paired AC_work commit 3971547586a189f6b26e2f5dfc5ea1fecb193d9c adds
versioned static building records and shared GR2 renderer support.
Editor area writer adds ObjectScaleVersion 1 only when a non-unit object
is saved; one final scale32=<8 lowercase hex IEEE binary32 bits> per
non-unit record. Portals remain existing tokens. Saved unit-only maps
retain old output. M2CD collision export refuses versioned maps. The
new CanSetMapObjectScale/SetMapObjectScale functions are low-level
visual/record mutations only, not a UI or live physics transaction.
Existing undo record copies include the field when the new shared Area.h
is used; full undo, selection and live bridge acceptance pending.

The JS compiler refuses versioned AreaData unless explicitly called
with --experimental-object-scale, and each scaled property binding must
have allowUniformScale: true (operator attests building type). It writes
plan v2 when needed, checks AMPHYCOL output version and preserves same
collision bytes for both sides. A scaled map receives no legacy
map.instances live edit index. This is a local-test package path only;
never point old client/WE binaries at scaled maps. Whole-map admission,
strict generic text parsing, property-type verification in compiler,
staged installers, UI, live collision and Windows/Jolt tests remain open.

## Live index and ABI v2

The compiler emits a hash-bound v2 index for scaled maps, recording exact
scale32 per colliding object; unit maps keep v1. The native bridge validates
each row against loaded collision and requires a unique CRC/cell/pose/scale
match. V2 live edits call the shared transaction, update the index only on
success, and preserve the old ABI's size. Legacy live callers are rejected
on a scaled scene. Scaled moving platforms and non-unit reusable sidecars
are refused. This is still a static-object experimental path. Full Windows
build and runtime acceptance are pending.

## Staged editor source candidate

Run tools/install-native-object-scale.js against the isolated, already staged
AC_work-editor-test checkout, first with --check. It applies the minimal
scale-related source changes from the pinned AC branch onto the existing
live-editor backend and retains unrelated patches (adaptive stairs,
platforms, terrain). Anchor mismatch aborts before writing. A backup is
created before mutation. The installer intentionally needs the existing
object transforms/gizmo/live physics overlays. It does not restage or
replace the current editor sources wholesale.

The selected-object inspector has an absolute uniform factor, reset and
multi-selection. A new single-object scale gizmo previews the factor and
applies one undo transaction on release. The selection includes scale,
and live edit v2 binds before/after scale to the existing pose. A failed
live update invalidates the prepared scene; a full compile is required
before play. The renderer and static collision are not yet Windows-tested.
Moving/animated objects remain unsupported. Placement randomization and
canonical WoW export remain separate acceptance work.
