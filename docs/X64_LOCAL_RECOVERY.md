# Local x64 baseline recovery — 2026-11-30

The original published fork preceded the user's successful local x64 build.
The local checkout AC_work-editor-test contains fixes not previously captured
in GitHub. Preserve that checkout and its working EXE. This recovery script
reconstructs those fixes from the reported source changes, not a byte-for-byte
capture of the user's disk. It is intended for a **fresh** staged test editor,
not the existing functioning installation.

- 6-argument DrawIndexedPrimitive, updated SpeedTreeForest API, pointer-sized
  GetClassLongPtr, UINT_PTR timers, LRESULT/WPARAM/LPARAM notifications.
- DevIL-only image helper, no ILU.lib; shadow legacy binary 5-5-5, minimap DDS
  staged via SafeFileOutput. Preview checks RGBA/dimensions, binds own image.
  Atlas fixes ILU and 2-images-to-1-pointer overwrite, correct depth=1 and
  format conversion. Atlas remains a legacy path and needs visual validation
  (orientation, missing tiles, existing-file behavior).
- Local AC GameLib WORLD_EDITOR build switch, area optimization disabled and
  conditional index-count access. This may change ABI/layout; editor-only
  checkout, rebuild all consumers; not a production client configuration.
- RayCast normal already committed in AC_work 27d1f23b; use a compatible
  current development checkout, not a duplicate local patch.
- Extern SDK remains external and local; MFC x64 must be installed. Never
  overwrite the original Extern junction.
- SpeedTree 4.1 fixes in Amphylein/speedtree feature/amphy-x64, including
  maple radius correction b3bd9da6 and existing opt-in SDK overlay.
  User reported successful build, 174 probes and working editor.
  See README_AMPHY_X64.md in that repository.

For a fresh disposable checkout after prepare-x64 --stage, before building:
    node tools/recover-x64-baseline.js <AC_work-editor-test>
Backups are stored outside the staged source. Do not run twice or on the
existing SpeedTree overlay. Recovery has not been compiled as a whole; the
user's original local source patches were compiled. The new UI installer does
not call this recovery script: it preserves the working local editor directly.

Remaining: native verification of reconstructed patches, shadow/minimap/atlas
orientation and preview quality, pointer warnings, all SDK consumer macros,
full Release build, full map save/reopen and visual/physics acceptance.
