# W10 – native M2 elevator binding (stage 2)

Install after native M2 AC_work 1d26d288 changes and W10 platform backend.
The editor registers platform-only AMPHYCOL bytes from the existing pack
resource interface. The normal static compiler still uses only the
same-stem stationary AMPHYCOL. This first playtest integration requires
both siblings, validated GR2 metadata, an absolute-Z map and an
already compiled current static scene. The moving sidecar is never
passed to the static loader. The editor uses the same placement
position and reflected quaternion as the existing static placement path.

Platform registration scans the nine loaded area slots at playtest start.
The DLL drives 60 Hz simulation and returns the actual sampled phase.
The scene calls SetNativeM2ClipPhase and compares ReadNativeM2Bone
bind delta against SampleLoop (0.25 cm translation / 0.001 matrix
tolerance). Rider display uses the same completed tick, not previous
tick interpolation. The session stops on mismatch or a change to the
loaded platform set; this is deliberately not whole-map streaming
support yet. Only placement identities and metadata copies persist.
Stop releases external phase on current instances and clears bodies;
map generation changes still reset the bridge.

Do not deploy until the isolated checkout has the new native M2 APIs
and both installers have passed preflight, the DLL and editor have
both rebuilt, and the fixture tests have passed. Native Windows
compilation and visual acceptance have not been performed here.
Platform-only exports without a stationary sibling, nonconvex
platforms, large streaming worlds, crush recovery and server
authoritative simulation remain outside this stage.

    node --test .\tools\native-platform-editor.test.js
    node .\tools\install-kinematic-platform-backend.js "$AC" --check
    node .\tools\install-kinematic-platform-backend.js "$AC"
    node .\tools\install-native-platform-editor.js "$AC" --check
    node .\tools\install-native-platform-editor.js "$AC"

Fixture: existing wow.export tools/metin2-elevator-fixture.js.
Expected 24 static triangles, 12 moving, clip M2_1_0, bone 1.
At 0/1/2.5/4/5/6.5/8 seconds delta Z = 0/0/200/400/400/200/0.
Test place on Jolt map, save and compile, start playtest near elevator,
board at bottom, stand for two cycles, walk off at upper landing,
stop/restart, change maps. Ground ray, rider Z and sampled bone must
agree; shaft must not move.
