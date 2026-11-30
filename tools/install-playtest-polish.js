// GPL-3.0. Apply after one-click playtest; preserve local staging.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const edits=[
  {
    "path": "DockingBar/MapFilePage.cpp",
    "old": "\tDWORD dwFlag = OFN_ALLOWMULTISELECT | OFN_HIDEREADONLY | OFN_OVERWRITEPROMPT | OFN_NOCHANGEDIR;\n\tconst char* c_szFilter = \"Metin2 Collision Data File (*.mdc) |*.mdc|All Files (*.*)|*.*|\";\n\n\tCFileDialog FileOpener (FALSE, \"Save\", \"\", dwFlag, c_szFilter, this);\n\tif (FileOpener.DoModal())\n\t\tif (strlen (FileOpener.GetPathName()) > 0)\n\t\t{\n\t\t\tCWorldEditorApp * pApplication = (CWorldEditorApp*)AfxGetApp();\n\t\t\tCMapManagerAccessor * pMapManagerAccessor = pApplication->GetMapManagerAccessor();\n\t\t\tpMapManagerAccessor->SaveCollisionData (FileOpener.GetPathName());\n\t\t}",
    "new": "\tauto* app=static_cast<CWorldEditorApp*>(AfxGetApp());\n\tauto* map=app?app->GetMapManagerAccessor():nullptr;\n\tif(!map||!map->IsMapReady())return;\n\t// IFileSaveDialog rejects FOS_ALLOWMULTISELECT.\n\tCFileDialog dialog(FALSE,\"mdc\",\"collision.mdc\",\n\t\tOFN_HIDEREADONLY|OFN_OVERWRITEPROMPT|OFN_PATHMUSTEXIST|OFN_NOCHANGEDIR,\n\t\t\"Metin2 legacy collision (*.mdc)|*.mdc|All files (*.*)|*.*||\",this);\n\tif(dialog.DoModal()!=IDOK)return;\n\tconst CString filename=dialog.GetPathName();\n\tif(!filename.IsEmpty())map->SaveCollisionData(filename);"
  },
  {
    "path": "Scene/SceneMap.h",
    "old": "class CMonsterAreaInfo;",
    "new": "class CMonsterAreaInfo;\nclass CGraphicThingInstance;"
  },
  {
    "path": "Scene/SceneMap.h",
    "old": "        void StopPlaytest(bool restoreCamera=true);",
    "new": "        void StopPlaytest(bool restoreCamera=true);\n        float PlaytestSpeed() const { return m_playSpeed; }\n        void SetPlaytestSpeed(float value);\n        void SetPlaytestInputBlocked(bool value) { m_playInputBlocked=value; }\n        void PlaytestMouse(HWND hwnd,UINT msg,WPARAM wp,LPARAM lp,bool uiCaptured);\n        void ChoosePlaytestModel();\n        void SetPlaytestModel(const std::string& path);\n        void SetPlaytestIdle(const std::string& path) { m_playIdle=path; }\n        void SetPlaytestWalk(const std::string& path) { m_playWalk=path; }\n        const std::string& PlaytestModel() const { return m_playModel; }\n        const std::string& PlaytestIdle() const { return m_playIdle; }\n        const std::string& PlaytestWalk() const { return m_playWalk; }\n        const std::string& PlaytestVisualStatus() const { return m_playVisualStatus; }"
  },
  {
    "path": "Scene/SceneMap.h",
    "old": "        float m_playYaw=0.0f,m_playDistance=650.0f;",
    "new": "        float m_playYaw=0.0f,m_playDistance=650.0f,m_playPitch=0.4324078f;\n        float m_playSpeed=200.0f,m_playFacing=0.0f;\n        bool m_playOrbit=false,m_playOwnCapture=false,m_playInputBlocked=false;\n        bool m_playFasterHeld=false,m_playSlowerHeld=false;\n        POINT m_playLastMouse{};\n        HWND m_playCaptureWindow=nullptr;\n        std::string m_playModel=\"d:/ymir work/pc/warrior/warrior_novice.gr2\";\n        std::string m_playIdle=\"d:/ymir work/pc/warrior/general/wait.gr2\";\n        std::string m_playWalk=\"d:/ymir work/pc/warrior/general/walk.gr2\";\n        std::string m_playVisualStatus=\"Capsule fallback\";\n        CGraphicThingInstance* m_playVisual=nullptr;\n        bool m_playHasIdle=false,m_playHasWalk=false,m_playMoving=false;\n        int m_playMotion=-1;\n        void LoadPlaytestVisual();\n        void ClearPlaytestVisual();\n        void UpdatePlaytestVisual();\n        void EndPlaytestOrbit();"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "#include <cmath>",
    "new": "#include <cmath>\n#include <memory>\n#include <algorithm>\n#include \"../../EterGrnLib/ThingInstance.h\"\n#include \"../../EterGrnLib/Thing.h\"\n#include \"../../EterLib/ResourceManager.h\""
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    m_playYaw=0.0f;m_playDistance=650.0f;",
    "new": "    m_playYaw=0.0f;m_playDistance=715.0f;m_playPitch=0.4324078f;\n    m_playFacing=0.0f;m_playMoving=false;m_playInputBlocked=false;\n    m_playFasterHeld=m_playSlowerHeld=false;\n    LoadPlaytestVisual();\n    UpdatePlaytestVisual();"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    m_playActive=false;m_playAccumulator=0;",
    "new": "    m_playActive=false;m_playAccumulator=0;\n    EndPlaytestOrbit();\n    ClearPlaytestVisual();\n    m_playInputBlocked=false;"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    const D3DXVECTOR3 eye(target.x+m_playDistance*std::sin(m_playYaw),\n        target.y+m_playDistance*std::cos(m_playYaw),target.z+m_playDistance*(300.0f/650.0f));",
    "new": "    const float horizontal=m_playDistance*std::cos(m_playPitch);\n    const D3DXVECTOR3 eye(target.x+horizontal*std::sin(m_playYaw),\n        target.y+horizontal*std::cos(m_playYaw),target.z+m_playDistance*std::sin(m_playPitch));"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    {m_playAccumulator=0;return;}\n    auto key=[](int k){return (::GetAsyncKeyState(k)&0x8000)!=0;};\n    if(key(VK_ESCAPE)){StopPlaytest();return;}",
    "new": "    {EndPlaytestOrbit();m_playAccumulator=0;m_playMoving=false;return;}\n    auto key=[](int k){return (::GetAsyncKeyState(k)&0x8000)!=0;};\n    if(key(VK_ESCAPE)){StopPlaytest();return;}\n    if(m_playInputBlocked){m_playAccumulator=0;m_playMoving=false;UpdatePlaytestVisual();return;}\n    const bool faster=key(VK_ADD)||key(VK_OEM_PLUS),slower=key(VK_SUBTRACT)||key(VK_OEM_MINUS);\n    if(faster&&!m_playFasterHeld)SetPlaytestSpeed(m_playSpeed+25.0f);\n    if(slower&&!m_playSlowerHeld)SetPlaytestSpeed(m_playSpeed-25.0f);\n    m_playFasterHeld=faster;m_playSlowerHeld=slower;"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    const float speed=key(VK_SHIFT)?400.0f:200.0f;",
    "new": "    const float speed=m_playSpeed*(key(VK_SHIFT)?2.0f:1.0f);"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    m_playDistance=(std::max)(120.0f,(std::min)(1800.0f,m_playDistance+dt*700.0f*(float(key('F'))-float(key('R')))));\n    // Rotate screen-relative movement into positive-Y map coordinates.\n    const float c=std::cos(m_playYaw),s=std::sin(m_playYaw);\n    const float vx=x*c-y*s,vy=x*s+y*c;",
    "new": "    m_playDistance=(std::max)(120.0f,(std::min)(12000.0f,m_playDistance+dt*(std::max)(700.0f,m_playDistance)* (float(key('F'))-float(key('R')))));\n    // Right-handed render view: right = forward cross up, then invert render Y.\n    const float c=std::cos(m_playYaw),s=std::sin(m_playYaw);\n    const float vx=-x*c-y*s,vy=-x*s+y*c;\n    const float oldX=m_playState.x,oldY=m_playState.y;\n    bool stepped=false;"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "        m_playAccumulator-=step;\n    }\n    FollowPlaytestCamera();",
    "new": "        m_playAccumulator-=step;stepped=true;\n    }\n    if(stepped){\n        const float dx=m_playState.x-oldX,dy=m_playState.y-oldY;\n        m_playMoving=std::hypot(dx,dy)>0.01f;\n        if(m_playMoving)m_playFacing=D3DXToDegree(std::atan2(dx,dy));\n    }\n    UpdatePlaytestVisual();\n    FollowPlaytestCamera();"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "void CSceneMap::RenderPlaytest()\n{\n    if(!m_playActive)return;",
    "new": "void CSceneMap::SetPlaytestSpeed(float value)\n{\n    if(std::isfinite(value))m_playSpeed=(std::max)(50.0f,(std::min)(450.0f,value));\n}\nvoid CSceneMap::EndPlaytestOrbit()\n{\n    const HWND owner=m_playCaptureWindow;\n    const bool release=m_playOwnCapture;\n    m_playOrbit=false;m_playOwnCapture=false;m_playCaptureWindow=nullptr;\n    if(release&&owner&&::GetCapture()==owner)::ReleaseCapture();\n}\nvoid CSceneMap::PlaytestMouse(HWND hwnd,UINT msg,WPARAM wp,LPARAM lp,bool uiCaptured)\n{\n    if(!m_playActive)return;\n    if(msg==WM_KILLFOCUS||msg==WM_CANCELMODE||msg==WM_CAPTURECHANGED||msg==WM_RBUTTONUP){\n        EndPlaytestOrbit();return;\n    }\n    const POINT p{static_cast<short>(LOWORD(lp)),static_cast<short>(HIWORD(lp))};\n    if(msg==WM_RBUTTONDOWN&&!uiCaptured){\n        m_playOrbit=true;m_playLastMouse=p;m_playCaptureWindow=hwnd;\n        if(!::GetCapture()){::SetCapture(hwnd);m_playOwnCapture=::GetCapture()==hwnd;}\n        return;\n    }\n    if(msg==WM_MOUSEMOVE&&m_playOrbit){\n        if(!(wp&MK_RBUTTON)){EndPlaytestOrbit();return;}\n        m_playYaw=std::remainder(m_playYaw+float(p.x-m_playLastMouse.x)*0.005f,6.28318530718f);\n        m_playPitch=(std::max)(-0.20f,(std::min)(1.35f,m_playPitch+float(p.y-m_playLastMouse.y)*0.005f));\n        m_playLastMouse=p;\n    }\n    if(msg==WM_MOUSEWHEEL&&!uiCaptured){\n        const float ticks=float(GET_WHEEL_DELTA_WPARAM(wp))/float(WHEEL_DELTA);\n        m_playDistance=(std::max)(120.0f,(std::min)(12000.0f,m_playDistance*std::pow(0.85f,ticks)));\n    }\n}\nvoid CSceneMap::SetPlaytestModel(const std::string& path)\n{\n    if(m_playActive||m_playModel==path)return;\n    m_playModel=path;\n    const auto parent=std::filesystem::path(path).parent_path();\n    m_playIdle=path.empty()?\"\":(parent/\"general\"/\"wait.gr2\").string();\n    m_playWalk=path.empty()?\"\":(parent/\"general\"/\"walk.gr2\").string();\n}\nvoid CSceneMap::ChoosePlaytestModel()\n{\n    if(m_playActive)return;\n    CFileDialog dialog(TRUE,\"gr2\",nullptr,OFN_FILEMUSTEXIST|OFN_PATHMUSTEXIST|OFN_NOCHANGEDIR,\n        \"Granny model (*.gr2)|*.gr2||\",AfxGetMainWnd());\n    if(dialog.DoModal()==IDOK)SetPlaytestModel(static_cast<LPCSTR>(dialog.GetPathName()));\n}\nvoid CSceneMap::ClearPlaytestVisual()\n{\n    if(m_playVisual){m_playVisual->Clear();delete m_playVisual;m_playVisual=nullptr;}\n    m_playHasIdle=m_playHasWalk=false;m_playMotion=-1;\n}\nvoid CSceneMap::LoadPlaytestVisual()\n{\n    ClearPlaytestVisual();\n    m_playVisualStatus=\"Capsule fallback\";\n    if(m_playModel.empty())return;\n    // The preview has no collision registration, actor movement or root motion.\n    auto load=[](const std::string& path,CGraphicThing::TRef& ref)->CGraphicThing*{\n        if(path.empty())return nullptr;\n        auto& rm=CResourceManager::Instance();\n        if(!rm.IsFileExist(path.c_str()))return nullptr;\n        auto* res=rm.GetResourcePointer(path.c_str());\n        if(!res||!res->IsType(CGraphicThing::Type()))return nullptr;\n        auto* thing=static_cast<CGraphicThing*>(res);\n        ref.SetPointer(thing);return thing;\n    };\n    auto destroy=[](CGraphicThingInstance* p){if(p){p->Clear();delete p;}};\n    try {\n        CGraphicThing::TRef modelRef;\n        auto* model=load(m_playModel,modelRef);\n        if(!model||!model->CheckModelIndex(0)||!model->GetModelPointer(0)){\n            m_playVisualStatus=\"Model missing/invalid; using capsule\";return;\n        }\n        std::unique_ptr<CGraphicThingInstance,decltype(destroy)> visual(new CGraphicThingInstance,destroy);\n        visual->ReserveModelThing(1);visual->ReserveModelInstance(1);\n        visual->RegisterModelThing(0,model);\n        if(!visual->SetModelInstance(0,0,0)){m_playVisualStatus=\"Model instance failed; using capsule\";return;}\n        CGraphicThing::TRef idleRef,walkRef;\n        auto* idle=load(m_playIdle,idleRef);auto* walk=load(m_playWalk,walkRef);\n        m_playHasIdle=idle&&idle->CheckMotionIndex(0)&&idle->GetMotionPointer(0);\n        m_playHasWalk=walk&&walk->CheckMotionIndex(0)&&walk->GetMotionPointer(0);\n        if(m_playHasIdle)visual->RegisterMotionThing(0,idle);\n        if(m_playHasWalk)visual->RegisterMotionThing(1,walk);\n        visual->Show();\n        m_playVisual=visual.release();\n        m_playVisualStatus=(m_playHasIdle&&m_playHasWalk)?\"GR2 body + idle/walk\":\"GR2 body; missing animation(s)\";\n    }catch(const std::exception& e){ClearPlaytestVisual();m_playVisualStatus=std::string(\"Capsule fallback: \")+e.what();}\n}\nvoid CSceneMap::UpdatePlaytestVisual()\n{\n    if(!m_playVisual)return;\n    const float feet=m_playState.z-m_playState.radius-m_playState.halfHeight-m_playState.skin;\n    m_playVisual->SetPosition(m_playState.x,-m_playState.y,feet);\n    m_playVisual->SetRotation(m_playFacing);\n    const int motion=m_playMoving&&m_playHasWalk?1:(m_playHasIdle?0:(m_playHasWalk?1:-1));\n    if(motion>=0&&motion!=m_playMotion){\n        if(m_playVisual->SetMotion(static_cast<DWORD>(motion),0.15f,0,1.0f))m_playMotion=motion;\n    }\n    m_playVisual->Transform();\n    m_playVisual->Update();\n    m_playVisual->Deform();\n}\nvoid CSceneMap::RenderPlaytest()\n{\n    if(!m_playActive)return;\n    if(m_playVisual){\n        SetDiffuseOperation();\n        m_playVisual->Render();\n        m_playVisual->BlendRender();\n        return;\n    }"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    if(m_playBuildProcess)CloseHandle(m_playBuildProcess);",
    "new": "    if(m_playBuildProcess)CloseHandle(m_playBuildProcess);\n    EndPlaytestOrbit();\n    ClearPlaytestVisual();"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "CreateMap, PlayStartAt };",
    "new": "CreateMap, PlayStartAt, PlayChooseModel };"
  },
  {
    "path": "WorldEditorView.cpp",
    "old": "            if((message>=WM_KEYFIRST&&message<=WM_KEYLAST)||(message>=WM_MOUSEFIRST&&message<=WM_MOUSELAST)){\n                AmphyUI::HandleMessage(GetSafeHwnd(),message,wParam,lParam);return 0;\n            }",
    "new": "            if(message==WM_KILLFOCUS||message==WM_CANCELMODE||message==WM_CAPTURECHANGED)\n                scene->PlaytestMouse(GetSafeHwnd(),message,wParam,lParam,true);\n            if((message>=WM_KEYFIRST&&message<=WM_KEYLAST)||(message>=WM_MOUSEFIRST&&message<=WM_MOUSELAST)){\n                const bool captured=AmphyUI::HandleMessage(GetSafeHwnd(),message,wParam,lParam);\n                scene->PlaytestMouse(GetSafeHwnd(),message,wParam,lParam,captured);return 0;\n            }"
  },
  {
    "path": "WorldEditorView.cpp",
    "old": "        if(scene&&scene->PlaytestActive()) {",
    "new": "        if(scene&&message==AmphyUI::CommandMessage&&wParam==AmphyUI::PlayChooseModel){scene->ChoosePlaytestModel();return 0;}\n        if(scene&&scene->PlaytestActive()) {"
  },
  {
    "path": "WorldEditorView.cpp",
    "old": "            if(pMsg->message==WM_KEYDOWN&&pMsg->wParam==VK_ESCAPE)doc->GetSceneMap()->StopPlaytest();\n            return TRUE;",
    "new": "            if(pMsg->message==WM_KEYDOWN&&pMsg->wParam==VK_ESCAPE){doc->GetSceneMap()->StopPlaytest();return TRUE;}\n            if(AmphyUI::CaptureKeyboard()){::TranslateMessage(pMsg);::DispatchMessage(pMsg);}\n            return TRUE;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::TextWrapped(\"WASD / arrows: move; Shift: sprint; Q/E: orbit; R/F: zoom; Esc: stop. Map editing disabled.\");",
    "new": "            float speed=scene->PlaytestSpeed();\n            if(ImGui::DragFloat(\"Speed (cm/s)\",&speed,2.0f,50.0f,450.0f,\"%.0f\",ImGuiSliderFlags_AlwaysClamp))scene->SetPlaytestSpeed(speed);\n            ImGui::TextWrapped(\"%s\",scene->PlaytestVisualStatus().c_str());\n            ImGui::TextWrapped(\"WASD / arrows: move; Shift: sprint; +/-: speed; RMB drag / Q/E: orbit; wheel / R/F: zoom; Esc: stop. Map editing disabled.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::Render();ImGui_ImplDX9_RenderDrawData(ImGui::GetDrawData());return;",
    "new": "        scene->SetPlaytestInputBlocked(ImGui::GetIO().WantCaptureKeyboard);\n        ImGui::Render();ImGui_ImplDX9_RenderDrawData(ImGui::GetDrawData());return;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            const bool canPlay=inMap&&map->IsAbsoluteObjectZ()&&scene->ModernPhysicsReady()&&scene->PlaytestAvailable();",
    "new": "            if(ImGui::TreeNode(\"Playtest character / controls\")){\n                ImGui::BeginDisabled(scene->PlaytestPreparing());\n                if(ImGui::Button(\"Warrior\"))scene->SetPlaytestModel(\"d:/ymir work/pc/warrior/warrior_novice.gr2\");\n                ImGui::SameLine();if(ImGui::Button(\"Ninja\"))scene->SetPlaytestModel(\"d:/ymir work/pc/assassin/assassin_novice.gr2\");\n                ImGui::SameLine();if(ImGui::Button(\"Capsule\"))scene->SetPlaytestModel(\"\");\n                if(ImGui::Button(\"Browse GR2 model...\"))post(PlayChooseModel);\n                char model[1024]{},idle[1024]{},walk[1024]{};\n                strncpy_s(model,sizeof(model),scene->PlaytestModel().c_str(),_TRUNCATE);\n                if(ImGui::InputText(\"Model path\",model,sizeof(model)))scene->SetPlaytestModel(model);\n                strncpy_s(idle,sizeof(idle),scene->PlaytestIdle().c_str(),_TRUNCATE);\n                strncpy_s(walk,sizeof(walk),scene->PlaytestWalk().c_str(),_TRUNCATE);\n                if(ImGui::InputText(\"Idle GR2\",idle,sizeof(idle)))scene->SetPlaytestIdle(idle);\n                if(ImGui::InputText(\"Walk GR2\",walk,sizeof(walk)))scene->SetPlaytestWalk(walk);\n                ImGui::TextWrapped(\"Choose matching skeleton animations. Missing model falls back to capsule.\");\n                ImGui::EndDisabled();\n                float speed=scene->PlaytestSpeed();\n                if(ImGui::DragFloat(\"Speed (cm/s)\",&speed,2.0f,50.0f,450.0f,\"%.0f\",ImGuiSliderFlags_AlwaysClamp))scene->SetPlaytestSpeed(speed);\n                ImGui::TreePop();\n            }\n            const bool canPlay=inMap&&map->IsAbsoluteObjectZ()&&scene->ModernPhysicsReady()&&scene->PlaytestAvailable();"
  }
];
const rootArg=process.argv[2];if(!rootArg)throw Error('Usage: node tools/install-playtest-polish.js <AC_work-editor-test>');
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
const backup=fs.mkdtempSync(path.join(root,'amphy-playtest-polish-backup-'));
const manifest=[];
for(const [p,b] of originals){const dest=path.join(backup,String(manifest.length)+'.bak');fs.writeFileSync(dest,b);manifest.push({path:p,backup:dest});}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [p,s] of changes)fs.writeFileSync(p,Buffer.from(s,'latin1'));}
catch(e){for(const [p,b] of originals)fs.writeFileSync(p,b);throw e;}
console.log('[OK] Playtest controls and legacy collision dialog installed; backup '+backup);
console.log('Build new native bridge and full Debug x64 editor. Keep old EXE and DLL.');
