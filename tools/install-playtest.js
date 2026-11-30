// GPL-3.0. Checked incremental W8 update; no restaging, no SDK overwrite.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const edits=[
  {
    "path": "DataCtrl/EditorPhysicsAbi.h",
    "old": "struct PhysicsRayHit { float x,y,z,nx,ny,nz; };",
    "new": "struct PhysicsRayHit { float x,y,z,nx,ny,nz; };\n// Optional additive ABI-3 exports; no C++ objects cross the DLL boundary.\nenum PlayFlags : std::uint32_t { PlayGrounded=1, PlayBlocked=2, PlaySlide=4,\n    PlayStepUp=8, PlayDropRejected=16, PlayCeiling=32 };\nstruct PhysicsPlayState {\n    float x,y,z,nx,ny,nz,radius,halfHeight,skin;\n    std::uint32_t flags;\n};\nstatic_assert(sizeof(PhysicsPlayState)==40);\nusing BridgePlayStartFn=int(*)(void*,const float*,const float*,PhysicsPlayState*);\nusing BridgePlayStepFn=int(*)(void*,float,float,float,PhysicsPlayState*);"
  },
  {
    "path": "DataCtrl/EditorPhysicsBridge.h",
    "old": "m_add = reinterpret_cast<BridgeAddFn>(GetProcAddress(m_module,\"AmphyEditorBridgeAdd\"));",
    "new": "m_add = reinterpret_cast<BridgeAddFn>(GetProcAddress(m_module,\"AmphyEditorBridgeAdd\"));\n        m_playStart = reinterpret_cast<BridgePlayStartFn>(GetProcAddress(m_module,\"AmphyEditorBridgePlayStart\"));\n        m_playStep = reinterpret_cast<BridgePlayStepFn>(GetProcAddress(m_module,\"AmphyEditorBridgePlayStep\"));"
  },
  {
    "path": "DataCtrl/EditorPhysicsBridge.h",
    "old": "m_handle=nullptr;m_close=nullptr;m_ray=nullptr;m_add=nullptr;",
    "new": "m_handle=nullptr;m_close=nullptr;m_ray=nullptr;m_add=nullptr;m_playStart=nullptr;m_playStep=nullptr;"
  },
  {
    "path": "DataCtrl/EditorPhysicsBridge.h",
    "old": "    bool Ready() const noexcept { return m_handle!=nullptr; }",
    "new": "    bool Ready() const noexcept { return m_handle!=nullptr; }\n    bool PlayAvailable() const noexcept { return Ready() && m_playStart && m_playStep; }\n    bool PlayStart(const float* origin,const float* delta,PhysicsPlayState& state) const noexcept\n    { return PlayAvailable() && m_playStart(m_handle,origin,delta,&state)==1; }\n    bool PlayStep(float vx,float vy,float dt,PhysicsPlayState& state) const noexcept\n    { return PlayAvailable() && m_playStep(m_handle,vx,vy,dt,&state)==1; }"
  },
  {
    "path": "DataCtrl/EditorPhysicsBridge.h",
    "old": "    BridgeAddFn m_add=nullptr;",
    "new": "    BridgeAddFn m_add=nullptr;\n    BridgePlayStartFn m_playStart=nullptr;\n    BridgePlayStepFn m_playStep=nullptr;"
  },
  {
    "path": "Scene/SceneMap.h",
    "old": "\t\tvoid RefreshArea();",
    "new": "\t\tvoid RefreshArea();\n        bool PlaytestActive() const { return m_playActive; }\n        bool PlaytestAvailable() const { return m_physicsBridge.PlayAvailable(); }\n        const AmphyEditor::PhysicsPlayState& PlaytestState() const { return m_playState; }\n        void StartPlaytest();\n        void StopPlaytest(bool restoreCamera=true);"
  },
  {
    "path": "Scene/SceneMap.h",
    "old": "        AmphyEditor::PhysicsBridge m_physicsBridge;",
    "new": "        bool m_playActive=false;\n        AmphyEditor::PhysicsPlayState m_playState{};\n        ULONGLONG m_playTick=0;\n        float m_playAccumulator=0.0f;\n        D3DXVECTOR3 m_playOldEye{},m_playOldTarget{},m_playOldUp{};\n        void UpdatePlaytest();\n        void RenderPlaytest();\n        void FollowPlaytestCamera();\n        AmphyEditor::PhysicsBridge m_physicsBridge;"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    if (m_physicsBridge.Ready() && m_physicsGeneration!=m_pMapManagerAccessor->GetCollisionOverlayGeneration()) m_physicsBridge.Reset();",
    "new": "    if (m_physicsBridge.Ready() && m_physicsGeneration!=m_pMapManagerAccessor->GetCollisionOverlayGeneration()) {\n        StopPlaytest(false);m_physicsBridge.Reset();\n    }\n    UpdatePlaytest();"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "\tm_pMapManagerAccessor->UpdateEditing();",
    "new": "\tif(!m_playActive)m_pMapManagerAccessor->UpdateEditing();"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "\tSetColorOperation();\n\tOnRenderCenterCursor();\n\tRenderSelectedObject();",
    "new": "\tSetColorOperation();\n\tif(m_playActive)RenderPlaytest();\n\telse { OnRenderCenterCursor(); RenderSelectedObject(); }"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "void CSceneMap::CompileCurrentMap()",
    "new": "// W8: editor-local ground controller; no map mutations or legacy height snap.\nvoid CSceneMap::StartPlaytest()\n{\n    if (m_playActive || !m_pMapManagerAccessor || !m_pMapManagerAccessor->IsMapReady() ||\n        !m_pMapManagerAccessor->IsAbsoluteObjectZ() || !m_physicsBridge.PlayAvailable() ||\n        m_physicsGeneration!=m_pMapManagerAccessor->GetCollisionOverlayGeneration())\n    { LogBox(\"[ERROR] Playtest requires a current Jolt scene and W8 bridge DLL.\"); return; }\n    auto* frame=static_cast<CMainFrame*>(AfxGetMainWnd());\n    auto* view=frame?frame->GetActiveView():nullptr;\n    if(!view||::GetCapture()!=nullptr) return;\n    const auto target=ms_Camera->GetTarget();\n    const float origin[]={target.x,-target.y,target.z+250.0f};\n    const float delta[]={0,0,-2000.0f};\n    if(!m_physicsBridge.PlayStart(origin,delta,m_playState))\n    { LogBox(\"[ERROR] No clear, walkable spawn near the camera target. Move the camera to open ground.\"); return; }\n    m_playOldEye=ms_Camera->GetEye();m_playOldTarget=target;m_playOldUp=ms_Camera->GetUp();\n    m_playActive=true;m_playTick=GetTickCount64();m_playAccumulator=0;\n    view->SetFocus();\n    FollowPlaytestCamera();\n}\nvoid CSceneMap::StopPlaytest(bool restoreCamera)\n{\n    if(!m_playActive)return;\n    m_playActive=false;m_playAccumulator=0;\n    if(restoreCamera&&ms_Camera){\n        ms_Camera->SetViewParams(m_playOldEye,m_playOldTarget,m_playOldUp);\n        UpdateViewMatrix();\n    }\n}\nvoid CSceneMap::FollowPlaytestCamera()\n{\n    const D3DXVECTOR3 target(m_playState.x,-m_playState.y,m_playState.z+20.0f);\n    const D3DXVECTOR3 eye(target.x,target.y+650.0f,target.z+300.0f);\n    ms_Camera->SetViewParams(eye,target,D3DXVECTOR3(0,0,1));\n    UpdateViewMatrix();\n}\nvoid CSceneMap::UpdatePlaytest()\n{\n    if(!m_playActive)return;\n    if(!m_pMapManagerAccessor->IsMapReady()||!m_physicsBridge.PlayAvailable()||\n       m_physicsGeneration!=m_pMapManagerAccessor->GetCollisionOverlayGeneration())\n    { StopPlaytest(false); return; }\n    auto* frame=static_cast<CMainFrame*>(AfxGetMainWnd());\n    auto* view=frame?frame->GetActiveView():nullptr;\n    const auto now=GetTickCount64();\n    const float dt=(std::min)(0.1f,static_cast<float>(now-m_playTick)*0.001f);\n    m_playTick=now;\n    if(!view||::GetFocus()!=view->GetSafeHwnd()||\n       ::GetForegroundWindow()!=::GetAncestor(view->GetSafeHwnd(),GA_ROOT))\n    {m_playAccumulator=0;return;}\n    auto key=[](int k){return (::GetAsyncKeyState(k)&0x8000)!=0;};\n    if(key(VK_ESCAPE)){StopPlaytest();return;}\n    float x=float(key('D')||key(VK_RIGHT))-float(key('A')||key(VK_LEFT));\n    float y=float(key('W')||key(VK_UP))-float(key('S')||key(VK_DOWN));\n    const float len=std::hypot(x,y);\n    const float speed=key(VK_SHIFT)?400.0f:200.0f;\n    if(len>0){x*=speed/len;y*=speed/len;}\n    m_playAccumulator=(std::min)(m_playAccumulator+dt,0.1f);\n    constexpr float step=1.0f/60.0f;\n    while(m_playAccumulator>=step){\n        if(!m_physicsBridge.PlayStep(x,y,step,m_playState)){\n            StopPlaytest();LogBox(\"[ERROR] Jolt playtest step failed.\");return;\n        }\n        m_playAccumulator-=step;\n    }\n    FollowPlaytestCamera();\n}\nvoid CSceneMap::RenderPlaytest()\n{\n    if(!m_playActive)return;\n    const float x=m_playState.x,y=-m_playState.y,z=m_playState.z;\n    const float r=m_playState.radius,h=m_playState.halfHeight;\n    STATEMANAGER.SetTransform(D3DTS_WORLD,&GetIdentityMatrix());\n    SetColorOperation();\n    STATEMANAGER.SaveRenderState(D3DRS_ZENABLE,TRUE);\n    STATEMANAGER.SaveRenderState(D3DRS_LIGHTING,FALSE);\n    STATEMANAGER.SaveRenderState(D3DRS_FOGENABLE,FALSE);\n    SetDiffuseColor(0.25f,1.0f,0.45f);\n    RenderCircle3d(x,y,z-h,r,24);RenderCircle3d(x,y,z+h,r,24);\n    for(int i=0;i<8;++i){\n        const float a=6.28318530718f*float(i)/8.0f;\n        const float dx=r*std::cos(a),dy=r*std::sin(a);\n        RenderLine3d(x+dx,y+dy,z-h,x+dx,y+dy,z+h);\n        for(int j=0;j<8;++j){\n            const float p=1.57079632679f*float(j)/8.0f,q=1.57079632679f*float(j+1)/8.0f;\n            for(float sign:{-1.0f,1.0f})\n                RenderLine3d(x+dx*std::cos(p),y+dy*std::cos(p),z+sign*(h+r*std::sin(p)),\n                             x+dx*std::cos(q),y+dy*std::cos(q),z+sign*(h+r*std::sin(q)));\n        }\n    }\n    STATEMANAGER.RestoreRenderState(D3DRS_FOGENABLE);\n    STATEMANAGER.RestoreRenderState(D3DRS_LIGHTING);\n    STATEMANAGER.RestoreRenderState(D3DRS_ZENABLE);\n}\n\nvoid CSceneMap::CompileCurrentMap()"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "void CSceneMap::OnRenderCharacter()\n{",
    "new": "void CSceneMap::OnRenderCharacter()\n{\n    if(m_playActive)return;"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "\tswitch (m_iEditingMode)\n\t{\n\t\tcase EDITING_MODE_TERRAIN:\n\t\tcase EDITING_MODE_ATTRIBUTE:\n\t\t\tOnRenderTerrainEditingArea();",
    "new": "\tif(!m_playActive) switch (m_iEditingMode)\n\t{\n\t\tcase EDITING_MODE_TERRAIN:\n\t\tcase EDITING_MODE_ATTRIBUTE:\n\t\t\tOnRenderTerrainEditingArea();"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "ChooseAsset, Chrome };",
    "new": "ChooseAsset, Chrome, PlayStart, PlayStop, CreateMap };"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    const bool inMap=doc.GetActiveMode()==ID_VIEW_MAP;",
    "new": "    const bool inMap=doc.GetActiveMode()==ID_VIEW_MAP;\n    const bool playing=inMap&&scene->PlaytestActive();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    panelRects.clear();toolbar(ready);layout();",
    "new": "    panelRects.clear();\n    if(!playing)toolbar(ready);\n    layout();\n    if(!playing)newMapDialog();\n    if(playing) {\n        if(ImGui::Begin(\"Playtest\")) {\n            panelRect();const auto& p=scene->PlaytestState();\n            ImGui::TextColored(ImVec4(.4f,.9f,.6f,1),\"Jolt ground controller active\");\n            ImGui::Text(\"Position %.1f / %.1f / %.1f cm\",p.x,p.y,p.z);\n            ImGui::Text(\"Capsule radius %.1f, height %.1f cm\",p.radius,2*(p.radius+p.halfHeight));\n            ImGui::Text(\"Grounded %s | Blocked %s\",(p.flags&AmphyEditor::PlayGrounded)?\"yes\":\"no\",(p.flags&AmphyEditor::PlayBlocked)?\"yes\":\"no\");\n            ImGui::Text(\"Step %s | Slide %s | Drop rejected %s\",(p.flags&AmphyEditor::PlayStepUp)?\"yes\":\"no\",(p.flags&AmphyEditor::PlaySlide)?\"yes\":\"no\",(p.flags&AmphyEditor::PlayDropRejected)?\"yes\":\"no\");\n            ImGui::TextWrapped(\"WASD / arrows, Shift sprint, Esc stop. Map editing disabled.\");\n            button(\"Stop playtest\",PlayStop);\n        } ImGui::End();\n        ImGui::Render();ImGui_ImplDX9_RenderDrawData(ImGui::GetDrawData());return;\n    }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            button(\"Toggle collision display\",Collision,inMap);",
    "new": "            button(\"Start Jolt playtest\",PlayStart,inMap&&map->IsAbsoluteObjectZ()&&scene->ModernPhysicsReady()&&scene->PlaytestAvailable());\n            if(!scene->PlaytestAvailable())ImGui::TextDisabled(\"Load the new W8 bridge DLL\");\n            button(\"Toggle collision display\",Collision,inMap);"
  },
  {
    "path": "MainFrm.cpp",
    "old": "    const bool ready=map&&map->IsMapReady();",
    "new": "    const bool ready=map&&map->IsMapReady();\n    if(scene && scene->PlaytestActive()) {\n        if(command==PlayStop)scene->StopPlaytest();\n        return;\n    }\n    if(command==PlayStart) {\n        if(ready&&doc->GetActiveMode()==ID_VIEW_MAP)scene->StartPlaytest();\n        return;\n    }"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        UpdateMapControlBar();\n    };",
    "new": "        UpdateMapControlBar();\n    };\n    // File and placement actions may use hidden legacy handlers without leaving their bar visible.\n    auto hideMapPage=[&](){ if(AmphyUI::Enabled())ShowControlBar(&m_wndMapCtrlBar,FALSE,FALSE); };"
  },
  {
    "path": "MainFrm.cpp",
    "old": "case NewMap:showMapPage(IDC_MAP_TAB_FILE);fileAction(IDC_MAP_FILE_NEW);return;",
    "new": "case NewMap:showMapPage(IDC_MAP_TAB_FILE);fileAction(IDC_MAP_FILE_NEW);hideMapPage();return;"
  },
  {
    "path": "MainFrm.cpp",
    "old": "case OpenMap:showMapPage(IDC_MAP_TAB_FILE);fileAction(IDC_MAP_FILE_LOAD);return;",
    "new": "case OpenMap:showMapPage(IDC_MAP_TAB_FILE);fileAction(IDC_MAP_FILE_LOAD);hideMapPage();return;"
  },
  {
    "path": "MainFrm.cpp",
    "old": "case MapMode:showMapPage(IDC_MAP_TAB_FILE);return;",
    "new": "case MapMode:showMapPage(IDC_MAP_TAB_FILE);hideMapPage();return;"
  },
  {
    "path": "MainFrm.cpp",
    "old": "case ChooseAsset:showMapPage(IDC_MAP_TAB_OBJECT);scene->ChangeCursor(static_cast<DWORD>(value));break;",
    "new": "case ChooseAsset:showMapPage(IDC_MAP_TAB_OBJECT);scene->ChangeCursor(static_cast<DWORD>(value));hideMapPage();break;"
  },
  {
    "path": "WorldEditorView.cpp",
    "old": "    if (message==AmphyUI::CommandMessage && m_bInitialized) {",
    "new": "    if(m_bInitialized) {\n        auto* doc=GetDocument();\n        auto* scene=doc?doc->GetSceneMap():nullptr;\n        if(scene&&scene->PlaytestActive()) {\n            if(message==AmphyUI::CommandMessage){\n                if(wParam==AmphyUI::PlayStop)scene->StopPlaytest();\n                return 0;\n            }\n            if(message==WM_KEYDOWN&&wParam==VK_ESCAPE){scene->StopPlaytest();return 0;}\n            if((message>=WM_KEYFIRST&&message<=WM_KEYLAST)||(message>=WM_MOUSEFIRST&&message<=WM_MOUSELAST)){\n                AmphyUI::HandleMessage(GetSafeHwnd(),message,wParam,lParam);return 0;\n            }\n        }\n    }\n    if (message==AmphyUI::CommandMessage && m_bInitialized) {"
  },
  {
    "path": "WorldEditorView.cpp",
    "old": "    if (pMsg->hwnd==GetSafeHwnd() && pMsg->message>=WM_KEYFIRST",
    "new": "    if(m_bInitialized&&pMsg->message>=WM_KEYFIRST&&pMsg->message<=WM_KEYLAST) {\n        auto* doc=GetDocument();\n        if(doc&&doc->GetSceneMap()&&doc->GetSceneMap()->PlaytestActive()) {\n            if(pMsg->message==WM_KEYDOWN&&pMsg->wParam==VK_ESCAPE)doc->GetSceneMap()->StopPlaytest();\n            return TRUE;\n        }\n    }\n    if (pMsg->hwnd==GetSafeHwnd() && pMsg->message>=WM_KEYFIRST"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.h",
    "old": "bool CreateNewOutdoorMap();",
    "new": "bool CreateNewOutdoorMap(bool absoluteZ=false);"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "bool CMapManagerAccessor::CreateNewOutdoorMap()",
    "new": "bool CMapManagerAccessor::CreateNewOutdoorMap(bool absoluteZ)"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "        const auto destination = fs::absolute(fs::path(m_strNewMapName));",
    "new": "        if (absoluteZ && static_cast<unsigned int>(m_wNewMapSizeX)*m_wNewMapSizeY > 64)\n            throw std::runtime_error(\"Current Jolt compiler supports at most 64 terrain sectors.\");\n        const auto destination = fs::absolute(fs::path(m_strNewMapName));"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "        for (unsigned int y = 0; y < m_wNewMapSizeY; ++y)",
    "new": "        if (absoluteZ)\n        {\n            WriteNewMapText(staging / \"amphy-editor-mode.txt\", \"absolute-z-v1\\n\");\n            WriteNewMapText(staging / \"collision-bindings.json\",\n                \"{\\\"version\\\":1,\\\"attributePolicy\\\":\\\"3d-painted\\\",\\\"assets\\\":{}}\\n\");\n        }\n        for (unsigned int y = 0; y < m_wNewMapSizeY; ++y)"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "struct Asset { DWORD crc; std::string name; };",
    "new": "struct Asset { DWORD crc; std::string name; };\nstruct NewMapRequest { char name[49]{}; int x=1,y=1; bool jolt=true; };\nbool TakeNewMapRequest(NewMapRequest& request);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void post(Command c,LPARAM value=0) { if(host) ::PostMessageW(host,CommandMessage,c,value); }",
    "new": "bool newMapRequested=false, newMapPending=false;\nNewMapRequest newMap, pendingMap;\nvoid post(Command c,LPARAM value=0) {\n    if(c==NewMap){newMapRequested=true;return;}\n    if(host) ::PostMessageW(host,CommandMessage,c,value);\n}\nvoid newMapDialog() {\n    if(newMapRequested){ImGui::OpenPopup(\"Create map\");newMapRequested=false;}\n    if(ImGui::BeginPopupModal(\"Create map\",nullptr,ImGuiWindowFlags_AlwaysAutoResize)) {\n        ImGui::InputText(\"Map directory name\",newMap.name,sizeof(newMap.name));\n        ImGui::InputInt(\"Sectors X\",&newMap.x);ImGui::InputInt(\"Sectors Y\",&newMap.y);\n        ImGui::Checkbox(\"Jolt / absolute Z\",&newMap.jolt);\n        ImGui::TextWrapped(\"New maps reference existing terrain textures and environment files. Select those in the following dialogs.\");\n        const auto name=std::string(newMap.name);\n        const bool valid=!name.empty()&&name.find_first_not_of(\"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-\")==std::string::npos\n            &&newMap.x>=1&&newMap.x<=256&&newMap.y>=1&&newMap.y<=256\n            &&(!newMap.jolt||newMap.x*newMap.y<=64);\n        if(newMap.jolt)ImGui::TextDisabled(\"Current compiler: maximum 64 sectors in total.\");\n        ImGui::BeginDisabled(!valid||newMapPending);\n        if(ImGui::Button(\"Create\",ImVec2(130,0))){\n            pendingMap=newMap;newMapPending=true;\n            post(CreateMap);ImGui::CloseCurrentPopup();\n        }\n        ImGui::EndDisabled();\n        ImGui::SameLine();if(ImGui::Button(\"Cancel\",ImVec2(130,0)))ImGui::CloseCurrentPopup();\n        ImGui::EndPopup();\n    }\n}"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool Enabled() {",
    "new": "bool TakeNewMapRequest(NewMapRequest& request){\n    if(!newMapPending)return false;\n    request=pendingMap;newMapPending=false;return true;\n}\nbool Enabled() {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    host=nullptr;panelRects.clear();",
    "new": "    host=nullptr;newMapRequested=false;newMapPending=false;panelRects.clear();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::TextWrapped(\"F12 switches between modern and legacy UI.\");",
    "new": "        ImGui::TextWrapped(\"F12 switches between modern and legacy UI. Specialist legacy panels remain optional.\");"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case NewMap:showMapPage(IDC_MAP_TAB_FILE);fileAction(IDC_MAP_FILE_NEW);hideMapPage();return;",
    "new": "        case CreateMap:{\n            NewMapRequest request;\n            if(!map||!TakeNewMapRequest(request))return;\n            if(request.x<1||request.x>256||request.y<1||request.y>256)return;\n            map->SetNewMapName(request.name);\n            map->SetNewMapSizeX(static_cast<WORD>(request.x));\n            map->SetNewMapSizeY(static_cast<WORD>(request.y));\n            map->CreateNewOutdoorMap(request.jolt);\n            hideMapPage();return;\n        }\n        case NewMap:showMapPage(IDC_MAP_TAB_FILE);fileAction(IDC_MAP_FILE_NEW);hideMapPage();return;"
  },
  {
    "path": "MainFrm.cpp",
    "old": "            ShowControlBar(&m_wndFileToolBar,value?FALSE:TRUE,FALSE);",
    "new": "            ShowControlBar(&m_wndFileToolBar,value?FALSE:TRUE,FALSE);\n            ShowControlBar(&m_wndStatusBar,value?FALSE:TRUE,FALSE);"
  },
  {
    "path": "MainFrm.cpp",
    "old": "case BrushShape:showMapPage(IDC_MAP_TAB_TERRAIN);map->SetBrushShape(value==0?CTerrainAccessor::BRUSH_SHAPE_CIRCLE:CTerrainAccessor::BRUSH_SHAPE_SQUARE);break;",
    "new": "case BrushShape:showMapPage(IDC_MAP_TAB_TERRAIN);map->SetBrushShape(value==0?CTerrainAccessor::BRUSH_SHAPE_CIRCLE:CTerrainAccessor::BRUSH_SHAPE_SQUARE);hideMapPage();break;"
  },
  {
    "path": "MainFrm.cpp",
    "old": "                map->SetBrushType(modes[value]);",
    "new": "                map->SetBrushType(modes[value]);hideMapPage();"
  },
  {
    "path": "MainFrm.cpp",
    "old": "BOOL CMainFrame::OnCmdMsg (UINT nID, int nCode, void* pExtra, AFX_CMDHANDLERINFO* pHandlerInfo)\n{",
    "new": "BOOL CMainFrame::OnCmdMsg (UINT nID, int nCode, void* pExtra, AFX_CMDHANDLERINFO* pHandlerInfo)\n{\n    // Do not let legacy menu accelerators mutate a playtest scene.\n    if(!pHandlerInfo && nCode==CN_COMMAND) {\n        auto* doc=static_cast<CWorldEditorDoc*>(GetActiveDocument());\n        if(doc&&doc->GetSceneMap()&&doc->GetSceneMap()->PlaytestActive())return TRUE;\n    }"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "void CSceneMap::OnRender (BOOL bClear)\n{\n\tif (m_bTerrainShadowMapUpdateNeeded)",
    "new": "void CSceneMap::OnRender (BOOL bClear)\n{\n\tif (!m_playActive && m_bTerrainShadowMapUpdateNeeded)"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "\tif (EDITING_MODE_ATTRIBUTE == m_iEditingMode)\n\t{\n\t\tOnRenderSceneAttribute();",
    "new": "\tif (!m_playActive && EDITING_MODE_ATTRIBUTE == m_iEditingMode)\n\t{\n\t\tOnRenderSceneAttribute();"
  }
];
const rootArg=process.argv[2];if(!rootArg)throw Error('Usage: node tools/install-playtest.js <AC_work-editor-test>');
const root=fs.realpathSync(rootArg);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use test checkout only');
const editor=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
const originals=new Map(),changes=new Map();
for(const e of edits){
 const p=path.join(editor,e.path);
 if(!originals.has(p)){const b=fs.readFileSync(p);originals.set(p,b);changes.set(p,b.toString('latin1'));}
 let s=changes.get(p),crlf=s.includes('\r\n'),a=e.old,b=e.new;
 // Files modified by old installer can contain mixed line endings.
 const escape=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(escape(a),'g'),already=new RegExp(escape(b));
 const m=[...s.matchAll(old)];
 if(already.test(s))continue;
 if(m.length!==1)throw Error('Missing/ambiguous W8 anchor in '+e.path+': '+a.slice(0,100));
 b=b.replace(/\r?\n/g,crlf?'\r\n':'\n');
 changes.set(p,s.slice(0,m[0].index)+b+s.slice(m[0].index+m[0][0].length));
}
const backup=fs.mkdtempSync(path.join(root,'amphy-w8-backup-'));
const manifest=[];
for(const [p,b] of originals){const dest=path.join(backup,String(manifest.length)+'.bak');fs.writeFileSync(dest,b);manifest.push({path:p,backup:dest});}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [p,s] of changes)fs.writeFileSync(p,Buffer.from(s,'latin1'));}
catch(e){for(const [p,b] of originals)fs.writeFileSync(p,b);throw e;}
console.log('[OK] W8 candidate installed; backup '+backup);
console.log('Build new native bridge and full Debug x64 editor. Keep old EXE and DLL.');
