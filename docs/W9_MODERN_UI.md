# W9 — Modern UI, first functional workspace

Pinned Dear ImGui v1.92.5-docking commit 3912b3d9a9c1b3f17431aebafd86d2f40ee6e59c, MIT. Local source checkout, no private AC source or proprietary SDK published. Existing DX9Ex device, single Win32 viewport; no additional platform windows. Existing map scene remains behind transparent central dock. MFC tools remain available.

Implemented source candidate: dock layout, dark theme and DPI-scaled default font, text-labelled commands independent of old BMPs, map open/new/save, undo/redo, workspace switching, existing map-tool pages, loaded-sector hierarchy (read-only), selected object XYZ/CRC readout, property catalogue/filter/select via existing tree, terrain brush controls, collision toggles, verified Jolt readiness, map compiler / snapshot / overlay commands, FPS. Commands are deferred until after rendering, use original map handlers; no new parallel map model. F12 switches overlay on/off; AMPHY_EDITOR_UI=legacy starts legacy-only. DX9 invalidation before existing resize, shutdown before device destruction.

Not complete: native MSVC compile and actual runtime acceptance, independent scene render target with viewport-relative projection/picking, complete icon atlas and DPI-change/restart tests, persistent docking layout, full transform editing / gizmos / undo, thumbnail preview, full terrain/water/texture and animation/effect timeline migration, structured console, W8 character play mode, W11–13 and vegetation. MFC remains in use, including old toolbar and specialist dialogs. No claim that all old icon bugs are fixed.

## Existing working checkout (do not overwrite staged editor)
Close editor/debugger. In VS 2026 x64 Developer PowerShell:

    cd "$env:USERPROFILE\Desktop"
    git clone --depth 1 --single-branch --branch feature/amphy-world-editor https://github.com/Amphylein/WorldEditor-Renewal.git WorldEditor-Renewal-ui
    git clone --depth 1 --single-branch --branch v1.92.5-docking https://github.com/ocornut/imgui.git Amphy-ImGui
    $AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
    cd .\WorldEditor-Renewal-ui
    node .\tools\install-modern-ui.js $AC "$env:USERPROFILE\Desktop\Amphy-ImGui"
    if ($LASTEXITCODE -ne 0) { throw 'UI staging failed' }
    $Client = Join-Path $AC 'metin2_client\Srcs\Client'
    $WE = Join-Path $Client 'WorldEditor\WorldEditor.vcxproj'
    msbuild.exe $WE /t:Rebuild /m /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client/" "/bl:$env:TEMP\WorldEditor-ModernUI.binlog"
    if ($LASTEXITCODE -ne 0) { throw 'UI build failed; keep working EXE' }

Do not overwrite existing working EXE. Copy new executable to a separate filename alongside the already installed x64 DLLs and PDBs, working directory D:\. Keep previous physics DLL and environment variables unchanged.

    $Bin = Join-Path $Client 'bin\WorldEditor\x64\Debug'
    Copy-Item "$Bin\WorldEditor_Debug_x64.exe" 'D:\ymir work\WorldEditor_Modern_x64.exe'
    Get-ChildItem "$Bin\*.pdb" | Copy-Item -Destination 'D:\ymir work\' -Force
    Start-Process -FilePath 'D:\ymir work\WorldEditor_Modern_x64.exe' -WorkingDirectory 'D:\'

Acceptance: open desert map and a copy of P6 map; resize/minimize/restore; verify normal camera/brush/mouse behavior over central viewport, no unintended editing over panels; F12 fallback and reopen; test old tools, asset selection, terrain settings, undo/redo, save/reopen, collision display, Jolt snapshot and compiler. Test different DPI. Compare AreaData and physics hashes. If UI fails to build/start, preserve working executable, report errors.

Restore source after closing editor:

    node .\tools\restore-modern-ui.js $AC

Restore checks hashes, refuses modified files, archives backups. Rebuild if desired. UI files are not automatically copied by the ordinary build script; explicit install step required.


Legacy toolbar: the real source used UINT casts on HBITMAP in TBADDBITMAP/TBREPLACEBITMAP. UI staging now changes those to UINT_PTR, validates bitmap handles, uses LoadImage for all bitmap depths and releases failed replacements. Modern toolbar uses scalable vector glyphs plus text. Legacy toolbar/panels are hidden at modern startup, F12 restores active legacy tools. Old special dialogs remain accessible. Actual icon appearance still requires Windows visual acceptance.

Script-level regression suite: `node --test tools/modern-ui.test.js` runs real fork source anchor checks with an in-memory SDK fixture, SHA256 restore checks, wrong pin, repeated install and changed-anchor rejection. This is not a native renderer or UI test.
