# W9 — Property inspector, existing metadata edit and independent variants

After W9_IMGUI_TEXTURE_PREVIEW. Assets has a collapsible Selected property
inspector with native token values, CRC, source path, Edit property and
Create variant. Existing edits are limited to property name and building
shadow flag, require no loaded map, and retain the CRC, file path,
property type, geometry, resources and all other parsed token values.
Existing map placements and collision bindings therefore keep identity.

Variant creates a new file under an existing Property folder and assigns
a fresh CRC. Building, tree, effect and dungeon block resources can be
changed, as can tree size and variance and building shadow. Ambience
sound list and playback fields are preserved unchanged. The source and
all unknown parsed tokens are copied; formatting/comments may differ.

Before publishing, the code checks file mode, registry identity and
token revision, reads a bounded plain native property file, rejects
reparse points/unsupported path components, compares disk and registry,
and verifies the serialized data by native parsing and schema conversion.
Existing edit publishes a non-overwriting backup first, then replaces
the property through SafeFileOutput, and swaps the verified token map
into the same registered object. Variant uses non-overwrite publication
and unique registry insertion. No deletion, automatic collision rebuild,
directory creation, resource copy, or concurrent external editor support.
If a post-publication step fails, the file is retained and status reports
that fact. New variant CRCs use the existing placement/collision workflow.

    node --test .\tools\imgui-property-edit.test.js
    node .\tools\install-imgui-property-edit.js "$AC" --check
    node .\tools\install-imgui-property-edit.js "$AC"
    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -Install -Launch

Windows acceptance on disposable properties: inspect each type; edit
metadata without a map, compare original CRC and unknown tokens, verify
backup, cancel, reject stale source and duplicate target, create variant
with another model and tree size, reload and verify asset placement.
Check existing Jolt maps still use original CRCs. Existing properties
with unsupported names or malformed legacy data may be read-only.
No native compile/parser or GUI acceptance claimed by source tests.
