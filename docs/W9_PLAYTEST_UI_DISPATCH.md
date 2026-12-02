# W9 — Playtest UI dispatch hotfix

The previous UI pause fix changed only the movement-blocking predicate.
The active-playtest branch of WorldEditorView::WindowProc still returned
for EVERY CommandMessage except PlayStop. Consequently Pause & edit map
objects was posted by ImGui, received by the view, and discarded before
CMainFrame::ModernExecute could process it. This is a deterministic
source-code defect independent of physics and mouse capture.

This incremental fix forwards the two explicitly allowed playtest
commands (PlayStop and PlayEditBegin) to the existing main-frame gate.
Unrelated map mutation commands remain blocked. Direct controls such
as speed, movement mode and ground diagnostics are not queued commands.
Movement blocking uses the tracked UI gesture owner plus WantTextInput
rather than the generic active-item state; the message may legitimately
appear while a mouse gesture or text input is active.

Adds INPUT button-up ownership, PLAYUI allowlist decisions and failed
PostMessage diagnostics. Existing COMMAND post/receive/dispatch and
IMGUI activation logs complete the trace. No DLL/physics changes.

Apply after install-playtest-object-correction and fix-playtest-ui-pause:

    node --test .\tools\playtest-ui-dispatch.test.js
    node .\tools\fix-playtest-ui-dispatch.js "$AC" --check
    node .\tools\fix-playtest-ui-dispatch.js "$AC"
    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -Install -Launch

Windows acceptance (not yet executed): click and release speed presets,
drag slider, choose movement mode, run ground diagnostics, reset layout,
click Pause & edit map objects (expect correction panel), save & resume,
click Stop playtest. Check movement resumes on viewport focus after
release. Check that normal editor commands remain blocked in playtest.
If a click still fails, collect INPUT down/up, IMGUI activation,
COMMAND post/receive/dispatch and PLAYUI allowlist lines for that click.
Source regression tests verify routing, not actual Win32 mouse events.
