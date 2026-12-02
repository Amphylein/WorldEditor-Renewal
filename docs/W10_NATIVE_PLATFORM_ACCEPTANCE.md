# W10 – elevator regression acceptance

Build the isolated editor checkout with AC_work native M2 metadata
(1d26d288 or compatible) and existing live/stair overlays, then apply
both W10 installers. The current native-platform-editor installer
also deforms the sampled GR2 pose before presentation.

The bridge refuses a stationary platform registration unless a unique
compiled mesh asset at the matching placement has the advertised
stationary triangle count. This detects the usual stale combined
shaft+platform scene; it is not a cryptographic asset identity check.
Recompile with the split collision sidecars on rejection.

EditorNativePlatform is the pure native metadata and hull test.
EditorNativePlatformRide uses the actual DLL with generated 24-triangle
shaft and 12-triangle platform. It checks refusal of a stale count,
ground ray at each half-second, stationary shaft height, phase,
grounded rider position for 960 fixed ticks (two full 8 s cycles),
and removal of the platform from the world. The tests must actually
be built and executed on Windows before deployment.

Suggested commands from repository root with the isolated AC checkout:

    node --test .\tools\native-platform-editor.test.js
    node .\tools\install-kinematic-platform-backend.js "$AC" --check
    node .\tools\install-kinematic-platform-backend.js "$AC"
    node .\tools\install-native-platform-editor.js "$AC" --check
    node .\tools\install-native-platform-editor.js "$AC"
    cmake -S native -B build-adaptive-stairs "-DM2PHYSICS_ROOT=$AC"
    cmake --build build-adaptive-stairs --config Release --target AmphyEditorPhysicsBridge AmphyEditorNativePlatformTest AmphyEditorNativePlatformRideTest
    ctest --test-dir build-adaptive-stairs -C Release -R "EditorNativePlatform|EditorGroundController|EditorLiveInstances|EditorLiveBridge|EditorAdaptiveStairs" --output-on-failure

The existing build-adaptive-stairs cache should retain the live/stair
options. Build existing regression executables if absent. Do not ignore
a failed test, including the previously observed AdaptiveStairs STALL.
After successful build and acceptance, close editor and use
tools/build-staged-editor.ps1 -Install -Launch -UpdatePhysics.
That helper backs up the old live DLL. Actual wow.export GR2 fixture,
upper landing walk-off, LOD/culling, crush handling, and streaming
beyond initially loaded sectors remain native acceptance tasks.
