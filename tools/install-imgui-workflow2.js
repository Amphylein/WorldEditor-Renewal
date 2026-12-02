// GPL-3.0. Apply to the isolated editor checkout after modern input,
// object transforms, gizmo, live physics and the current playtest overlays.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void theme(HWND hwnd) {",
    "new": "// UI preferences are independent of map data and the physics snapshot.\nint workspacePreset=0,workspaceTheme=0;\nfloat workspaceScale=1.f;\nbool workspaceStyleDirty=false,workspaceRestorePending=false;\nconst char* workspacePresetNames[]={\"Mapping\",\"Terrain\",\"Environment\",\"Asset library\",\"Animation\",\"Effects\",\"Fly\",\"Playtest\"};\nvoid workspaceSettings(){\n    if(!ImGui::BeginMenu(\"Layout & appearance\"))return;\n    if(ImGui::Combo(\"Workspace preset\",&workspacePreset,workspacePresetNames,8)){initialLayout=true;workspaceRestorePending=false;}\n    const char* themes[]={\"Amphy dark\",\"Classic dark\",\"Light\"};\n    if(ImGui::Combo(\"Theme\",&workspaceTheme,themes,3))workspaceStyleDirty=true;\n    if(ImGui::SliderFloat(\"UI scale\",&workspaceScale,.8f,1.8f,\"%.2fx\"))workspaceStyleDirty=true;\n    if(ImGui::MenuItem(\"Save current layout\")){\n        if(ImGui::GetIO().IniFilename)ImGui::SaveIniSettingsToDisk(ImGui::GetIO().IniFilename);\n    }\n    if(ImGui::MenuItem(\"Restore default mapping layout\")){\n        workspacePreset=0;initialLayout=true;workspaceRestorePending=false;\n    }\n    ImGui::TextDisabled(\"Docking is restored on the next launch.\");\n    ImGui::TextDisabled(\"Presets arrange tools; specialist modes remain separate.\");\n    ImGui::EndMenu();\n}\nstd::set<DWORD> workspaceFavorites;\nstd::vector<DWORD> workspaceRecent;\nint workspaceAssetType=0,workspaceAssetView=0;\nbool workspaceAssetFilter(const Asset& a){\n    const auto suffix=a.name.find_last_of('.');\n    static const char* extensions[]={\"\",\".prb\",\".prt\",\".pre\",\".prd\",\".pra\"};\n    if(workspaceAssetType!=0&&(suffix==std::string::npos||\n        _stricmp(a.name.c_str()+suffix,extensions[workspaceAssetType])!=0))return false;\n    if(workspaceAssetView==1&&!workspaceFavorites.count(a.crc))return false;\n    if(workspaceAssetView==2&&std::find(workspaceRecent.begin(),workspaceRecent.end(),a.crc)==workspaceRecent.end())return false;\n    return contains(a.name,assetSearch)||contains(std::to_string(a.crc),assetSearch);\n}\nvoid workspaceRememberAsset(DWORD crc){\n    workspaceRecent.erase(std::remove(workspaceRecent.begin(),workspaceRecent.end(),crc),workspaceRecent.end());\n    workspaceRecent.insert(workspaceRecent.begin(),crc);\n    if(workspaceRecent.size()>64)workspaceRecent.resize(64);\n}\nvoid workspaceAssetControls(bool allowed,const std::vector<Asset>& catalogue){\n    const char* types[]={\"All types\",\"Buildings\",\"Trees\",\"Effects\",\"Dungeon blocks\",\"Ambience\"};\n    const char* views[]={\"All assets\",\"Favorites\",\"Recently armed\"};\n    ImGui::Combo(\"Category\",&workspaceAssetType,types,6);\n    ImGui::Combo(\"Collection\",&workspaceAssetView,views,3);\n    const auto selected=AssetPreview::Selected();\n    const auto asset=std::find_if(catalogue.begin(),catalogue.end(),[&](const Asset& a){return a.crc==selected;});\n    ImGui::BeginDisabled(asset==catalogue.end());\n    const bool favorite=workspaceFavorites.count(selected)!=0;\n    if(ImGui::Button(favorite?\"Remove favorite\":\"Add favorite\")){\n        if(favorite)workspaceFavorites.erase(selected);\n        else if(workspaceFavorites.size()<4096)workspaceFavorites.insert(selected);\n    }\n    ImGui::SameLine();\n    ImGui::BeginDisabled(!allowed);\n    if(ImGui::Button(\"Arm selected asset\")&&asset!=catalogue.end()){\n        workspaceRememberAsset(selected);post(ChooseAsset,static_cast<LPARAM>(selected));\n    }\n    ImGui::EndDisabled();ImGui::EndDisabled();\n    ImGui::TextDisabled(\"Single click previews; double click or Arm places the cursor.\");\n}\nvoid theme(HWND hwnd) {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    ImGui::StyleColorsDark();",
    "new": "    s=ImGuiStyle();\n    ImGui::StyleColorsDark();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    s.ScaleAllSizes(dpi);s.FontScaleDpi=dpi;",
    "new": "    if(workspaceTheme==1)ImGui::StyleColorsDark();\n    if(workspaceTheme==2)ImGui::StyleColorsLight();\n    dpi*=workspaceScale;\n    s.ScaleAllSizes(dpi);s.FontScaleDpi=dpi;\n    if(ImGui::GetIO().ConfigFlags&ImGuiConfigFlags_ViewportsEnable)s.Colors[ImGuiCol_WindowBg].w=1.f;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    io.IniFilename=nullptr;\n    theme(hwnd);",
    "new": "    io.IniFilename=\"amphy-editor-layout.ini\";\n    const DWORD layoutAttributes=::GetFileAttributesW(L\"amphy-editor-layout.ini\");\n    workspaceRestorePending=layoutAttributes!=INVALID_FILE_ATTRIBUTES&&!(layoutAttributes&(FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT));\n    if(layoutAttributes!=INVALID_FILE_ATTRIBUTES&&!workspaceRestorePending)io.IniFilename=nullptr;\n    theme(hwnd);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::TextDisabled(\"Amphy  |  DX9Ex\");",
    "new": "        workspaceSettings();\n        ImGui::TextDisabled(\"Amphy  |  DX9Ex\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    if(initialLayout && v->WorkSize.x>420 && v->WorkSize.y>280) {",
    "new": "    if(workspaceRestorePending){\n        workspaceRestorePending=false;\n        if(ImGui::DockBuilderGetNode(id)&&ImGui::DockBuilderGetCentralNode(id))initialLayout=false;\n    }\n    if(initialLayout && v->WorkSize.x>420 && v->WorkSize.y>280) {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::DockBuilderSplitNode(middle,ImGuiDir_Left,.23f,&left,&middle);\n        ImGui::DockBuilderSplitNode(middle,ImGuiDir_Right,.29f,&right,&middle);\n        ImGui::DockBuilderSplitNode(middle,ImGuiDir_Down,.27f,&bottom,&middle);",
    "new": "        const float leftRatio=workspacePreset==7?.15f:.23f;\n        const float rightRatio=workspacePreset==1||workspacePreset==2?.36f:.29f;\n        const float bottomRatio=workspacePreset==3?.42f:workspacePreset==7?.16f:.27f;\n        ImGui::DockBuilderSplitNode(middle,ImGuiDir_Left,leftRatio,&left,&middle);\n        ImGui::DockBuilderSplitNode(middle,ImGuiDir_Right,rightRatio,&right,&middle);\n        ImGui::DockBuilderSplitNode(middle,ImGuiDir_Down,bottomRatio,&bottom,&middle);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::DockBuilderDockWindow(\"Build and diagnostics\",bottom);",
    "new": "        ImGui::DockBuilderDockWindow(\"Build and diagnostics\",bottom);\n        ImGui::DockBuilderDockWindow(\"Object transforms\",right);\n        ImGui::DockBuilderDockWindow(\"Asset Preview\",bottom);\n        if(workspacePreset==1)ImGui::DockBuilderDockWindow(\"Terrain tools\",right);\n        if(workspacePreset==2)ImGui::DockBuilderDockWindow(\"Environment editor\",right);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    ImGui_ImplDX9_NewFrame();ImGui_ImplWin32_NewFrame();ImGui::NewFrame();",
    "new": "    if(workspaceStyleDirty){theme(hwnd);workspaceStyleDirty=false;}\n    ImGui_ImplDX9_NewFrame();ImGui_ImplWin32_NewFrame();ImGui::NewFrame();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::TextDisabled(\"Catalogue highlight is preview only; armed CRC is the active cursor.\");",
    "new": "        ImGui::TextDisabled(\"Catalogue highlight is preview only; armed CRC is the active cursor.\");\n        workspaceAssetControls(ready&&inMap&&scene&&!scene->PlaytestPreparing(),assets);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        for(const auto& a:assets)if(contains(a.name,assetSearch)||contains(std::to_string(a.crc),assetSearch))matches.push_back(&a);",
    "new": "        for(const auto& a:assets)if(workspaceAssetFilter(a))matches.push_back(&a);\n        if(workspaceAssetView==2)std::sort(matches.begin(),matches.end(),[](const Asset* a,const Asset* b){\n            return std::find(workspaceRecent.begin(),workspaceRecent.end(),a->crc)<std::find(workspaceRecent.begin(),workspaceRecent.end(),b->crc);\n        });"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            if(ImGui::Selectable(a.name.c_str(),AssetPreview::Selected()==a.crc)){\n                AssetPreview::Select(a.crc,a.name);\n                if(ready&&!scene->PlaytestPreparing())post(ChooseAsset,static_cast<LPARAM>(a.crc));\n            }",
    "new": "            const auto caption=(workspaceFavorites.count(a.crc)?std::string(\"* \"):std::string{})+a.name;\n            if(ImGui::Selectable(caption.c_str(),AssetPreview::Selected()==a.crc,ImGuiSelectableFlags_AllowDoubleClick)){\n                AssetPreview::Select(a.crc,a.name);\n                if(ImGui::IsMouseDoubleClicked(ImGuiMouseButton_Left)&&ready&&inMap&&!scene->PlaytestPreparing()){\n                    workspaceRememberAsset(a.crc);post(ChooseAsset,static_cast<LPARAM>(a.crc));\n                }\n            }"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "    bool focus=false;\n};\nbool TakeSceneObjectRequest",
    "new": "    bool focus=false,extend=false,sameModel=false;\n};\nbool TakeSceneObjectRequest"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool queueSceneObject(const SceneObjectRow& row,bool focus){",
    "new": "bool queueSceneObject(const SceneObjectRow& row,bool focus,bool extend=false,bool sameModel=false){"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    pendingSceneObject=row.key;pendingSceneObject.focus=focus;sceneObjectPending=true;",
    "new": "    pendingSceneObject=row.key;pendingSceneObject.focus=focus;pendingSceneObject.extend=extend&&!focus;\n    pendingSceneObject.sameModel=sameModel;sceneObjectPending=true;"
  },
  {
    "path": "DataCtrl/MapAccessorArea.h",
    "old": "\t\tvoid SelectObject (DWORD dwIndex);",
    "new": "\t\tvoid SelectObject (DWORD dwIndex);\n        void ModernToggleObjectSelection(DWORD index){if(IsSelectedObject(index))__DeselectObject(index);else SelectObject(index);}"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "                        queueSceneObject(row,ImGui::IsMouseDoubleClicked(ImGuiMouseButton_Left));",
    "new": "                        queueSceneObject(row,ImGui::IsMouseDoubleClicked(ImGuiMouseButton_Left),ImGui::GetIO().KeyCtrl);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::TextWrapped(\"Click: select exact object. Double-click: center camera. IDs = sector / object index; not permanent saved IDs.\");",
    "new": "            ImGui::TextWrapped(\"Click: select. Ctrl-click: toggle multi-selection. Double-click: center camera. IDs = sector / object index; not permanent saved IDs.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "                if(ImGui::Button(\"Focus selected object\"))queueSceneObject(*selectedRow,true);",
    "new": "                if(ImGui::Button(\"Focus selected object\"))queueSceneObject(*selectedRow,true);\n                if(ImGui::Button(\"Select all loaded instances of this model\"))queueSceneObject(*selectedRow,false,false,true);"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        // Copy values before cancelling gestures or changing editor modes.",
    "new": "        // Build the complete set before altering selection. The limit keeps\n        // the existing inspector and undo pipeline within its selection bound.\n        std::vector<std::pair<CAreaAccessor*,DWORD>> same;\n        if(r.sameModel){\n            std::vector<CAreaAccessor*> seen;\n            for(BYTE slot=0;slot<9;++slot){\n                CAreaAccessor* area=nullptr;if(!map->GetArea(slot,&area)||!area||std::find(seen.begin(),seen.end(),area)!=seen.end())continue;\n                seen.push_back(area);\n                for(DWORD i=0;i<area->GetObjectDataCount();++i){\n                    const CArea::TObjectData* item=nullptr;\n                    if(!area->GetObjectDataPointer(i,&item)||!item)continue;\n                    if(item->dwCRC==r.crc){\n                        if(same.size()>=512){SetSceneObjectResult(\"More than 512 loaded instances; selection refused.\");return;}\n                        same.emplace_back(area,i);\n                    }\n                }\n            }\n        }\n        if(r.extend&&!target->IsSelectedObject(r.index)){\n            size_t selectedCount=0;std::vector<CAreaAccessor*> seen;\n            for(BYTE slot=0;slot<9;++slot){\n                CAreaAccessor* area=nullptr;\n                if(!map->GetArea(slot,&area)||!area||std::find(seen.begin(),seen.end(),area)!=seen.end())continue;\n                seen.push_back(area);selectedCount+=area->GetSelectedObjectCount();\n            }\n            if(selectedCount>=4096){SetSceneObjectResult(\"Selection limit reached.\");return;}\n        }\n        // Copy values before cancelling gestures or changing editor modes."
  },
  {
    "path": "MainFrm.cpp",
    "old": "        map->CancelSelect();\n        target->SelectObject(r.index);",
    "new": "        if(r.sameModel){map->CancelSelect();for(const auto& item:same)item.first->SelectObject(item.second);}\n        else if(r.extend)target->ModernToggleObjectSelection(r.index);\n        else{map->CancelSelect();target->SelectObject(r.index);}"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        SetSceneObjectResult(r.focus?\"Object selected; camera centered.\":\"Object selected. Use Object transforms or the gizmo.\",true);",
    "new": "        SetSceneObjectResult(r.sameModel?\"Matching loaded instances selected.\":r.focus?\"Object selected; camera centered.\":\"Selection updated. Use Object transforms or the gizmo.\",true);"
  },
  {
    "path": "ModernUI/ObjectTransforms.h",
    "old": "    float height=0,yaw=0,pitch=0,roll=0,gridCm=100;",
    "new": "    float height=0,yaw=0,pitch=0,roll=0,gridCm=100,dx=0,dy=0;"
  },
  {
    "path": "ModernUI/ObjectTransforms.h",
    "old": "    if(!bounded(r.height,5000)||!bounded(r.yaw,360)||!bounded(r.pitch,360)||!bounded(r.roll,360)){",
    "new": "    if(!bounded(r.dx,5000)||!bounded(r.dy,5000)||!bounded(r.height,5000)||!bounded(r.yaw,360)||!bounded(r.pitch,360)||!bounded(r.roll,360)){"
  },
  {
    "path": "ModernUI/ObjectTransforms.h",
    "old": "        if(r.height==0&&r.yaw==0&&r.pitch==0&&r.roll==0){status=\"No changes\";return;}",
    "new": "        if(r.dx==0&&r.dy==0&&r.height==0&&r.yaw==0&&r.pitch==0&&r.roll==0){status=\"No changes\";return;}\n        if(r.dx!=0||r.dy!=0)for(const auto& item:actual){\n            WORD x=0,y=0;item.area->GetCoordinate(&x,&y);\n            constexpr double sector=25600.;\n            const double px=item.transform[0]+r.dx,py=-(item.transform[1]+r.dy);\n            if(px<x*sector||px>=(x+1)*sector||py<y*sector||py>=(y+1)*sector){\n                reject(\"Move crosses sector boundary; no transform applied\");return;\n            }\n        }"
  },
  {
    "path": "ModernUI/ObjectTransforms.h",
    "old": "        if(r.height!=0)map->MoveSelectedObjectHeight(r.height);",
    "new": "        if(r.dx!=0||r.dy!=0)map->MoveSelectedObject(r.dx,r.dy);\n        if(r.height!=0)map->MoveSelectedObjectHeight(r.height);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        static std::array<float,4> values{};",
    "new": "        static std::array<float,4> values{};\n        static float moveX=0,moveY=0;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "                previous=selected;previousMap=map;",
    "new": "                previous=selected;previousMap=map;moveX=moveY=0;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::InputFloat(single?\"Target Z (cm)\":\"Move Z (cm)\",&values[0],10,100,\"%.2f\");",
    "new": "            ImGui::InputFloat(\"Move X (cm)\",&moveX,1,100,\"%.2f\");\n            ImGui::InputFloat(\"Move Y (cm)\",&moveY,1,100,\"%.2f\");\n            ImGui::InputFloat(single?\"Target Z (cm)\":\"Move Z (cm)\",&values[0],10,100,\"%.2f\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "                r.height=single?values[0]-t[2]-t[3]:values[0];",
    "new": "                r.dx=moveX;r.dy=moveY;\n                r.height=single?values[0]-t[2]-t[3]:values[0];"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "                if(AmphyObjectTransform::Post(host,CommandMessage,std::move(r))&&!single)values={};",
    "new": "                if(AmphyObjectTransform::Post(host,CommandMessage,std::move(r))){moveX=moveY=0;if(!single)values={};}"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            if(AmphyEditorDiagUI::Button(\"Reset selected fields\"))\n                values=single?std::array<float,4>{t[2]+t[3],Degrees(t[4]),Degrees(t[5]),Degrees(t[6])}:std::array<float,4>{};",
    "new": "            if(AmphyEditorDiagUI::Button(\"Reset selected fields\")){\n                moveX=moveY=0;\n                values=single?std::array<float,4>{t[2]+t[3],Degrees(t[4]),Degrees(t[5]),Degrees(t[6])}:std::array<float,4>{};\n            }"
  }
];
function patchFiles(sources){const result={...sources};for(const e of edits){if(typeof result[e.path]!=='string')throw Error('Missing input '+e.path);result[e.path]=patchText(result[e.path],e);}return result;}
function main(){
 if(!process.argv[2])throw Error('Usage: node tools/install-imgui-workflow2.js <AC_work-editor-test> [--check]');
 const root=fs.realpathSync(process.argv[2]);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const editor=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
 const sources={},files={};
 for(const e of edits){
  const file=fs.realpathSync(path.join(editor,e.path));
  if(path.relative(root,file).startsWith('..'))throw Error('Path escapes checkout');
  files[e.path]=file;sources[e.path]=fs.readFileSync(file,'latin1');
 }
 if(!sources['ModernUI/ModernUI.cpp'].includes('refreshSceneObjectSnapshot')||
    !sources['ModernUI/ModernUI.cpp'].includes('clipMax')||
    !sources['MainFrm.cpp'].includes('if(command==SelectSceneObject)'))
  throw Error('Install current object explorer and previous W9 stages first');
 const out=patchFiles(sources);
 if(process.argv.includes('--check')){console.log('Workflow 2 preflight OK');return;}
 const changed=Object.keys(out).filter(p=>out[p]!==sources[p]);
 if(!changed.length){console.log('Already installed');return;}
 const backup=fs.mkdtempSync(path.join(root,'.amphy-workflow2-backup-'));
 for(const p of changed){const target=path.join(backup,p);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,sources[p],'latin1');}
 try{for(const p of changed)fs.writeFileSync(files[p],out[p],'latin1');}
 catch(error){for(const p of changed)fs.writeFileSync(files[p],sources[p],'latin1');throw error;}
 console.log('Workflow 2 installed. Backup: '+backup);
}
if(require.main===module)main();
module.exports={edits,patchFiles};
