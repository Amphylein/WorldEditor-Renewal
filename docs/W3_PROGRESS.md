# Development evidence — W2/W3 checkpoint

Date: 2026-11-30. Previous baseline e6485d9. Legacy-save implementation
commit f538a6ff7f840fa02a58b76c1b97d4ac41f2caba.

## Actual checks
- Inspected the original attr.atr writer/reset, per-sector save, M2CD
  export/temporary collision object lifetimes, and target client library
  project definitions. Current inspected local integration reference:
  private game project revision ea688bfc (not copied into this fork).
- Header/source/test blob verification: portable codec
  e31ba107cb55a0ea90c0a0eceafe9c1822916693 and fixture
  4dfef624472adebdada592b0e6120ac67be5879e.
- Actual C++ run, Linux GCC 14.2.0:
  g++ -std=c++20 -Wall -Wextra -Werror -pedantic -fsanitize=address,undefined -g tests/legacy-attr-codec.cpp -o legacy-attr-test
  ./legacy-attr-test
  PASS, exit 0. Header bytes, rectangular 3x2 roundtrip, event nibble,
  wrong dimensions, trailing payload, truncated payload, null writer.
- Source inspection found and removed old closed-file debug readback
  and raw collision pointer retention in the legacy M2CD export.
  Not a native runtime test.

## Remaining gates
- Compile Debug x64 on owner Windows setup, then fix real compiler/linker
  errors. Granny/Miles/SpeedTree/CryptoPP names have a first x64 adaptation.
  Verify DevIL/ILU/Python and all x64 DLLs locally. No SDK publication.
- Windows SafeFileOutput failure tests (write denial, locked target,
  existing target/no-replace, disk-full, cleanup) and old-file preservation.
- Save/reload real sector attr.atr, ensure byte identity when unchanged.
  Verify strict length against existing real fixtures. Reset all sectors
  is not an all-or-nothing transaction; back up test maps.
- Test .mdc export real building/tree; snapshot and lifetime, counts and
  fractional transforms, log missing properties, unsupported collider
  types fail visibly. Restore independent readback validator. Existing
  legacy skips of missing properties/collision data remain a coverage gap.
- W4+ not implemented. server_attr writer, shared Jolt and AMPHYCOL
  map integration, quest/achievement/MCP are still planned.

No game assets, private code, SDKs or binaries were added. No deployment.
