# WorldEditor session diagnostics

Apply after the existing experimental GR2 and detailed-stair updates. This
changes the editor, EterBase log forwarding, and EterGrnLib logging only in
the isolated AC_work-editor-test checkout. No physics DLL, collision files,
GR2 generation, or character controller changes.

## Files
The directory is relative to the editor executable, not the current working
directory. For D:\ymir work\WorldEditor_Diagnostics_x64.exe:
- logs\WorldEditor.log: current segment, max 8 MiB.
- logs\WorldEditor.previous.log: previous segment of the SAME session,
  max 8 MiB, created only after rotation.
- logs\WorldEditor.crash.log: up to 64 selected first-chance exception
  records and one terminal record (less than 65 KiB). May be empty.
- logs\session.lock: zero-byte process lock; Windows releases it on exit.

On the next successful editor startup, current and crash logs are recreated
and the previous segment is removed. Copy logs before restarting. A second
editor in the same directory cannot erase the running session's logs; it
warns and continues without the new logger. No unrelated files are deleted.
Legacy existing log.txt/syserr.txt and historical TEMP logs are not deleted,
but the editor's normal engine log sink and previous periodic performance
log are redirected to the bounded session sink. Independent tool job
logs/output and cached compiled map packages are not governed by this cap.

## Content
Timestamp, tick, thread ID, build timestamp, engine Trace/TraceError messages,
modal log boxes, MFC command IDs, activated ImGui controls, modern command
dispatch, map load/save, asset CRC/name/path, GR2 decode/model/motion loading,
preview vertex/index counts and stages, cursor reload, asset tool return
codes and log path. Existing 5-second process memory/handle samples and
slow frame diagnostics are consolidated in the same log. Frame phases are
updated in memory only, without per-frame disk writes.

Crash records are best-effort exception metadata: code, instruction
address, allocation base/RVA, thread, access operation/address, and most
recent phase. FIRST_CHANCE can be a recovered exception, not necessarily
a crash. UNHANDLED is the terminal exception filter marker, when invoked.
The debug CRT hook also logs reports/assertions without suppressing their
normal behavior. No exception is swallowed and no automatic restart occurs.
No minidump or full stack walk in this first diagnostic build, so log sizes
are strictly bounded and no process memory image is exported. A hard kill,
fail-fast, stack exhaustion, overwritten exception filter, or severe
corruption may prevent a final record; prior WriteFile breadcrumbs remain
useful. Raw third-party stdout/stderr is not fully intercepted.

## Install (Developer PowerShell)
~~~powershell
$Repo = "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
Set-Location $Repo
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git update failed' }
node .\tools\install-editor-diagnostics.js "$AC"
if ($LASTEXITCODE -ne 0) { throw 'Patch failed' }
$Client = Join-Path $AC 'metin2_client\Srcs\Client'
msbuild (Join-Path $Client 'WorldEditor\WorldEditor.vcxproj') /m /t:Build /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/"
if ($LASTEXITCODE -ne 0) { throw 'Editor build failed' }
$Bin = Join-Path $Client 'bin\WorldEditor\x64\Debug'
Copy-Item "$Bin\WorldEditor_Debug_x64.exe" "D:\ymir work\WorldEditor_Diagnostics_x64.exe" -Force
$env:AMPHY_EDITOR_DETAILED_STAIRS = "1"
Start-Process -FilePath "D:\ymir work\WorldEditor_Diagnostics_x64.exe" -WorkingDirectory "D:\ymir work"
~~~

The installer creates source backups. Keep the existing working editor EXE
and physics DLL. Keep the matching PDB locally if available.

Optional Windows logger smoke test (not executed here):
~~~powershell
cmake -S native -B build-asset-tools -A x64 -G "Visual Studio 18 2026" "-DM2PHYSICS_ROOT=$AC"
cmake --build build-asset-tools --config Release --target AmphyEditorDiagnosticsTest
ctest --test-dir build-asset-tools -C Release -R "^EditorDiagnostics$" --output-on-failure --no-tests=error
~~~
The test writes more than two log segments, verifies the cap, and verifies a
recovered breakpoint is recorded without marking it as unhandled. The test
has an isolated output directory; never copy it beside the real editor.
Windows native compilation and in-editor crash capture need local validation.
