// GPL-3.0. Incremental W8 polish follow-up. Windows source candidate, not native-tested.
// Apply after install-playtest-polish.js, to the isolated editor checkout only.
// Optional external windows: AMPHY_EDITOR_MULTIVIEWPORT=1 before launching.
// Diagnostic log: %TEMP%\\AmphyWorldEditor-perf-<PID>.log.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const edits=[
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "bool initialLayout=true, enabled=true, checkedEnvironment=false;",
    "neu": "bool initialLayout=true, resetPlaytest=true, secondaryReset=false, enabled=true, checkedEnvironment=false;"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "void panelRect() { const auto p=ImGui::GetWindowPos(),s=ImGui::GetWindowSize(); panelRects.emplace_back(p.x,p.y,p.x+s.x,p.y+s.y); }",
    "neu": "void panelRect() {\n    // Detached platform HWNDs receive input through the Win32 backend.\n    if(ImGui::GetWindowViewport()!=ImGui::GetMainViewport())return;\n    const auto p=ImGui::GetWindowPos(),s=ImGui::GetWindowSize();\n    panelRects.emplace_back(p.x,p.y,p.x+s.x,p.y+s.y);\n}"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "    if(msg==WM_MOUSEWHEEL||msg==WM_MOUSEHWHEEL)::ScreenToClient(hwnd,&p);",
    "neu": "    const bool screen=msg==WM_MOUSEWHEEL||msg==WM_MOUSEHWHEEL;\n    const bool multi=(ImGui::GetIO().ConfigFlags&ImGuiConfigFlags_ViewportsEnable)!=0;\n    if(multi&&!screen)::ClientToScreen(hwnd,&p);\n    if(!multi&&screen)::ScreenToClient(hwnd,&p);"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "    // The engine owns a single swap chain. No additional platform windows.\n    io.IniFilename=nullptr;\n    theme(hwnd);",
    "neu": "    // Require Shift to dock; normal dragging undocks/moves panels.\n    io.ConfigDockingWithShift=true;\n    wchar_t multi[8]{};\n    if(GetEnvironmentVariableW(L\"AMPHY_EDITOR_MULTIVIEWPORT\",multi,8)==1&&multi[0]==L'1')\n        io.ConfigFlags|=ImGuiConfigFlags_ViewportsEnable;\n    io.ConfigViewportsNoTaskBarIcon=true;\n    io.IniFilename=nullptr;\n    theme(hwnd);\n    if(io.ConfigFlags&ImGuiConfigFlags_ViewportsEnable)ImGui::GetStyle().Colors[ImGuiCol_WindowBg].w=1.0f;"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "    host=hwnd;initialLayout=true;assetRefresh=true;post(Chrome,1);return true;",
    "neu": "    host=hwnd;initialLayout=true;resetPlaytest=true;secondaryReset=false;\n    assetRefresh=true;post(Chrome,1);return true;"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "item(\"Toggle legacy tools\",LegacyPanel);item(\"Legacy UI (F12)\",Toggle);",
    "neu": "if(ImGui::MenuItem(\"Reset layout\")){initialLayout=true;resetPlaytest=true;}\n            ImGui::TextDisabled(\"Hold Shift to dock panels\");\n            item(\"Toggle legacy tools\",LegacyPanel);item(\"Legacy UI (F12)\",Toggle);"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "void BeforeReset(){if(ctx){ImGui::SetCurrentContext(ctx);ImGui_ImplDX9_InvalidateDeviceObjects();}}",
    "neu": "void BeforeReset(){\n    if(ctx){ImGui::SetCurrentContext(ctx);ImGui_ImplDX9_InvalidateDeviceObjects();secondaryReset=true;}\n}\nvoid RenderSecondary(){\n    if(!ctx||!Enabled())return;\n    ImGui::SetCurrentContext(ctx);\n    if(!(ImGui::GetIO().ConfigFlags&ImGuiConfigFlags_ViewportsEnable))return;\n    // The main engine has ended its scene. Recreate secondary swap chains\n    // invalidated by a main resize before the platform render pass.\n    if(secondaryReset){\n        if(!ImGui_ImplDX9_CreateDeviceObjects())return;\n        secondaryReset=false;\n    }\n    ImGui::UpdatePlatformWindows();\n    ImGui::RenderPlatformWindowsDefault();\n}"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "        if(ImGui::Begin(\"Playtest\")) {",
    "neu": "        // Keep the controller floating so it cannot consume a dockspace edge.\n        if(resetPlaytest){\n            const auto* v=ImGui::GetMainViewport();\n            ImGui::SetNextWindowDockID(0,ImGuiCond_Always);\n            ImGui::SetNextWindowViewport(v->ID);\n            ImGui::SetNextWindowPos(ImVec2(v->WorkPos.x+16,v->WorkPos.y+16),ImGuiCond_Always);\n            ImGui::SetNextWindowSize(ImVec2(370,0),ImGuiCond_Always);\n            resetPlaytest=false;\n        }\n        if(ImGui::Begin(\"Playtest\",nullptr,ImGuiWindowFlags_NoDocking)) {"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            button(\"Stop playtest\",PlayStop);",
    "neu": "            if(ImGui::Button(\"Reset layout\")){initialLayout=true;resetPlaytest=true;}\n            ImGui::SameLine();ImGui::TextDisabled(\"Floating panel\");\n            button(\"Stop playtest\",PlayStop);"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "        ImGui::TextWrapped(\"F12 switches between modern and legacy UI. Specialist legacy panels remain optional.\");",
    "neu": "        if(ImGui::Button(\"Reset layout\",ImVec2(-1,0))){initialLayout=true;resetPlaytest=true;}\n        ImGui::TextWrapped(\"Hold Shift to dock. Drag tabs to undock. F12 switches UI.\");\n        ImGui::TextDisabled(\"External windows: %s\",(ImGui::GetIO().ConfigFlags&ImGuiConfigFlags_ViewportsEnable)?\"enabled (experimental)\":\"off\");"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.h",
    "old": "void BeforeReset();",
    "neu": "void BeforeReset();\nvoid RenderSecondary();"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "#include \"ModernUI/ModernUI.h\"",
    "neu": "#include \"ModernUI/ModernUI.h\"\n#include <psapi.h>\n#include <cstdio>\n#pragma comment(lib,\"Psapi.lib\")\nnamespace {\n// Bounded sampling: one memory sample per 5 seconds; slow phases only.\nvoid EditorPerfLog(const char* phase,ULONGLONG elapsed){\n    wchar_t path[MAX_PATH]{};\n    const DWORD n=GetTempPathW(MAX_PATH,path);\n    if(!n||n>=MAX_PATH)return;\n    if(_snwprintf_s(path+n,MAX_PATH-n,_TRUNCATE,L\"AmphyWorldEditor-perf-%lu.log\",GetCurrentProcessId())<0)return;\n    PROCESS_MEMORY_COUNTERS_EX mem{};\n    mem.cb=sizeof(mem);\n    const bool ok=GetProcessMemoryInfo(GetCurrentProcess(),reinterpret_cast<PROCESS_MEMORY_COUNTERS*>(&mem),sizeof(mem))!=FALSE;\n    MEMORYSTATUSEX sys{};sys.dwLength=sizeof(sys);\n    const bool sysOk=GlobalMemoryStatusEx(&sys)!=FALSE;\n    DWORD handles=0;GetProcessHandleCount(GetCurrentProcess(),&handles);\n    FILE* f=nullptr;\n    if(_wfopen_s(&f,path,L\"a\")||!f)return;\n    std::fprintf(f,\"tick_ms=%llu phase=%s ms=%llu private_mb=%llu working_mb=%llu system_load_pct=%lu available_mb=%llu handles=%lu mem_ok=%d system_ok=%d\\n\",\n        static_cast<unsigned long long>(GetTickCount64()),phase,static_cast<unsigned long long>(elapsed),\n        static_cast<unsigned long long>(mem.PrivateUsage/(1024ull*1024)),\n        static_cast<unsigned long long>(mem.WorkingSetSize/(1024ull*1024)),\n        static_cast<unsigned long>(sys.dwMemoryLoad),static_cast<unsigned long long>(sys.ullAvailPhys/(1024ull*1024)),\n        static_cast<unsigned long>(handles),int(ok),int(sysOk));\n    std::fclose(f);\n}\nstruct EditorFrameProbe{\n    ULONGLONG last=GetTickCount64();\n    EditorFrameProbe(){\n        static ULONGLONG sample=0,previous=0;\n        if(previous&&last-previous>=500)EditorPerfLog(\"frame-gap\",last-previous);\n        previous=last;\n        if(!sample||last-sample>=5000){sample=last;EditorPerfLog(\"sample\",0);}\n        last=GetTickCount64();\n    }\n    void Mark(const char* phase){\n        const auto now=GetTickCount64();\n        if(now-last>=250)EditorPerfLog(phase,now-last);\n        last=GetTickCount64();\n    }\n};\n}"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "\tCTimer::Instance().Advance();",
    "neu": "\tEditorFrameProbe perf;\n\tCTimer::Instance().Advance();"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "\tCResourceManager::Instance().Update();",
    "neu": "\tCResourceManager::Instance().Update();\n\tperf.Mark(\"resources\");"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "\tpScene->Update();",
    "neu": "\tpScene->Update();\n\tperf.Mark(\"scene-update\");"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "\tpScene->Render (true);",
    "neu": "\tpScene->Render (true);\n\tperf.Mark(\"scene-render\");"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "    m_Screen.End();\n\tm_Screen.Show (NULL, GetSafeHwnd());",
    "neu": "    perf.Mark(\"ui-render\");\n    m_Screen.End();\n    perf.Mark(\"end-scene\");\n    AmphyUI::RenderSecondary();\n    perf.Mark(\"platform-windows\");\n\tm_Screen.Show (NULL, GetSafeHwnd());\n    perf.Mark(\"present\");"
  },
  {
    "p": "WorldEditor/ModernUI/imgui/backends/imgui_impl_dx9.cpp",
    "old": "    IM_ASSERT(hr == D3D_OK);\n    IM_ASSERT(vd->SwapChain != nullptr);",
    "neu": "    if (FAILED(hr) || !vd->SwapChain)\n        ::OutputDebugStringA(\"Amphy editor: secondary swap chain creation failed. Resize panel or disable experimental multi-viewport.\\n\");"
  },
  {
    "p": "WorldEditor/ModernUI/imgui/backends/imgui_impl_dx9.cpp",
    "old": "    if (vd->SwapChain)\n    {\n        vd->SwapChain->Release();\n        vd->SwapChain = nullptr;\n        vd->d3dpp.BackBufferWidth = (UINT)size.x;\n        vd->d3dpp.BackBufferHeight = (UINT)size.y;\n        HRESULT hr = bd->pd3dDevice->CreateAdditionalSwapChain(&vd->d3dpp, &vd->SwapChain); IM_UNUSED(hr);\n        IM_ASSERT(hr == D3D_OK);\n    }",
    "neu": "    if (vd && size.x >= 1.0f && size.y >= 1.0f)\n    {\n        if (vd->SwapChain) vd->SwapChain->Release();\n        vd->SwapChain = nullptr;\n        vd->d3dpp.BackBufferWidth = (UINT)size.x;\n        vd->d3dpp.BackBufferHeight = (UINT)size.y;\n        HRESULT hr = bd->pd3dDevice->CreateAdditionalSwapChain(&vd->d3dpp, &vd->SwapChain);\n        if (FAILED(hr) || !vd->SwapChain)\n            ::OutputDebugStringA(\"Amphy editor: secondary swap chain resize failed.\\n\");\n    }"
  },
  {
    "p": "WorldEditor/ModernUI/imgui/backends/imgui_impl_dx9.cpp",
    "old": "    ImVec4 clear_color = ImVec4(0.0f, 0.0f, 0.0f, 1.0f);",
    "neu": "    if (!vd || !vd->SwapChain) return;\n    ImVec4 clear_color = ImVec4(0.0f, 0.0f, 0.0f, 1.0f);"
  },
  {
    "p": "WorldEditor/ModernUI/imgui/backends/imgui_impl_dx9.cpp",
    "old": "    vd->SwapChain->GetBackBuffer(0, D3DBACKBUFFER_TYPE_MONO, &render_target);\n    bd->pd3dDevice->GetRenderTarget(0, &last_render_target);",
    "neu": "    if (FAILED(vd->SwapChain->GetBackBuffer(0, D3DBACKBUFFER_TYPE_MONO, &render_target)) || !render_target) return;\n    if (FAILED(bd->pd3dDevice->GetRenderTarget(0, &last_render_target)) || !last_render_target)\n    {\n        render_target->Release();\n        return;\n    }"
  },
  {
    "p": "WorldEditor/ModernUI/imgui/backends/imgui_impl_dx9.cpp",
    "old": "    HRESULT hr = vd->SwapChain->Present(nullptr, nullptr, vd->d3dpp.hDeviceWindow, nullptr, 0);",
    "neu": "    if (!vd || !vd->SwapChain) return;\n    HRESULT hr = vd->SwapChain->Present(nullptr, nullptr, vd->d3dpp.hDeviceWindow, nullptr, 0);"
  },
  {
    "p": "WorldEditor/DataCtrl/MapAccessorTerrain.cpp",
    "old": "void CTerrainAccessor::RAW_DeallocateAttrSplats()\n{\n\tTTerainSplat & rSplat = m_RAWAttrSplatPatch.Splats[0];\n\tif (m_lpAttrTexture)\n\t{\n\t\tULONG ulRef;\n\t\tdo\n\t\t{\n\t\t\tulRef = m_lpAttrTexture->Release();\n\t\t}\n\t\twhile (ulRef > 0);\n\t}\n\trSplat.pd3dTexture = m_lpAttrTexture = NULL;\n}\n\n",
    "neu": "void CTerrainAccessor::RAW_DeallocateAttrSplats()\n{\n    TTerrainSplat & rSplat = m_RAWAttrSplatPatch.Splats[0];\n    // One owned COM reference; pd3dTexture is an alias.\n    if (m_lpAttrTexture) m_lpAttrTexture->Release();\n    rSplat.pd3dTexture = m_lpAttrTexture = NULL;\n}\n\n"
  },
  {
    "p": "WorldEditor/DataCtrl/MapAccessorTerrain.cpp",
    "old": "\t\t// make alpha texture\n\t\tif (m_lpAttrTexture)\n\t\t{\n\t\t\tULONG ulRef;\n\t\t\tdo\n\t\t\t{\n\t\t\t\tulRef = m_lpAttrTexture->Release();\n\t\t\t}\n\t\t\twhile (ulRef > 0);\n\t\t}\n\t\trAttrSplat.pd3dTexture = m_lpAttrTexture = NULL;\n\n",
    "neu": "\t\t// Reuse the dynamic texture; do not spin on an allocation failure.\n"
  },
  {
    "p": "WorldEditor/DataCtrl/MapAccessorTerrain.cpp",
    "old": "\t\tD3DLOCKED_RECT  d3dlr;\n\n\t\tHRESULT hr;\n\t\tdo\n\t\t{\n\t\t\thr = ms_lpd3dDevice->CreateTexture (ATTRMAP_XSIZE, ATTRMAP_YSIZE, 1, D3DUSAGE_DYNAMIC, D3DFMT_A8R8G8B8, D3DPOOL_DEFAULT, &m_lpAttrTexture, nullptr);\n\t\t}\n\t\twhile (FAILED (hr));\n\t\tdo\n\t\t{\n\t\t\thr = m_lpAttrTexture->LockRect (0, &d3dlr, 0, 0);\n\t\t}\n\t\twhile (FAILED (hr));\n\t\tPutImage32 (abyAlphaMap, (BYTE*) d3dlr.pBits, ATTRMAP_XSIZE, d3dlr.Pitch, ATTRMAP_XSIZE, ATTRMAP_YSIZE);\n\t\tdo\n\t\t{\n\t\t\thr = m_lpAttrTexture->UnlockRect (0);\n\t\t}\n\t\twhile (FAILED (hr));\n\t\trAttrSplat.pd3dTexture = m_lpAttrTexture;",
    "neu": "        D3DLOCKED_RECT d3dlr{};\n        HRESULT hr=S_OK;\n        auto* texture=m_lpAttrTexture;\n        const bool fresh=!texture;\n        if(fresh){\n            hr=ms_lpd3dDevice->CreateTexture(ATTRMAP_XSIZE,ATTRMAP_YSIZE,1,D3DUSAGE_DYNAMIC,D3DFMT_A8R8G8B8,D3DPOOL_DEFAULT,&texture,nullptr);\n            if(FAILED(hr)||!texture){\n                if(texture)texture->Release();\n                TraceError(\"Editor attr texture allocation failed: %08lx\",static_cast<unsigned long>(hr));\n                return;\n            }\n        }\n        hr=texture->LockRect(0,&d3dlr,nullptr,D3DLOCK_DISCARD);\n        if(FAILED(hr)){\n            if(fresh)texture->Release();\n            TraceError(\"Editor attr texture lock failed: %08lx\",static_cast<unsigned long>(hr));\n            return;\n        }\n        PutImage32(abyAlphaMap,(BYTE*)d3dlr.pBits,ATTRMAP_XSIZE,d3dlr.Pitch,ATTRMAP_XSIZE,ATTRMAP_YSIZE);\n        hr=texture->UnlockRect(0);\n        if(FAILED(hr)){\n            if(fresh)texture->Release();else RAW_DeallocateAttrSplats();\n            TraceError(\"Editor attr texture unlock failed: %08lx\",static_cast<unsigned long>(hr));\n            return;\n        }\n        m_lpAttrTexture=texture;\n        rAttrSplat.pd3dTexture=texture;"
  },
  {
    "p": "GameLib/AreaTerrain.cpp",
    "old": "void CTerrain::AllocateMarkedSplats(BYTE * pbyAlphaMap)\n{\n\tTTerainSplat & rAttrSplat = m_MarkedSplatPatch.Splats[0];\n\tHRESULT hr;\n\n\tif (m_lpMarkedTexture)\n\t{\n\t\tULONG ulRef;\n\t\tdo\n\t\t{\n\t\t\tulRef = m_lpMarkedTexture->Release();\n\t\t} while(ulRef > 0);\n\t}\n\n\tdo\n\t{\n\t\thr = ms_lpd3dDevice->CreateTexture(ATTRMAP_XSIZE, ATTRMAP_YSIZE, 1, 0, D3DFMT_A8R8G8B8, D3DPOOL_DEFAULT, &m_lpMarkedTexture, nullptr);\n\t} while(FAILED(hr));\n\n\tD3DLOCKED_RECT d3dlr;\n\tdo\n\t{\n\t\thr = m_lpMarkedTexture->LockRect(0, &d3dlr, nullptr, 0);\n\t} while(FAILED(hr));\n\n\tPutImage32(pbyAlphaMap, (BYTE*) d3dlr.pBits, ATTRMAP_XSIZE, d3dlr.Pitch, ATTRMAP_XSIZE, ATTRMAP_YSIZE);\n\n\tdo\n\t{\n\t\thr = m_lpMarkedTexture->UnlockRect(0);\n\t} while(FAILED(hr));\n\n\trAttrSplat.pd3dTexture = m_lpMarkedTexture;\n\tm_bMarked = true;\n}\n\n",
    "neu": "void CTerrain::AllocateMarkedSplats(BYTE * pbyAlphaMap)\n{\n    TTerrainSplat & rAttrSplat = m_MarkedSplatPatch.Splats[0];\n    HRESULT hr=S_OK;\n    if(!m_lpMarkedTexture){\n        // Default-pool textures need dynamic usage to support a CPU lock.\n        hr=ms_lpd3dDevice->CreateTexture(ATTRMAP_XSIZE,ATTRMAP_YSIZE,1,D3DUSAGE_DYNAMIC,D3DFMT_A8R8G8B8,D3DPOOL_DEFAULT,&m_lpMarkedTexture,nullptr);\n        if(FAILED(hr)||!m_lpMarkedTexture){\n            DeallocateMarkedSplats();\n            TraceError(\"Marked terrain texture allocation failed: %08lx\",static_cast<unsigned long>(hr));\n            return;\n        }\n    }\n    D3DLOCKED_RECT d3dlr{};\n    hr=m_lpMarkedTexture->LockRect(0,&d3dlr,nullptr,D3DLOCK_DISCARD);\n    if(FAILED(hr)){\n        DeallocateMarkedSplats();\n        TraceError(\"Marked terrain texture lock failed: %08lx\",static_cast<unsigned long>(hr));\n        return;\n    }\n    PutImage32(pbyAlphaMap,(BYTE*)d3dlr.pBits,ATTRMAP_XSIZE,d3dlr.Pitch,ATTRMAP_XSIZE,ATTRMAP_YSIZE);\n    hr=m_lpMarkedTexture->UnlockRect(0);\n    if(FAILED(hr)){\n        DeallocateMarkedSplats();\n        TraceError(\"Marked terrain texture unlock failed: %08lx\",static_cast<unsigned long>(hr));\n        return;\n    }\n    rAttrSplat.pd3dTexture=m_lpMarkedTexture;\n    m_bMarked=true;\n}\n\n"
  },
  {
    "p": "GameLib/AreaTerrain.cpp",
    "old": "\tif (m_lpMarkedTexture)\n\t{\n\t\tULONG ulRef;\n\t\tdo\n\t\t{\n\t\t\tulRef = m_lpMarkedTexture->Release();\n\t\t} while(ulRef > 0);\n\t}\n",
    "neu": "\tif (m_lpMarkedTexture) m_lpMarkedTexture->Release();\n"
  }
];
const rootArg=process.argv[2];if(!rootArg)throw Error('Usage: node tools/install-docking-perf.js <AC_work-editor-test>');
const root=fs.realpathSync(rootArg);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use test checkout only');
const client=path.join(root,'metin2_client','Srcs','Client');
const originals=new Map(),changes=new Map();
for(const e of edits){
 const p=path.join(client,e.p);
 if(!originals.has(p)){const b=fs.readFileSync(p);originals.set(p,b);changes.set(p,b.toString('latin1'));}
 let s=changes.get(p),crlf=s.includes('\r\n'),a=e.old,b=e.neu;
 const escape=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(escape(a),'g'),already=new RegExp(escape(b));
 if(already.test(s))continue;
 const matches=[...s.matchAll(old)];
 if(matches.length!==1)throw Error('Missing/ambiguous docking/perf anchor in '+e.p+': '+a.slice(0,100));
 b=b.replace(/\r?\n/g,crlf?'\r\n':'\n');
 changes.set(p,s.slice(0,matches[0].index)+b+s.slice(matches[0].index+matches[0][0].length));
}
const backup=fs.mkdtempSync(path.join(root,'amphy-docking-perf-backup-'));
const manifest=[];
for(const [p,b] of originals){const dest=path.join(backup,String(manifest.length)+'.bak');fs.writeFileSync(dest,b);manifest.push({path:p,backup:dest});}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [p,s] of changes)fs.writeFileSync(p,Buffer.from(s,'latin1'));}
catch(e){for(const [p,b] of originals)fs.writeFileSync(p,b);throw e;}
console.log('[OK] Docking, experimental external windows, terrain retry fixes and performance logging installed; backup '+backup);
console.log('Rebuild GameLib and WorldEditor Debug x64. No bridge ABI change.');
