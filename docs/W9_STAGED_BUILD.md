# W9 — Build and deploy staged editor

The user-confirmed working build uses vswhere to find the latest Visual
Studio installation containing the amd64 MSBuild executable. No assumption
that msbuild.exe is already on PATH.

From Windows PowerShell, with the editor/debugger closed, after applying
the incremental W9 source patches:

    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1

Compile, install a separately named editor executable, and launch:

    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -Install -Launch

The defaults match AC_work-editor-test on the desktop and D:\ymir work.
The executable is WorldEditor_W9_ImGui_x64.exe, preserving the previous
navigation executable. The existing live physics DLL is left unchanged.
The three confirmed navigation environment flags are set on launch.

Only when explicitly deploying an already built replacement physics DLL:

    powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -Install -Launch -UpdatePhysics

This uses build-adaptive-stairs\Release\amphy-editor-physics.dll and
deploys it as tools\amphy-editor-physics-live.dll. Previous binaries are
backed up and hashes compared. No native build of the physics DLL is
performed by this helper. The full build-editor.ps1 now also discovers
MSBuild using vswhere.

PowerShell execution and native MSVC build must be verified on Windows;
source inspection only in the GitHub session.
