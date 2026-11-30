// GPL-3.0. Apply after docking/perf, ViewRadius and placement-ray fixes.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/install-asset-workspace.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const editor=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
const edits=[
  {
    "p": "DataCtrl/MapCompilerLauncher.h",
    "old": "inline std::wstring QuoteWindowsArgument",
    "neu": "inline std::filesystem::path EditorRoot()\n{\n    std::wstring exe(32768,L'\\0');\n    const DWORD n=GetModuleFileNameW(nullptr,exe.data(),static_cast<DWORD>(exe.size()));\n    if(!n||n>=exe.size())return {};\n    exe.resize(n);return std::filesystem::path(exe).parent_path();\n}\ninline std::filesystem::path ToolPath(const wchar_t* file,const wchar_t* legacyEnv=nullptr)\n{\n    const auto root=EditorRoot();\n    std::error_code ec;\n    if(!root.empty()){\n        const auto candidate=root/L\"tools\"/file;\n        if(std::filesystem::is_regular_file(candidate,ec))return candidate;\n    }\n    return legacyEnv?EnvPath(legacyEnv):std::filesystem::path{};\n}\ninline std::wstring QuoteWindowsArgument"
  },
  {
    "p": "DataCtrl/MapCompilerLauncher.h",
    "old": "const auto node=EnvPath(L\"AMPHY_EDITOR_NODE\");",
    "neu": "const auto node=ToolPath(L\"node.exe\",L\"AMPHY_EDITOR_NODE\");"
  },
  {
    "p": "DataCtrl/MapCompilerLauncher.h",
    "old": "auto script=EnvPath(L\"AMPHY_EDITOR_MAP_SCRIPT\");",
    "neu": "auto script=ToolPath(L\"compile-map.js\",L\"AMPHY_EDITOR_MAP_SCRIPT\");"
  },
  {
    "p": "DataCtrl/MapCompilerLauncher.h",
    "old": "const auto compiler=EnvPath(L\"AMPHY_EDITOR_MAP_COMPILER\");",
    "neu": "const auto compiler=ToolPath(L\"amphy-editor-map-compile.exe\",L\"AMPHY_EDITOR_MAP_COMPILER\");"
  },
  {
    "p": "DataCtrl/MapCompilerLauncher.h",
    "old": "Configure absolute AMPHY_EDITOR_NODE, AMPHY_EDITOR_MAP_SCRIPT and AMPHY_EDITOR_MAP_COMPILER paths.",
    "neu": "Install node.exe, compile-map.js and amphy-editor-map-compile.exe in the tools folder beside WorldEditor.exe (legacy environment paths remain supported)."
  },
  {
    "p": "Scene/SceneMap.h",
    "old": "        void StartPlaytest();",
    "neu": "        void StartPlaytest(bool startAfterBuild=true,bool saveBeforeBuild=true);\n        bool m_startPlayAfterBuild=true;"
  },
  {
    "p": "Scene/SceneMap.cpp",
    "old": "void CSceneMap::StartPlaytest()",
    "neu": "void CSceneMap::StartPlaytest(bool startAfterBuild,bool saveBeforeBuild)"
  },
  {
    "p": "Scene/SceneMap.cpp",
    "old": "const auto dll=AmphyEditor::EnvPath(L\"AMPHY_EDITOR_PHYSICS_DLL\");",
    "neu": "const auto dll=AmphyEditor::ToolPath(L\"amphy-editor-physics.dll\",L\"AMPHY_EDITOR_PHYSICS_DLL\");"
  },
  {
    "p": "Scene/SceneMap.cpp",
    "old": "Configure AMPHY_EDITOR_PHYSICS_DLL to the current W8 bridge.",
    "neu": "Install current W8 amphy-editor-physics.dll beside the editor in tools/."
  },
  {
    "p": "Scene/SceneMap.cpp",
    "old": "        m_playBuildGeneration=m_pMapManagerAccessor->GetCollisionOverlayGeneration();",
    "neu": "        m_playBuildGeneration=m_pMapManagerAccessor->GetCollisionOverlayGeneration();\n        m_startPlayAfterBuild=startAfterBuild;"
  },
  {
    "p": "Scene/SceneMap.cpp",
    "old": "        StartPreparedPlaytest();",
    "neu": "        if(m_startPlayAfterBuild)StartPreparedPlaytest();\n        else TraceError(\"[INFO] Jolt scene prepared for editing.\");"
  },
  {
    "p": "ModernUI/ModernUI.h",
    "old": "PlayStartAt, PlayChooseModel };",
    "neu": "PlayStartAt, PlayChooseModel, PreparePhysics, PaintTexture, PaintWater, WaterHeight, PaintAttributes };"
  },
  {
    "p": "MainFrm.cpp",
    "old": "    if(command==PlayStart) {\n        if(ready&&doc->GetActiveMode()==ID_VIEW_MAP)scene->StartPlaytest();",
    "neu": "    if(command==PlayStart||command==PreparePhysics) {\n        if(ready&&doc->GetActiveMode()==ID_VIEW_MAP)scene->StartPlaytest(command==PlayStart);"
  },
  {
    "p": "ModernUI/ModernUI.cpp",
    "old": "#include \"backends/imgui_impl_dx9.h\"",
    "neu": "#include \"backends/imgui_impl_dx9.h\"\n#include \"AssetPreview.h\""
  },
  {
    "p": "ModernUI/ModernUI.cpp",
    "old": "    wchar_t multi[8]{};\n    if(GetEnvironmentVariableW(L\"AMPHY_EDITOR_MULTIVIEWPORT\",multi,8)==1&&multi[0]==L'1')",
    "neu": "    wchar_t multi[8]{};\n    GetEnvironmentVariableW(L\"AMPHY_EDITOR_MULTIVIEWPORT\",multi,8);\n    // External tools windows enabled by default; set 0 for single viewport.\n    if(multi[0]!=L'0')"
  },
  {
    "p": "ModernUI/ModernUI.cpp",
    "old": "    host=nullptr;newMapRequested=false;",
    "neu": "    AssetPreview::Shutdown();\n    host=nullptr;newMapRequested=false;"
  },
  {
    "p": "ModernUI/ModernUI.cpp",
    "old": "    panelRects.clear();\n    if(!playing)toolbar(ready);",
    "neu": "    panelRects.clear();\n    AssetPreview::Poll(scene,ready&&inMap&&!playing&&!scene->PlaytestPreparing());\n    if(!playing)toolbar(ready);"
  },
  {
    "p": "ModernUI/ModernUI.cpp",
    "old": "            button(scene->PlaytestPreparing()?\"Preparing Jolt scene...\":\"Compile & start Jolt playtest\",PlayStart,",
    "neu": "            button(\"Save and prepare Jolt scene\",PreparePhysics,inMap&&map->IsAbsoluteObjectZ()&&!scene->PlaytestPreparing());\n            button(scene->PlaytestPreparing()?\"Preparing Jolt scene...\":\"Compile & start Jolt playtest\",PlayStart,"
  },
  {
    "p": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::BeginDisabled(!ready);\n            if(ImGui::Selectable(a.name.c_str()))post(ChooseAsset,static_cast<LPARAM>(a.crc));\n            ImGui::EndDisabled();ImGui::PopID();",
    "neu": "            if(ImGui::Selectable(a.name.c_str(),AssetPreview::Selected()==a.crc)){\n                AssetPreview::Select(a.crc,a.name);\n                if(ready&&!scene->PlaytestPreparing())post(ChooseAsset,static_cast<LPARAM>(a.crc));\n            }\n            ImGui::PopID();"
  },
  {
    "p": "ModernUI/ModernUI.cpp",
    "old": "    if(ImGui::Begin(\"Build and diagnostics\")) {",
    "neu": "    AssetPreview::Draw(panelRect,ready&&inMap&&!scene->PlaytestPreparing());\n    if(ImGui::Begin(\"Build and diagnostics\")) {"
  },
  {
    "p": "ModernUI/ModernUI.cpp",
    "old": "        button(\"Toggle legacy panels\",LegacyPanel);",
    "neu": "        button(\"Toggle legacy panels\",LegacyPanel);\n        ImGui::SeparatorText(\"Planned modules\");\n        ImGui::BeginDisabled();\n        ImGui::Button(\"Quest areas / 3D zones\",ImVec2(-1,0));\n        ImGui::Button(\"Exploration & achievements\",ImVec2(-1,0));\n        ImGui::Button(\"Vegetation painter\",ImVec2(-1,0));\n        ImGui::Button(\"MCP / AI tools\",ImVec2(-1,0));\n        ImGui::EndDisabled();\n        ImGui::TextDisabled(\"Not implemented yet\");"
  },
  {
    "p": "Scene/SceneMap.cpp",
    "old": "        if(!m_pMapManagerAccessor->SaveMap()){\n            LogBox(\"[ERROR] Save failed; playtest not started.\");return;\n        }",
    "neu": "        if(saveBeforeBuild&&!m_pMapManagerAccessor->SaveMap()){\n            LogBox(\"[ERROR] Save failed; Jolt scene not prepared.\");return;\n        }"
  },
  {
    "p": "Scene/SceneMap.cpp",
    "old": "No current Jolt scene. Save, compile and load the latest scene (Ctrl+Shift+F7).",
    "neu": "No current Jolt scene. Use Inspector > Save and prepare Jolt scene, then retry placement."
  },
  {
    "p": "DockingBar/MapFilePage.cpp",
    "old": "\tpMainFrame->RunLoadMapEvent();\n\n\tUpdateUI();\n}\n\nvoid CMapFilePage::OnSaveMap()",
    "neu": "\tpMainFrame->RunLoadMapEvent();\n\n\tUpdateUI();\n    // Load the saved collision snapshot automatically without rewriting map files.\n    auto* doc=static_cast<CWorldEditorDoc*>(pView->GetDocument());\n    if(doc&&pMapManagerAccessor->IsMapReady()&&pMapManagerAccessor->IsAbsoluteObjectZ())\n        doc->GetSceneMap()->StartPlaytest(false,false);\n}\n\nvoid CMapFilePage::OnSaveMap()"
  },
  {
    "p": "MainFrm.cpp",
    "old": "        case ChooseAsset:showMapPage(IDC_MAP_TAB_OBJECT);scene->ChangeCursor(static_cast<DWORD>(value));hideMapPage();break;",
    "neu": "        case PaintTexture: {\n            const unsigned long index=static_cast<unsigned long>(value)&255u;\n            auto* textures=CTerrain::GetTextureSet();\n            if(!textures||index<1||index>=textures->GetTextureCount())break;\n            showMapPage(IDC_MAP_TAB_TERRAIN);\n            auto& page=m_wndMapCtrlBar.m_pageTerrain;\n            page.CheckDlgButton(IDC_CHECK_HEIGHTBRUSH,BST_UNCHECKED);\n            page.CheckDlgButton(IDC_CHECK_TEXTUREBRUSH,BST_CHECKED);\n            page.CheckDlgButton(IDC_CHECK_WATERBRUSH,BST_UNCHECKED);\n            map->EditingEnd();doc->SetEditingMapAttribute(false);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_TERRAIN);\n            map->SetHeightEditing(false);map->SetTextureEditing(true);map->SetWaterEditing(false);map->SetAttrEditing(false);map->SetMonsterAreaInfoEditing(false);\n            std::vector<BYTE> chosen{static_cast<BYTE>(index)};\n            map->SetTextureBrushVector(chosen);map->SetEraseTexture((value&256)!=0);map->SetDrawOnlyOnBlankTile(false);\n            hideMapPage();break;\n        }\n        case PaintWater: {\n            showMapPage(IDC_MAP_TAB_TERRAIN);\n            auto& page=m_wndMapCtrlBar.m_pageTerrain;\n            page.CheckDlgButton(IDC_CHECK_HEIGHTBRUSH,BST_UNCHECKED);\n            page.CheckDlgButton(IDC_CHECK_TEXTUREBRUSH,BST_UNCHECKED);\n            page.CheckDlgButton(IDC_CHECK_WATERBRUSH,BST_CHECKED);\n            page.CheckDlgButton(IDC_CHECK_ERASERWATER,value?BST_CHECKED:BST_UNCHECKED);\n            map->EditingEnd();doc->SetEditingMapAttribute(false);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_TERRAIN);\n            map->SetHeightEditing(false);map->SetTextureEditing(false);map->SetWaterEditing(true);map->SetAttrEditing(false);map->SetMonsterAreaInfoEditing(false);\n            map->SetEraseWater(value!=0);hideMapPage();break;\n        }\n        case WaterHeight:if(value>=0&&value<=65536)map->SetBrushWaterHeight(static_cast<long>(value));break;\n        case PaintAttributes: {\n            const BYTE flag=static_cast<BYTE>(value&255);\n            if(!flag||(map->IsAbsoluteObjectZ()&&(flag&8)))break;\n            showMapPage(IDC_MAP_TAB_ATTRIBUTE);\n            map->EditingEnd();doc->SetEditingMapAttribute(true);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_ATTRIBUTE);\n            map->SetHeightEditing(false);map->SetTextureEditing(false);map->SetWaterEditing(false);map->SetMonsterAreaInfoEditing(false);\n            map->SetAttrEditing(true);map->SetEraseAttr((value&256)!=0);map->SetSelectedAttrFlag(flag);\n            hideMapPage();break;\n        }\n        case ChooseAsset:showMapPage(IDC_MAP_TAB_OBJECT);doc->SetEditingMapAttribute(false);scene->ChangeCursor(static_cast<DWORD>(value));hideMapPage();break;"
  },
  {
    "p": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::TextWrapped(\"Textures, water and attributes remain available in the existing terrain panel.\");\n            button(\"Open terrain panel\",Terrain);",
    "neu": "            ImGui::SeparatorText(\"Texture brush\");\n            auto* textures=CTerrain::GetTextureSet();\n            static int textureIndex=1;\n            const int count=textures?static_cast<int>((std::min)(textures->GetTextureCount(),256ul)):0;\n            if(count>1){\n                textureIndex=(std::max)(1,(std::min)(count-1,textureIndex));\n                if(ImGui::BeginCombo(\"Texture\",textures->GetTexture(textureIndex).stFilename.c_str())){\n                    for(int i=1;i<count;++i){ImGui::PushID(i);\n                        if(ImGui::Selectable(textures->GetTexture(i).stFilename.c_str(),i==textureIndex))textureIndex=i;\n                        ImGui::PopID();}\n                    ImGui::EndCombo();\n                }\n                if(ImGui::Button(\"Paint texture\"))post(PaintTexture,textureIndex);\n                ImGui::SameLine();if(ImGui::Button(\"Erase texture\"))post(PaintTexture,textureIndex|256);\n            }else ImGui::TextDisabled(\"No terrain textures\");\n            ImGui::SeparatorText(\"Water brush\");\n            float water=(map->GetBrushWaterHeight()*.5f-16384.0f)*.01f;\n            if(ImGui::DragFloat(\"Height (m)\",&water,.05f,-163.84f,163.84f,\"%.2f\",ImGuiSliderFlags_AlwaysClamp))\n                post(WaterHeight,static_cast<LPARAM>(std::lround((water*100.0f+16384.0f)*2.0f)));\n            if(ImGui::Button(\"Paint water\"))post(PaintWater,0);\n            ImGui::SameLine();if(ImGui::Button(\"Erase water\"))post(PaintWater,1);\n            ImGui::SeparatorText(\"Painted attributes\");\n            static bool block=true,waterFlag=false,pvp=false;\n            static int eventId=0;\n            ImGui::Checkbox(\"Block\",&block);ImGui::SameLine();ImGui::Checkbox(\"Water\",&waterFlag);ImGui::SameLine();ImGui::Checkbox(\"No PvP\",&pvp);\n            ImGui::SliderInt(\"Event ID\",&eventId,0,15);\n            const int flags=(block?1:0)|(waterFlag?2:0)|(pvp?4:0)|(eventId<<4);\n            ImGui::BeginDisabled(flags==0);\n            if(ImGui::Button(\"Paint attributes\"))post(PaintAttributes,flags);\n            ImGui::SameLine();if(ImGui::Button(\"Erase attributes\"))post(PaintAttributes,flags|256);\n            ImGui::EndDisabled();\n            ImGui::TextWrapped(\"Attributes are 2D gameplay flags, not 3D geometry. Keep bridge footprints unblocked if walking below is intended.\");\n            button(\"Advanced terrain settings\",Terrain);\n            button(\"Advanced attributes / spawns\",Attributes);"
  }
];
const apply=function apply(s,e){
 const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(esc(e.old),'g'),done=new RegExp(esc(e.neu),'g');
 const a=[...s.matchAll(old)],b=[...s.matchAll(done)];
 if(b.length===1&&(a.length===0||(a.length===1&&a[0].index>=b[0].index&&a[0].index+a[0][0].length<=b[0].index+b[0][0].length)))return s;
 if(a.length!==1||b.length!==0)throw Error('Missing/ambiguous asset UI anchor: '+e.p+' '+e.old.slice(0,90));
 const m=a[0];return s.slice(0,m.index)+e.neu.replace(/\n/g,s.includes('\r\n')?'\r\n':'\n')+s.slice(m.index+m[0].length);
};
const header="// GPL-3.0. CPU mesh preview: no extra D3D resources, one bounded static mesh.\n#pragma once\n#include \"../DataCtrl/MapCompilerLauncher.h\"\n#include \"../Scene/SceneMap.h\"\n#include \"../../GameLib/Property.h\"\n#include \"../../GameLib/PropertyManager.h\"\n#include \"../../EterLib/ResourceManager.h\"\n#include \"../../EterGrnLib/Thing.h\"\n#include <shellapi.h>\n#pragma comment(lib,\"Shell32.lib\")\n#include <stdexcept>\n#include <cmath>\n#include <algorithm>\n#include <vector>\n#include <string>\n#include <filesystem>\nnamespace AmphyUI::AssetPreview {\nnamespace fs=std::filesystem;\nstruct Tri { D3DXVECTOR3 a,b,c; };\ninline DWORD crc=0,jobCRC=0,reloadCRC=0;\ninline std::string name,type,status,meshStatus;\ninline fs::path model,jobModel,jobFolder,reloadModel;\ninline bool open=false,first=false,jobGenerate=false;\ninline HANDLE job=nullptr;\ninline std::vector<Tri> triangles;\ninline D3DXVECTOR3 center(0,0,0);\ninline float radius=1,yaw=.65f,pitch=.45f,zoom=1;\ninline bool IsFile(const fs::path& p){std::error_code ec;return !p.empty()&&fs::is_regular_file(p,ec);}\ninline fs::path Sidecar(const wchar_t* ext){if(model.empty())return {};auto p=model;p.replace_extension(ext);return p;}\ninline DWORD Selected(){return crc;}\ninline void LoadMesh(){\n    triangles.clear();meshStatus=\"No GR2 geometry\";radius=1;center=D3DXVECTOR3(0,0,0);\n    if(type!=\"Building\"||!IsFile(model))return;\n    try{\n        auto& rm=CResourceManager::Instance();\n        const auto file=model.string();\n        if(!rm.IsFileExist(file.c_str()))return;\n        auto* res=rm.GetResourcePointer(file.c_str());\n        if(!res||!res->IsType(CGraphicThing::Type()))return;\n        CGraphicThing::TRef ref;\n        auto* thing=static_cast<CGraphicThing*>(res);ref.SetPointer(thing);\n        constexpr size_t limit=12000;\n        D3DXVECTOR3 lo(1e30f,1e30f,1e30f),hi(-1e30f,-1e30f,-1e30f);\n        bool sampled=false;\n        for(int i=0;i<thing->GetModelCount()&&triangles.size()<limit;++i){\n            auto* m=thing->GetModelPointer(i);if(!m)continue;\n            for(int j=0;j<m->GetMeshCount()&&triangles.size()<limit;++j){\n                auto* mesh=m->GetMeshPointer(j);if(!mesh)continue;\n                const auto* raw=mesh->GetGrannyMeshPointer();if(!raw)continue;\n                const int nv=GrannyGetMeshVertexCount(raw),ni=GrannyGetMeshIndexCount(raw);\n                if(nv<=0||ni<3||nv>1000000||ni>3000000){sampled=true;continue;}\n                std::vector<granny_pnt3322_vertex> vertices(static_cast<size_t>(nv));\n                std::vector<unsigned int> indices(static_cast<size_t>(ni));\n                GrannyCopyMeshVertices(raw,GrannyPNT3322VertexType,vertices.data());\n                GrannyCopyMeshIndices(raw,sizeof(unsigned int),indices.data());\n                const size_t count=indices.size()/3,remaining=limit-triangles.size();\n                const size_t stride=(std::max)(size_t(1),(count+remaining-1)/remaining);\n                sampled|=stride>1;\n                for(size_t t=0;t<count&&triangles.size()<limit;t+=stride){\n                    const auto a=indices[t*3],b=indices[t*3+1],c=indices[t*3+2];\n                    if(a>=vertices.size()||b>=vertices.size()||c>=vertices.size())continue;\n                    auto v=[&](unsigned int k){const auto& p=vertices[k].Position;return D3DXVECTOR3(p[0],p[1],p[2]);};\n                    Tri tri{v(a),v(b),v(c)};\n                    bool finite=true;for(const auto& q:{tri.a,tri.b,tri.c})finite&=std::isfinite(q.x)&&std::isfinite(q.y)&&std::isfinite(q.z)&&std::abs(q.x)<1e8f&&std::abs(q.y)<1e8f&&std::abs(q.z)<1e8f;\n                    if(!finite)continue;\n                    for(const auto& q:{tri.a,tri.b,tri.c}){\n                        lo.x=(std::min)(lo.x,q.x);lo.y=(std::min)(lo.y,q.y);lo.z=(std::min)(lo.z,q.z);\n                        hi.x=(std::max)(hi.x,q.x);hi.y=(std::max)(hi.y,q.y);hi.z=(std::max)(hi.z,q.z);\n                    }\n                    triangles.push_back(tri);\n                }\n            }\n        }\n        if(!triangles.empty()){\n            center=(lo+hi)*.5f;const D3DXVECTOR3 span=hi-lo;radius=(std::max)(1.0f,D3DXVec3Length(&span)*.5f);\n            meshStatus=sampled?\"Sampled raw GR2 mesh (untextured)\":\"Raw GR2 mesh (untextured)\";\n        }\n    }catch(const std::exception& e){triangles.clear();meshStatus=e.what();}\n}\ninline void Select(DWORD value,const std::string& label){\n    first=!open;open=true;crc=value;name=label;type.clear();model.clear();status.clear();yaw=.65f;pitch=.45f;zoom=1;\n    CProperty* prop=nullptr;const char* t=nullptr;const char* f=nullptr;\n    if(CPropertyManager::Instance().Get(value,&prop)&&prop&&prop->GetString(\"PropertyType\",&t)&&t){\n        type=t;\n        if(type==\"Building\"&&prop->GetString(\"BuildingFile\",&f)&&f){\n            std::error_code ec;model=fs::absolute(fs::path(f),ec);if(ec)model.clear();\n        }\n    }\n    LoadMesh();\n}\ninline void Shutdown(){if(job){CloseHandle(job);job=nullptr;}triangles.clear();crc=0;reloadCRC=0;open=false;}\ninline void Start(const wchar_t* mode){\n    if(job||!IsFile(model))return;\n    try{\n        const auto node=AmphyEditor::ToolPath(L\"node.exe\",L\"AMPHY_EDITOR_NODE\");\n        const auto script=AmphyEditor::ToolPath(L\"asset-collision.js\");\n        if(!IsFile(node)||!IsFile(script)){status=\"Install editor tools beside the EXE first.\";return;}\n        const auto root=fs::temp_directory_path()/L\"AmphyWorldEditor-assets\";fs::create_directories(root);\n        bool reserved=false;\n        for(unsigned i=0;i<32;++i){jobFolder=root/(std::to_wstring(GetCurrentProcessId())+L\"-\"+std::to_wstring(GetTickCount64())+L\"-\"+std::to_wstring(i));if(fs::create_directory(jobFolder)){reserved=true;break;}}\n        if(!reserved)throw std::runtime_error(\"Cannot reserve asset job folder\");\n        std::wstring cmd;\n        for(const auto& arg:{node.wstring(),script.wstring(),std::wstring(mode),model.wstring(),jobFolder.wstring()}){\n            if(!cmd.empty())cmd+=L' ';cmd+=AmphyEditor::QuoteWindowsArgument(arg);\n        }\n        STARTUPINFOW si{};si.cb=sizeof(si);PROCESS_INFORMATION pi{};\n        if(!CreateProcessW(node.c_str(),cmd.data(),nullptr,nullptr,FALSE,CREATE_NO_WINDOW,nullptr,nullptr,&si,&pi)){status=\"Unable to start asset tool\";return;}\n        CloseHandle(pi.hThread);job=pi.hProcess;jobCRC=crc;jobModel=model;jobGenerate=std::wstring(mode)!=L\"preview\";status=\"Asset tool running...\";\n    }catch(const std::exception& e){status=e.what();}\n}\ninline void Poll(CSceneMap* scene,bool canReload){\n    if(reloadCRC&&canReload&&scene){\n        if(reloadCRC==crc&&reloadModel==model&&scene->GetCursorRenererPointer()->GetCurrentCRC()==crc)scene->RefreshCursor();\n        reloadCRC=0;\n    }\n    if(!job)return;\n    const DWORD wait=WaitForSingleObject(job,0);\n    if(wait==WAIT_TIMEOUT)return;\n    DWORD code=1;const bool ok=wait==WAIT_OBJECT_0&&GetExitCodeProcess(job,&code)&&code==0;\n    CloseHandle(job);job=nullptr;\n    const bool same=jobCRC==crc&&jobModel==model;\n    if(!ok){status=\"Asset job failed: \"+(jobFolder/L\"asset.log\").string();return;}\n    if(jobGenerate){\n        status=\"AMPHYCOL generated and validated. Review the geometry before use.\";\n        if(same){\n            LoadMesh();\n            reloadCRC=crc;reloadModel=model;\n        }\n    }else{\n        const auto html=jobFolder/L\"preview.html\";\n        if(IsFile(html))ShellExecuteW(nullptr,L\"open\",html.c_str(),nullptr,nullptr,SW_SHOWNORMAL);\n        status=\"Collision preview generated.\";\n    }\n}\ninline void MeshWidget(){\n    const ImVec2 avail=ImGui::GetContentRegionAvail();\n    const ImVec2 sz((std::max)(100.0f,avail.x),260);\n    ImGui::InvisibleButton(\"##mesh\",sz);\n    if(ImGui::IsItemActive()&&ImGui::IsMouseDragging(ImGuiMouseButton_Left)){\n        yaw+=ImGui::GetIO().MouseDelta.x*.012f;pitch=(std::max)(-1.45f,(std::min)(1.45f,pitch+ImGui::GetIO().MouseDelta.y*.012f));\n    }\n    if(ImGui::IsItemHovered())zoom=(std::max)(.25f,(std::min)(4.0f,zoom*std::pow(1.15f,ImGui::GetIO().MouseWheel)));\n    const ImVec2 a=ImGui::GetItemRectMin(),b=ImGui::GetItemRectMax();\n    auto* dl=ImGui::GetWindowDrawList();dl->AddRectFilled(a,b,IM_COL32(22,25,31,255));dl->PushClipRect(a,b,true);\n    const float s=(std::min)(sz.x,sz.y)*.43f*zoom/radius;\n    auto project=[&](const D3DXVECTOR3& v){\n        const auto q=v-center;\n        const float x=q.x*std::cos(yaw)-q.y*std::sin(yaw),y=q.x*std::sin(yaw)+q.y*std::cos(yaw);\n        return ImVec2((a.x+b.x)*.5f+x*s,(a.y+b.y)*.5f-(q.z*std::cos(pitch)-y*std::sin(pitch))*s);\n    };\n    for(const auto& t:triangles)dl->AddTriangle(project(t.a),project(t.b),project(t.c),IM_COL32(134,182,214,105),1);\n    dl->PopClipRect();\n    ImGui::TextDisabled(\"%s | drag to orbit, wheel to zoom\",meshStatus.c_str());\n}\ninline void Draw(void(*panel)(),bool canEdit){\n    if(!open)return;\n    if(first){ImGui::SetNextWindowSize(ImVec2(460,520),ImGuiCond_Appearing);first=false;}\n    if(ImGui::Begin(\"Asset Preview\",&open,ImGuiWindowFlags_NoDocking)){\n        panel();\n        ImGui::TextUnformatted(name.c_str());ImGui::Text(\"CRC %lu | %s\",static_cast<unsigned long>(crc),type.c_str());\n        if(!model.empty())ImGui::TextWrapped(\"%s\",model.string().c_str());\n        MeshWidget();\n        const bool gr2=IsFile(model),mdatr=IsFile(Sidecar(L\".mdatr\")),amp=IsFile(Sidecar(L\".amphycol\")),obj=IsFile(Sidecar(L\".obj\"));\n        ImGui::Text(\"GR2: %s | MDATR: %s | AMPHYCOL: %s\",gr2?\"found\":\"missing\",mdatr?\"found\":\"missing\",amp?\"found\":\"missing\");\n        ImGui::TextDisabled(\"File presence is not collision validation.\");\n        ImGui::BeginDisabled(job||!gr2||amp||!mdatr);\n        if(ImGui::Button(\"Generate AMPHYCOL from MDATR\"))ImGui::OpenPopup(\"Review MDATR conversion\");\n        ImGui::EndDisabled();\n        ImGui::BeginDisabled(job||!gr2||amp||!obj);\n        if(ImGui::Button(\"Generate AMPHYCOL from OBJ\"))ImGui::OpenPopup(\"Review OBJ conversion\");\n        ImGui::EndDisabled();\n        for(const auto* label:{\"Review MDATR conversion\",\"Review OBJ conversion\"}){\n            if(ImGui::BeginPopupModal(label,nullptr,ImGuiWindowFlags_AlwaysAutoResize)){\n                ImGui::TextWrapped(\"Only use source geometry in the model's render basis, centimeters, matching the GR2. Review generated ground and blocker shapes.\");\n                if(ImGui::Button(\"Generate (no overwrite)\")){Start(std::string(label)==\"Review MDATR conversion\"?L\"mdatr\":L\"obj\");ImGui::CloseCurrentPopup();}\n                ImGui::SameLine();if(ImGui::Button(\"Cancel\"))ImGui::CloseCurrentPopup();ImGui::EndPopup();\n            }\n        }\n        ImGui::BeginDisabled(job||!amp);\n        if(ImGui::Button(\"Open interactive collision preview\"))Start(L\"preview\");\n        ImGui::EndDisabled();\n        if(!amp&&!mdatr&&!obj)ImGui::TextWrapped(\"No collision source. Export a reviewed same-stem OBJ; direct GR2 generation is not available yet.\");\n        if(!canEdit)ImGui::TextDisabled(\"Placement available in map workspace.\");\n        if(!status.empty())ImGui::TextWrapped(\"%s\",status.c_str());\n        ImGui::TextDisabled(\"Drag this window to another monitor. Raw mesh omits bone/model transforms and materials.\");\n    }\n    ImGui::End();\n}\n}\n";
const changes=new Map();
for(const e of edits){
 const p=path.join(editor,e.p);
 if(!changes.has(p)){const original=fs.readFileSync(p);changes.set(p,{original,source:original.toString('latin1')});}
 const entry=changes.get(p);entry.source=apply(entry.source,e);
}
const hp=path.join(editor,'ModernUI','AssetPreview.h');
if(fs.existsSync(hp)&&fs.readFileSync(hp,'utf8')!==header)throw Error('Existing AssetPreview.h differs; preserve local edits');
if(!fs.existsSync(hp))changes.set(hp,{original:null,source:header});
const modified=[...changes].filter(([p,e])=>!e.original||!e.original.equals(Buffer.from(e.source,'latin1')));
if(!modified.length){console.log('[OK] Asset workspace already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-asset-workspace-backup-'));
const manifest=[];
for(const [file,e] of modified){
 const dest=e.original?path.join(backup,String(manifest.length)+'.bak'):null;
 if(dest)fs.writeFileSync(dest,e.original);
 manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified){if(e.original)fs.writeFileSync(file,e.original);else fs.rmSync(file,{force:true});}throw err;}
console.log('[OK] Asset workspace installed; backup '+backup);
console.log('Rebuild WorldEditor Debug x64. Deploy runtime tools separately.');
