// GPL-3.0. W9 first functional workspace, not a second map model.
#include "StdAfx.h"
#include "ModernUI.h"
#include "WorldEditorDoc.h"
#include "MainFrm.h"
#include "imgui.h"
#include "imgui_internal.h"
#include "backends/imgui_impl_win32.h"
#include "backends/imgui_impl_dx9.h"
#include <algorithm>
#include <array>
#include <cctype>
#include <cstring>
#include <string>
#include <vector>
extern IMGUI_IMPL_API LRESULT ImGui_ImplWin32_WndProcHandler(HWND,UINT,WPARAM,LPARAM);
namespace AmphyUI {
namespace {
ImGuiContext* ctx=nullptr;
HWND host=nullptr;
bool initialLayout=true, enabled=true, checkedEnvironment=false;
bool mouseScene[3]{};
std::array<bool,256> keyScene{};
std::vector<Asset> assets;
std::vector<ImVec4> panelRects;
void panelRect() { const auto p=ImGui::GetWindowPos(),s=ImGui::GetWindowSize(); panelRects.emplace_back(p.x,p.y,p.x+s.x,p.y+s.y); }
bool overPanel(HWND hwnd,UINT msg,LPARAM lp) {
    POINT p{static_cast<short>(LOWORD(lp)),static_cast<short>(HIWORD(lp))};
    if(msg==WM_MOUSEWHEEL||msg==WM_MOUSEHWHEEL)::ScreenToClient(hwnd,&p);
    for(const auto& r:panelRects)if(p.x>=r.x&&p.x<r.z&&p.y>=r.y&&p.y<r.w)return true;
    return false;
}
bool assetRefresh=true;
char assetSearch[160]{}, sceneSearch[160]{};
bool newMapRequested=false, newMapPending=false;
NewMapRequest newMap, pendingMap;
float spawnXYZ[3]{};
bool spawnPending=false;
PlaySpawnRequest pendingSpawn;
void post(Command c,LPARAM value=0) {
    if(c==NewMap){newMapRequested=true;return;}
    if(host) ::PostMessageW(host,CommandMessage,c,value);
}
void newMapDialog() {
    if(newMapRequested){ImGui::OpenPopup("Create map");newMapRequested=false;}
    if(ImGui::BeginPopupModal("Create map",nullptr,ImGuiWindowFlags_AlwaysAutoResize)) {
        ImGui::InputText("Map directory name",newMap.name,sizeof(newMap.name));
        ImGui::InputInt("Sectors X",&newMap.x);ImGui::InputInt("Sectors Y",&newMap.y);
        ImGui::Checkbox("Jolt / absolute Z",&newMap.jolt);
        ImGui::TextWrapped("New maps reference existing terrain textures and environment files. Select those in the following dialogs.");
        const auto name=std::string(newMap.name);
        const bool valid=!name.empty()&&name.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")==std::string::npos
            &&newMap.x>=1&&newMap.x<=256&&newMap.y>=1&&newMap.y<=256
            &&(!newMap.jolt||newMap.x*newMap.y<=64);
        if(newMap.jolt)ImGui::TextDisabled("Current compiler: maximum 64 sectors in total.");
        ImGui::BeginDisabled(!valid||newMapPending);
        if(ImGui::Button("Create",ImVec2(130,0))){
            pendingMap=newMap;newMapPending=true;
            post(CreateMap);ImGui::CloseCurrentPopup();
        }
        ImGui::EndDisabled();
        ImGui::SameLine();if(ImGui::Button("Cancel",ImVec2(130,0)))ImGui::CloseCurrentPopup();
        ImGui::EndPopup();
    }
}
bool contains(const std::string& value,const char* pattern) {
    auto lower=[](unsigned char c){return static_cast<char>(std::tolower(c));};
    std::string a=value,b=pattern;
    std::transform(a.begin(),a.end(),a.begin(),lower);std::transform(b.begin(),b.end(),b.begin(),lower);
    return a.find(b)!=std::string::npos;
}
void theme(HWND hwnd) {
    auto& s=ImGui::GetStyle();
    ImGui::StyleColorsDark();
    s.WindowRounding=5;s.FrameRounding=4;s.PopupRounding=5;s.GrabRounding=3;
    s.WindowPadding=ImVec2(10,9);s.FramePadding=ImVec2(8,5);s.ItemSpacing=ImVec2(7,6);
    s.Colors[ImGuiCol_WindowBg]=ImVec4(.095f,.108f,.13f,.98f);
    s.Colors[ImGuiCol_TitleBgActive]=ImVec4(.14f,.18f,.24f,1);
    s.Colors[ImGuiCol_FrameBg]=ImVec4(.17f,.20f,.25f,1);
    s.Colors[ImGuiCol_Button]=ImVec4(.19f,.29f,.42f,1);
    s.Colors[ImGuiCol_ButtonHovered]=ImVec4(.27f,.43f,.64f,1);
    s.Colors[ImGuiCol_Header]=ImVec4(.19f,.30f,.44f,1);
    s.Colors[ImGuiCol_CheckMark]=ImVec4(.40f,.72f,.98f,1);
    float dpi=ImGui_ImplWin32_GetDpiScaleForHwnd(hwnd);
    dpi=(std::max)(1.0f,(std::min)(dpi,3.0f));
    s.ScaleAllSizes(dpi);s.FontScaleDpi=dpi;
}
bool init(HWND hwnd,IDirect3DDevice9* d) {
    if(ctx) return true;
    if(!hwnd||!d) return false;
    IMGUI_CHECKVERSION();
    ctx=ImGui::CreateContext();
    if(!ctx) return false;
    ImGui::SetCurrentContext(ctx);
    auto& io=ImGui::GetIO();
    io.ConfigFlags|=ImGuiConfigFlags_DockingEnable|ImGuiConfigFlags_NavEnableKeyboard;
    // The engine owns a single swap chain. No additional platform windows.
    io.IniFilename=nullptr;
    theme(hwnd);
    if(!ImGui_ImplWin32_Init(hwnd)) { ImGui::DestroyContext(ctx);ctx=nullptr;return false; }
    if(!ImGui_ImplDX9_Init(d)) { ImGui_ImplWin32_Shutdown();ImGui::DestroyContext(ctx);ctx=nullptr;return false; }
    host=hwnd;initialLayout=true;assetRefresh=true;post(Chrome,1);return true;
}
void item(const char* label,Command c,bool allowed=true) {
    if(ImGui::MenuItem(label,nullptr,false,allowed)) post(c);
}
// Compact scalable vector glyphs, independent of bitmap resources and fonts.
void button(const char* name,Command c,bool allowed=true) {
    ImGui::BeginDisabled(!allowed);
    std::string label="     ";label+=name;
    ImGui::PushStyleVar(ImGuiStyleVar_ButtonTextAlign,ImVec2(0,0.5f));
    if(ImGui::Button(label.c_str(),ImVec2(-1,0)))post(c);
    ImGui::PopStyleVar();
    const auto a=ImGui::GetItemRectMin(), b=ImGui::GetItemRectMax();
    const float d=ImGui::GetFontSize()*0.72f;
    const ImVec2 p(a.x+ImGui::GetStyle().FramePadding.x,(a.y+b.y-d)*0.5f);
    auto point=[&](float x,float y){return ImVec2(p.x+x*d,p.y+y*d);};
    auto* draw=ImGui::GetWindowDrawList();
    const ImU32 color=ImGui::GetColorU32(ImGuiCol_Text);
    const float stroke=(std::max)(1.0f,d*0.12f);
    auto line=[&](float x,float y,float u,float v){draw->AddLine(point(x,y),point(u,v),color,stroke);};
    auto rect=[&](float x,float y,float u,float v){draw->AddRect(point(x,y),point(u,v),color,0,0,stroke);};
    switch(c) {
        case OpenMap:case MapFile:case Properties:case ChooseAsset:
            line(0,.35f,0,1);line(0,1,1,1);line(1,1,1,.35f);line(1,.35f,.48f,.35f);line(.48f,.35f,.32f,.1f);line(.32f,.1f,0,.1f);line(0,.1f,0,.35f);break;
        case NewMap:rect(.05f,.05f,.95f,.95f);line(.25f,.5f,.75f,.5f);line(.5f,.25f,.5f,.75f);break;
        case SaveMap:rect(.05f,.05f,.95f,.95f);rect(.25f,.05f,.75f,.35f);rect(.25f,.65f,.75f,.95f);break;
        case Undo:case Redo:{
            const float a=c==Undo?.1f:.9f,b=c==Undo?.9f:.1f,m=c==Undo?.35f:.65f;
            line(a,.35f,b,.35f);line(a,.35f,m,.05f);line(a,.35f,m,.65f);line(b,.35f,b,.9f);break;}
        case Terrain:line(0,.95f,.35f,.25f);line(.35f,.25f,.6f,.68f);line(.6f,.68f,.78f,.42f);line(.78f,.42f,1,.95f);line(0,.95f,1,.95f);break;
        case Compile:line(.1f,.9f,.65f,.35f);rect(.47f,.05f,.95f,.36f);break;
        case LoadPhysics:case Collision:case LoadOverlay:rect(.1f,.1f,.9f,.9f);line(.1f,.1f,.9f,.9f);line(.9f,.1f,.1f,.9f);break;
        case ClearOverlay:line(.15f,.15f,.85f,.85f);line(.85f,.15f,.15f,.85f);break;
        default:rect(.1f,.1f,.9f,.9f);line(.1f,.5f,.9f,.5f);line(.5f,.1f,.5f,.9f);break;
    }
    if(ImGui::IsItemHovered(ImGuiHoveredFlags_AllowWhenDisabled))ImGui::SetTooltip("%s",name);
    ImGui::EndDisabled();
}
void toolbar(bool ready) {
    if(ImGui::BeginMainMenuBar()) {
        panelRect();
        if(ImGui::BeginMenu("Map")) { item("New map...",NewMap);item("Open map...",OpenMap);item("Save map",SaveMap,ready);ImGui::EndMenu(); }
        if(ImGui::BeginMenu("Edit")) { item("Undo",Undo,ready);item("Redo",Redo,ready);ImGui::EndMenu(); }
        if(ImGui::BeginMenu("Workspace")) { item("Map",MapMode);item("Object / animation",ObjectMode);item("Effect",EffectMode);item("Fly",FlyMode);ImGui::Separator();item("Toggle legacy tools",LegacyPanel);item("Legacy UI (F12)",Toggle);ImGui::EndMenu(); }
        if(ImGui::BeginMenu("View")) { item("Wireframe",Wireframe,ready);item("Collision",Collision,ready);item("Patch grid",PatchGrid,ready);ImGui::EndMenu(); }
        if(ImGui::BeginMenu("Build")) { item("Compile map package...",Compile,ready);item("Load verified Jolt scene...",LoadPhysics,ready);item("Load collision overlay...",LoadOverlay,ready);item("Clear overlay",ClearOverlay,ready);ImGui::EndMenu(); }
        ImGui::TextDisabled("Amphy  |  DX9Ex");
        ImGui::EndMainMenuBar();
    }
}
void layout() {
    const auto* v=ImGui::GetMainViewport();
    const auto id=ImHashStr("AmphyEditorDock");
    const auto flags=ImGuiDockNodeFlags_PassthruCentralNode;
    if(initialLayout && v->WorkSize.x>420 && v->WorkSize.y>280) {
        ImGui::DockBuilderRemoveNode(id);
        ImGui::DockBuilderAddNode(id,ImGuiDockNodeFlags_DockSpace|flags);
        ImGui::DockBuilderSetNodeSize(id,v->WorkSize);
        ImGuiID middle=id,left,right,bottom;
        ImGui::DockBuilderSplitNode(middle,ImGuiDir_Left,.23f,&left,&middle);
        ImGui::DockBuilderSplitNode(middle,ImGuiDir_Right,.29f,&right,&middle);
        ImGui::DockBuilderSplitNode(middle,ImGuiDir_Down,.27f,&bottom,&middle);
        ImGui::DockBuilderDockWindow("Workspace",left);
        ImGui::DockBuilderDockWindow("Scene hierarchy",left);
        ImGui::DockBuilderDockWindow("Inspector",right);
        ImGui::DockBuilderDockWindow("Terrain tools",right);
        ImGui::DockBuilderDockWindow("Assets",bottom);
        ImGui::DockBuilderDockWindow("Build and diagnostics",bottom);
        ImGui::DockBuilderFinish(id);initialLayout=false;
    }
    ImGui::DockSpaceOverViewport(id,v,flags);
}
}
bool TakeNewMapRequest(NewMapRequest& request){
    if(!newMapPending)return false;
    request=pendingMap;newMapPending=false;return true;
}
bool TakePlaySpawnRequest(PlaySpawnRequest& request){
    if(!spawnPending)return false;
    request=pendingSpawn;spawnPending=false;return true;
}
bool Enabled() {
    if(!checkedEnvironment) {
        wchar_t value[32]{};GetEnvironmentVariableW(L"AMPHY_EDITOR_UI",value,32);
        enabled=_wcsicmp(value,L"legacy")!=0;checkedEnvironment=true;
    }
    return enabled;
}
bool Ready(){return ctx!=nullptr;}
void ToggleEnabled(){enabled=!Enabled();if(!enabled)Shutdown();}
void Shutdown() {
    if(ctx) { ImGui::SetCurrentContext(ctx);ImGui_ImplDX9_Shutdown();ImGui_ImplWin32_Shutdown();ImGui::DestroyContext(ctx);ctx=nullptr; }
    host=nullptr;newMapRequested=false;newMapPending=false;spawnPending=false;panelRects.clear();mouseScene[0]=mouseScene[1]=mouseScene[2]=false;keyScene.fill(false);assets.clear();
}
void BeforeReset(){if(ctx){ImGui::SetCurrentContext(ctx);ImGui_ImplDX9_InvalidateDeviceObjects();}}
bool CaptureKeyboard(){return Enabled()&&ctx&&ImGui::GetIO().WantCaptureKeyboard;}
bool CanToggle(){return !mouseScene[0]&&!mouseScene[1]&&!mouseScene[2]&&std::none_of(keyScene.begin(),keyScene.end(),[](bool down){return down;});}
bool HandleMessage(HWND hwnd,UINT msg,WPARAM wp,LPARAM lp) {
    if(!Enabled()||!ctx||hwnd!=host)return false;
    ImGui::SetCurrentContext(ctx);
    ImGui_ImplWin32_WndProcHandler(hwnd,msg,wp,lp);
    const auto& io=ImGui::GetIO();
    const bool sceneDrag=mouseScene[0]||mouseScene[1]||mouseScene[2];
    int buttonIndex=-1;bool down=false;
    switch(msg) {
        case WM_LBUTTONDOWN:case WM_LBUTTONDBLCLK:buttonIndex=0;down=true;break;
        case WM_RBUTTONDOWN:case WM_RBUTTONDBLCLK:buttonIndex=1;down=true;break;
        case WM_MBUTTONDOWN:case WM_MBUTTONDBLCLK:buttonIndex=2;down=true;break;
        case WM_LBUTTONUP:buttonIndex=0;break;case WM_RBUTTONUP:buttonIndex=1;break;case WM_MBUTTONUP:buttonIndex=2;break;
    }
    const bool mouseCaptured=io.WantCaptureMouse || ((buttonIndex>=0||msg==WM_MOUSEMOVE||msg==WM_MOUSEWHEEL||msg==WM_MOUSEHWHEEL)&&overPanel(hwnd,msg,lp));
    if(buttonIndex>=0) {
        if(down){mouseScene[buttonIndex]=sceneDrag||!mouseCaptured;if(!mouseScene[buttonIndex])::SetFocus(hwnd);return !mouseScene[buttonIndex];}
        const bool pass=mouseScene[buttonIndex];mouseScene[buttonIndex]=false;return !pass;
    }
    if(msg==WM_MOUSEMOVE||msg==WM_MOUSEWHEEL||msg==WM_MOUSEHWHEEL)return mouseCaptured&&!sceneDrag;
    if((msg==WM_KEYDOWN||msg==WM_SYSKEYDOWN)&&wp<keyScene.size()) {
        if(wp==VK_F12)return false;
        if(!(lp&(1LL<<30)))keyScene[wp]=!io.WantCaptureKeyboard;
        return !keyScene[wp];
    }
    if((msg==WM_KEYUP||msg==WM_SYSKEYUP)&&wp<keyScene.size()) {
        const bool pass=keyScene[wp];keyScene[wp]=false;return !pass;
    }
    return msg==WM_CHAR&&io.WantTextInput;
}
void Render(HWND hwnd,IDirect3DDevice9* device,CWorldEditorDoc& doc,CMainFrame& frame) {
    if(!Enabled()||!init(hwnd,device))return;
    ImGui::SetCurrentContext(ctx);
    ImGui_ImplDX9_NewFrame();ImGui_ImplWin32_NewFrame();ImGui::NewFrame();
    auto* map=doc.GetMapManagerAccessor();auto* scene=doc.GetSceneMap();
    const bool ready=map&&map->IsMapReady();
    const bool inMap=doc.GetActiveMode()==ID_VIEW_MAP;
    const bool playing=inMap&&scene->PlaytestActive();
    panelRects.clear();
    if(!playing)toolbar(ready);
    layout();
    if(!playing)newMapDialog();
    if(playing) {
        if(ImGui::Begin("Playtest")) {
            panelRect();const auto& p=scene->PlaytestState();
            ImGui::TextColored(ImVec4(.4f,.9f,.6f,1),"Jolt ground controller active");
            ImGui::Text("Position %.1f / %.1f / %.1f cm",p.x,p.y,p.z);
            ImGui::Text("Capsule radius %.1f, height %.1f cm",p.radius,2*(p.radius+p.halfHeight));
            ImGui::Text("Grounded %s | Blocked %s",(p.flags&AmphyEditor::PlayGrounded)?"yes":"no",(p.flags&AmphyEditor::PlayBlocked)?"yes":"no");
            ImGui::Text("Step %s | Slide %s | Drop rejected %s",(p.flags&AmphyEditor::PlayStepUp)?"yes":"no",(p.flags&AmphyEditor::PlaySlide)?"yes":"no",(p.flags&AmphyEditor::PlayDropRejected)?"yes":"no");
            ImGui::Text("Feet Z: %.1f cm",p.z-p.radius-p.halfHeight-p.skin);
            float speed=scene->PlaytestSpeed();
            if(ImGui::DragFloat("Speed (cm/s)",&speed,2.0f,50.0f,450.0f,"%.0f",ImGuiSliderFlags_AlwaysClamp))scene->SetPlaytestSpeed(speed);
            ImGui::TextWrapped("%s",scene->PlaytestVisualStatus().c_str());
            ImGui::TextWrapped("WASD / arrows: move; Shift: sprint; +/-: speed; RMB drag / Q/E: orbit; wheel / R/F: zoom; Esc: stop. Map editing disabled.");
            button("Stop playtest",PlayStop);
        } ImGui::End();
        scene->SetPlaytestInputBlocked(ImGui::GetIO().WantCaptureKeyboard);
        ImGui::Render();ImGui_ImplDX9_RenderDrawData(ImGui::GetDrawData());return;
    }
    if(ImGui::Begin("Workspace")) {
        panelRect();
        ImGui::TextColored(ImVec4(.48f,.72f,1,1),"WORLD EDITOR");
        ImGui::Separator();
        button("New map...",NewMap);button("Open map...",OpenMap);button("Save map",SaveMap,ready);
        ImGui::Spacing();button("Undo",Undo,ready);button("Redo",Redo,ready);
        ImGui::SeparatorText("Editors");
        button("Map",MapMode);button("Object / Animation",ObjectMode);button("Effects",EffectMode);button("Fly",FlyMode);
        ImGui::SeparatorText("Map tools");
        button("File settings",MapFile);button("Terrain",Terrain,ready);button("Objects",Properties,ready);
        button("Environment",Environment,ready);button("Attributes",Attributes,ready);
        button("Toggle legacy panels",LegacyPanel);
        ImGui::TextWrapped("F12 switches between modern and legacy UI. Specialist legacy panels remain optional.");
    } ImGui::End();
    if(ImGui::Begin("Scene hierarchy")) {
        panelRect();
        ImGui::InputTextWithHint("##scene","Filter loaded CRCs",sceneSearch,sizeof(sceneSearch));
        if(!ready)ImGui::TextDisabled("No map loaded");
        else {
            ImGui::TextUnformatted(map->GetMapOutdoorRef().GetName().c_str());
            ImGui::TextDisabled("Loaded sectors only / read-only");
            for(BYTE i=0;i<9;++i) {
                CAreaAccessor* area=nullptr;if(!map->GetArea(i,&area)||!area)continue;
                WORD x=0,y=0;area->GetCoordinate(&x,&y);
                ImGui::PushID(static_cast<int>(i));
                if(ImGui::TreeNode("sector","Sector %u,%u (%lu)",unsigned(x),unsigned(y),static_cast<unsigned long>(area->GetObjectDataCount()))) {
                    const DWORD count=area->GetObjectDataCount();
                    std::vector<std::pair<DWORD,const CArea::TObjectData*>> rows;
                    for(DWORD j=0;j<count&&rows.size()<100000;++j) {
                        const CArea::TObjectData* d=nullptr;if(!area->GetObjectDataPointer(j,&d)||!d)continue;
                        if(contains(std::to_string(d->dwCRC),sceneSearch))rows.emplace_back(j,d);
                    }
                    ImGuiListClipper clip;clip.Begin(static_cast<int>(rows.size()));
                    while(clip.Step())for(int k=clip.DisplayStart;k<clip.DisplayEnd;++k) {
                        const auto* d=rows[k].second;ImGui::PushID(static_cast<int>(rows[k].first));
                        ImGui::Text("CRC %lu  (%.0f, %.0f, %.0f)",static_cast<unsigned long>(d->dwCRC),d->Position.x,d->Position.y,d->Position.z+d->m_fHeightBias);
                        ImGui::PopID();
                    }
                    ImGui::TreePop();
                }
                ImGui::PopID();
            }
        }
    } ImGui::End();
    if(ImGui::Begin("Inspector")) {
        panelRect();
        if(!ready)ImGui::TextDisabled("Open a map to inspect");
        else {
            ImGui::TextUnformatted(map->GetMapOutdoorRef().GetName().c_str());
            ImGui::Text("Selected objects: %d",map->GetSelectedObjectCount());
            const auto v=scene->GetMouseMapIntersect();
            ImGui::Text("Cursor: %.1f / %.1f / %.1f cm",v.x,v.y,v.z);
            CAreaAccessor* area=nullptr;
            if(map->GetEditArea(&area)&&area)if(const auto* d=area->GetLastSelectedObjectData()) {
                ImGui::SeparatorText("Selected / current area");
                ImGui::Text("CRC %lu",static_cast<unsigned long>(d->dwCRC));
                ImGui::Text("X %.2f   Y %.2f",d->Position.x,d->Position.y);
                ImGui::Text("Z %.2f   bias %.2f",d->Position.z,d->m_fHeightBias);
                ImGui::Text("Yaw %.1f  Pitch %.1f  Roll %.1f",d->m_fYaw,d->m_fPitch,d->m_fRoll);
            }
            ImGui::SeparatorText("Placement / physics");
            ImGui::Text("%s",map->IsAbsoluteObjectZ()?"Absolute-Z map":"Legacy terrain-relative map");
            ImGui::TextColored(scene->ModernPhysicsReady()?ImVec4(.44f,.83f,.56f,1):ImVec4(.91f,.68f,.36f,1),
                "%s",scene->ModernPhysicsReady()?"Jolt scene current":"Jolt scene not loaded / stale");
            if(ImGui::TreeNode("Playtest character / controls")){
                ImGui::BeginDisabled(scene->PlaytestPreparing());
                if(ImGui::Button("Warrior"))scene->SetPlaytestModel("d:/ymir work/pc/warrior/warrior_novice.gr2");
                ImGui::SameLine();if(ImGui::Button("Ninja"))scene->SetPlaytestModel("d:/ymir work/pc/assassin/assassin_novice.gr2");
                ImGui::SameLine();if(ImGui::Button("Capsule"))scene->SetPlaytestModel("");
                if(ImGui::Button("Browse GR2 model..."))post(PlayChooseModel);
                char model[1024]{},idle[1024]{},walk[1024]{};
                strncpy_s(model,sizeof(model),scene->PlaytestModel().c_str(),_TRUNCATE);
                if(ImGui::InputText("Model path",model,sizeof(model)))scene->SetPlaytestModel(model);
                strncpy_s(idle,sizeof(idle),scene->PlaytestIdle().c_str(),_TRUNCATE);
                strncpy_s(walk,sizeof(walk),scene->PlaytestWalk().c_str(),_TRUNCATE);
                if(ImGui::InputText("Idle GR2",idle,sizeof(idle)))scene->SetPlaytestIdle(idle);
                if(ImGui::InputText("Walk GR2",walk,sizeof(walk)))scene->SetPlaytestWalk(walk);
                ImGui::TextWrapped("Choose matching skeleton animations. Missing model falls back to capsule.");
                ImGui::EndDisabled();
                float speed=scene->PlaytestSpeed();
                if(ImGui::DragFloat("Speed (cm/s)",&speed,2.0f,50.0f,450.0f,"%.0f",ImGuiSliderFlags_AlwaysClamp))scene->SetPlaytestSpeed(speed);
                ImGui::TreePop();
            }
            const bool canPlay=inMap&&map->IsAbsoluteObjectZ()&&scene->ModernPhysicsReady()&&scene->PlaytestAvailable();
            button(scene->PlaytestPreparing()?"Preparing Jolt scene...":"Compile & start Jolt playtest",PlayStart,
                inMap&&map->IsAbsoluteObjectZ()&&!scene->PlaytestPreparing());
            if(scene->PlaytestPreparing())ImGui::TextWrapped("Compiling saved map. Changes during build invalidate the request.");
            if(ImGui::TreeNode("Precise floor spawn")) {
                ImGui::TextWrapped("Map-local centimeters, positive Y. Z is the floor height. Probe only +/- 30 cm.");
                ImGui::InputFloat3("X / Y / floor Z",spawnXYZ);
                if(ImGui::Button("Use cursor coordinates")) {
                    spawnXYZ[0]=v.x;spawnXYZ[1]=-v.y;spawnXYZ[2]=v.z;
                }
                ImGui::BeginDisabled(!canPlay||spawnPending);
                if(ImGui::Button("Play at coordinates")) {
                    pendingSpawn={spawnXYZ[0],spawnXYZ[1],spawnXYZ[2],map->GetCollisionOverlayGeneration()};
                    spawnPending=true;post(PlayStartAt);
                }
                ImGui::EndDisabled();
                ImGui::TreePop();
            }
            if(!map->IsAbsoluteObjectZ())ImGui::TextDisabled("Create a Jolt map to playtest");
            else if(!scene->PlaytestAvailable())ImGui::TextDisabled("Playtest will load the configured W8 bridge");
            button("Toggle collision display",Collision,inMap);
            button("Toggle patch grid",PatchGrid,inMap);
            button("Toggle wireframe",Wireframe,inMap);
        }
    } ImGui::End();
    if(ImGui::Begin("Terrain tools")) {
        panelRect();
        if(!ready||!inMap)ImGui::TextDisabled("Open map workspace first");
        else {
            int size=map->GetBrushSize(),sizeY=map->GetBrushSizeY(),strength=map->GetBrushStrength();
            if(ImGui::SliderInt("Radius X",&size,0,255))post(BrushSize,size);
            if(ImGui::SliderInt("Radius Y",&sizeY,0,255))post(BrushSizeY,sizeY);
            if(ImGui::SliderInt("Strength",&strength,0,255))post(BrushStrength,strength);
            if(ImGui::Button("Circle"))post(BrushShape,0);ImGui::SameLine();if(ImGui::Button("Square"))post(BrushShape,1);
            const char* names[]={"Raise","Lower","Plateau","Noise","Smooth"};
            for(int i=0;i<5;++i)if(ImGui::Button(names[i],ImVec2(-1,0)))post(BrushType,i);
            ImGui::TextWrapped("Textures, water and attributes remain available in the existing terrain panel.");
            button("Open terrain panel",Terrain);
        }
    } ImGui::End();
    if(ImGui::Begin("Assets")) {
        panelRect();
        if(assetRefresh||ImGui::Button("Refresh catalogue")){frame.ModernCollectAssets(assets);assetRefresh=false;}
        ImGui::SameLine();ImGui::TextDisabled("%zu properties",assets.size());
        ImGui::InputTextWithHint("##asset","Search property name or CRC",assetSearch,sizeof(assetSearch));
        ImGui::TextDisabled("Select a property to arm the existing placement cursor");
        std::vector<const Asset*> matches;
        for(const auto& a:assets)if(contains(a.name,assetSearch)||contains(std::to_string(a.crc),assetSearch))matches.push_back(&a);
        ImGuiListClipper clip;clip.Begin(static_cast<int>(matches.size()));
        while(clip.Step())for(int i=clip.DisplayStart;i<clip.DisplayEnd;++i) {
            const auto& a=*matches[i];ImGui::PushID(static_cast<int>(a.crc));
            ImGui::BeginDisabled(!ready);
            if(ImGui::Selectable(a.name.c_str()))post(ChooseAsset,static_cast<LPARAM>(a.crc));
            ImGui::EndDisabled();ImGui::PopID();
        }
    } ImGui::End();
    if(ImGui::Begin("Build and diagnostics")) {
        panelRect();
        ImGui::Text("Frame %.1f FPS | %.2f ms",ImGui::GetIO().Framerate,1000.0f/(std::max)(ImGui::GetIO().Framerate,1.0f));
        const bool physics=ready&&inMap&&map->IsAbsoluteObjectZ();
        button("Save and compile new map package...",Compile,physics);
        button("Load verified physics snapshot...",LoadPhysics,physics);
        button("Load collision overlay...",LoadOverlay,ready&&inMap);
        button("Clear collision overlay",ClearOverlay,ready&&inMap);
        ImGui::TextWrapped("Compiler opens its own console; use only completed packages. Existing syserr/log files remain authoritative.");
    } ImGui::End();
    ImGui::Render();ImGui_ImplDX9_RenderDrawData(ImGui::GetDrawData());
}
}
