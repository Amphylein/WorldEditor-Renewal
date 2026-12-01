// GPL-3.0. W9 native ImGui map creation with explicit resource names.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "DataCtrl/MapManagerAccessor.h",
    "old": "bool CreateNewOutdoorMap(bool absoluteZ=false);",
    "new": "bool CreateNewOutdoorMap(bool absoluteZ=false);\n        bool CreateNewOutdoorMap(bool absoluteZ,const char* textureName,const char* environmentName,std::string* status);"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "template<class Writer>\nvoid WriteNewMapFile",
    "new": "// Same directory contract as the legacy chooser, with no native UI.\nstd::string ValidateExplicitMapResource(const fs::path& directory,const char* extension,const char* value)\n{\n    const std::string name=value?value:\"\";\n    if(name.empty()||name.size()>=MAX_PATH||\n        name.find_first_not_of(\"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.-\")!=std::string::npos)\n        throw std::runtime_error(\"Select a supported resource filename.\");\n    const auto expected=std::string(\".\")+extension;\n    if(_stricmp(fs::path(name).extension().string().c_str(),expected.c_str())!=0)\n        throw std::runtime_error(\"Invalid resource extension: \"+name);\n    const auto root=fs::canonical(directory);\n    const auto selected=fs::canonical(root/fs::path(name));\n    if(!fs::is_regular_file(selected)||!fs::equivalent(selected.parent_path(),root))\n        throw std::runtime_error(\"Select a resource directly inside \"+root.string());\n    const auto filename=selected.filename().string();\n    if(filename.find_first_not_of(\"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.-\")!=std::string::npos||\n        _stricmp(selected.extension().string().c_str(),expected.c_str())!=0)\n        throw std::runtime_error(\"Invalid canonical resource filename: \"+filename);\n    return filename;\n}\n\ntemplate<class Writer>\nvoid WriteNewMapFile"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "bool CMapManagerAccessor::CreateNewOutdoorMap(bool absoluteZ)\n{",
    "new": "bool CMapManagerAccessor::CreateNewOutdoorMap(bool absoluteZ)\n{\n    return CreateNewOutdoorMap(absoluteZ,nullptr,nullptr,nullptr);\n}\nbool CMapManagerAccessor::CreateNewOutdoorMap(bool absoluteZ,const char* textureName,const char* environmentName,std::string* status)\n{\n    if(status)status->clear();"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "        std::string texture, environment;\n        if (!SelectNewMapResource(\"textureset\", \"txt\", \"Texture sets (*.txt)|*.txt||\",\n                \"Select terrain texture set\", texture))\n            return false;",
    "new": "        const bool explicitResources=textureName||environmentName||status;\n        if(explicitResources&&(!textureName||!environmentName))\n            throw std::runtime_error(\"Both explicit resource filenames are required.\");\n        std::string texture, environment;\n        if(explicitResources)\n            texture=ValidateExplicitMapResource(\"textureset\",\"txt\",textureName);\n        else if (!SelectNewMapResource(\"textureset\", \"txt\", \"Texture sets (*.txt)|*.txt||\",\n                \"Select terrain texture set\", texture))\n            return false;"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "        if (!SelectNewMapResource(\"D:/ymir work/environment\", \"msenv\",\n                \"Environment (*.msenv)|*.msenv||\", \"Select map environment\", environment))\n            return false;",
    "new": "        if(explicitResources)\n            environment=ValidateExplicitMapResource(\"D:/ymir work/environment\",\"msenv\",environmentName);\n        else if (!SelectNewMapResource(\"D:/ymir work/environment\", \"msenv\",\n                \"Environment (*.msenv)|*.msenv||\", \"Select map environment\", environment))\n            return false;"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "        LogBoxf(\"[SUCCESS] New map created: [%s]. Open it using Load map.\", destination.string().c_str());",
    "new": "        if(status)*status=\"New map created: \"+m_strNewMapName+\". Open it using Open map.\";\n        else LogBoxf(\"[SUCCESS] New map created: [%s]. Open it using Load map.\", destination.string().c_str());"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "        LogBoxf(\"[ERROR] CreateNewOutdoorMap: %s\", e.what());",
    "new": "        if(status){\n            *status=std::string(\"Map creation failed: \")+e.what();\n            TraceError(\"CreateNewOutdoorMap: %s\",e.what());\n        }else LogBoxf(\"[ERROR] CreateNewOutdoorMap: %s\", e.what());"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "struct NewMapRequest { char name[49]{}; int x=1,y=1; bool jolt=true; };",
    "new": "struct NewMapRequest {\n    char name[49]{},texture[MAX_PATH]{},environment[MAX_PATH]{};\n    int x=1,y=1; bool jolt=true;\n};"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void newMapDialog() {\n    if(newMapRequested){ImGui::OpenPopup(\"Create map\");newMapRequested=false;}\n    if(ImGui::BeginPopupModal(\"Create map\",nullptr,ImGuiWindowFlags_AlwaysAutoResize)) {\n        ImGui::InputText(\"Map directory name\",newMap.name,sizeof(newMap.name));\n        ImGui::InputInt(\"Sectors X\",&newMap.x);ImGui::InputInt(\"Sectors Y\",&newMap.y);\n        ImGui::Checkbox(\"Jolt / absolute Z\",&newMap.jolt);\n        ImGui::TextWrapped(\"New maps reference existing terrain textures and environment files. Select those in the following dialogs.\");\n        const auto name=std::string(newMap.name);\n        const bool valid=!name.empty()&&name.find_first_not_of(\"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-\")==std::string::npos\n            &&newMap.x>=1&&newMap.x<=256&&newMap.y>=1&&newMap.y<=256\n            &&(!newMap.jolt||newMap.x*newMap.y<=64);\n        if(newMap.jolt)ImGui::TextDisabled(\"Current compiler: maximum 64 sectors in total.\");\n        ImGui::BeginDisabled(!valid||newMapPending);\n        if(ImGui::Button(\"Create\",ImVec2(130,0))){\n            pendingMap=newMap;newMapPending=true;\n            post(CreateMap);ImGui::CloseCurrentPopup();\n        }\n        ImGui::EndDisabled();\n        ImGui::SameLine();if(ImGui::Button(\"Cancel\",ImVec2(130,0)))ImGui::CloseCurrentPopup();\n        ImGui::EndPopup();\n    }\n}",
    "new": "bool newMapBusy=false;\nstd::vector<std::string> newMapTextures,newMapEnvironments;\nstd::string newMapError;\nvoid scanNewMapResources(const char* root,const char* extension,std::vector<std::string>& names){\n    names.clear();\n    const auto pattern=std::string(root)+\"\\\\*\";\n    WIN32_FIND_DATAA entry{};\n    const HANDLE search=::FindFirstFileA(pattern.c_str(),&entry);\n    if(search==INVALID_HANDLE_VALUE)return;\n    struct CloseFind { HANDLE handle; ~CloseFind(){::FindClose(handle);} } closer{search};\n    unsigned visited=0;\n    do{\n        if(entry.dwFileAttributes&(FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT))continue;\n        std::string name(entry.cFileName);\n        const auto dot=name.find_last_of('.');\n        if(name.size()>=MAX_PATH||dot==std::string::npos||_stricmp(name.c_str()+dot,extension)!=0||\n            name.find_first_not_of(\"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.-\")!=std::string::npos)\n            continue;\n        names.push_back(std::move(name));\n    }while(++visited<20000&&names.size()<2000&&::FindNextFileA(search,&entry));\n    std::sort(names.begin(),names.end());\n}\nvoid refreshNewMapResources(){\n    scanNewMapResources(\"textureset\",\".txt\",newMapTextures);\n    scanNewMapResources(\"D:/ymir work/environment\",\".msenv\",newMapEnvironments);\n    if(std::find(newMapTextures.begin(),newMapTextures.end(),newMap.texture)==newMapTextures.end())newMap.texture[0]=0;\n    if(std::find(newMapEnvironments.begin(),newMapEnvironments.end(),newMap.environment)==newMapEnvironments.end())newMap.environment[0]=0;\n}\nvoid chooseNewMapResource(const char* label,char (&selected)[MAX_PATH],const std::vector<std::string>& names){\n    if(ImGui::BeginCombo(label,selected[0]?selected:\"Select existing file\")){\n        ImGuiListClipper clip;clip.Begin(static_cast<int>(names.size()));\n        while(clip.Step())for(int i=clip.DisplayStart;i<clip.DisplayEnd;++i){\n            const auto& name=names[static_cast<size_t>(i)];\n            if(ImGui::Selectable(name.c_str(),name==selected)){\n                strcpy_s(selected,sizeof(selected),name.c_str());newMapError.clear();\n            }\n        }\n        ImGui::EndCombo();\n    }\n}\nvoid newMapDialog() {\n    if(newMapRequested){\n        refreshNewMapResources();newMapError.clear();\n        ImGui::OpenPopup(\"Create map\");newMapRequested=false;\n    }\n    if(ImGui::BeginPopupModal(\"Create map\",nullptr,ImGuiWindowFlags_AlwaysAutoResize)) {\n        panelRect();\n        ImGui::InputText(\"Map directory name\",newMap.name,sizeof(newMap.name));\n        ImGui::InputInt(\"Sectors X\",&newMap.x);ImGui::InputInt(\"Sectors Y\",&newMap.y);\n        ImGui::Checkbox(\"Jolt / absolute Z\",&newMap.jolt);\n        ImGui::SeparatorText(\"Existing map resources\");\n        ImGui::SetNextItemWidth(340);\n        chooseNewMapResource(\"Texture set\",newMap.texture,newMapTextures);\n        ImGui::TextDisabled(\"textureset/ (%zu files)\",newMapTextures.size());\n        ImGui::SetNextItemWidth(340);\n        chooseNewMapResource(\"Environment\",newMap.environment,newMapEnvironments);\n        ImGui::TextDisabled(\"D:/ymir work/environment/ (%zu files)\",newMapEnvironments.size());\n        if(ImGui::Button(\"Refresh resource lists\"))refreshNewMapResources();\n        if(newMapTextures.empty()||newMapEnvironments.empty())\n            ImGui::TextWrapped(\"A valid texture set and environment are required. Check the resource directories.\");\n        ImGui::TextWrapped(\"Creates a new folder without changing the open map or overwriting an existing folder.\");\n        const auto name=std::string(newMap.name);\n        const bool valid=plainMapName(name)&&!reservedLeaf(name)&&newMap.texture[0]&&newMap.environment[0]\n            &&newMap.x>=1&&newMap.x<=256&&newMap.y>=1&&newMap.y<=256\n            &&(!newMap.jolt||newMap.x*newMap.y<=64);\n        if(newMap.jolt)ImGui::TextDisabled(\"Current compiler: maximum 64 sectors in total.\");\n        if(newMapBusy)ImGui::TextDisabled(\"Wait for physics preparation to finish, or cancel.\");\n        if(!newMapError.empty())ImGui::TextColored(ImVec4(1,.55f,.35f,1),\"%s\",newMapError.c_str());\n        ImGui::BeginDisabled(!valid||newMapPending||newMapBusy);\n        if(ImGui::Button(\"Create\",ImVec2(130,0))){\n            pendingMap=newMap;newMapPending=true;\n            if(host&&::PostMessageW(host,CommandMessage,CreateMap,0))ImGui::CloseCurrentPopup();\n            else {newMapPending=false;newMapError=\"Could not queue map creation.\";}\n        }\n        ImGui::EndDisabled();\n        ImGui::SameLine();if(ImGui::Button(\"Cancel\",ImVec2(130,0)))ImGui::CloseCurrentPopup();\n        ImGui::EndPopup();\n    }\n}"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    const bool playing=inMap&&scene->PlaytestActive();",
    "new": "    const bool playing=inMap&&scene->PlaytestActive();\n    newMapBusy=!scene||scene->PlaytestPreparing();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "#include <cstring>",
    "new": "#include <cstring>\n#include <utility>"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case CreateMap:{\n            NewMapRequest request;\n            if(!map||!TakeNewMapRequest(request))return;\n            if(request.x<1||request.x>256||request.y<1||request.y>256)return;\n            map->SetNewMapName(request.name);\n            map->SetNewMapSizeX(static_cast<WORD>(request.x));\n            map->SetNewMapSizeY(static_cast<WORD>(request.y));\n            map->CreateNewOutdoorMap(request.jolt);\n            hideMapPage();return;\n        }\n        case NewMap:showMapPage(IDC_MAP_TAB_FILE);fileAction(IDC_MAP_FILE_NEW);hideMapPage();return;",
    "new": "        case CreateMap:{\n            NewMapRequest request;\n            if(!TakeNewMapRequest(request))return;\n            if(!map||!scene||scene->PlaytestPreparing()){\n                SetMapFileStatus(\"Map creation unavailable during physics preparation.\");return;\n            }\n            if(request.x<1||request.x>256||request.y<1||request.y>256||!request.texture[0]||!request.environment[0]){\n                SetMapFileStatus(\"Invalid map creation request.\");return;\n            }\n            map->SetNewMapName(request.name);\n            map->SetNewMapSizeX(static_cast<WORD>(request.x));\n            map->SetNewMapSizeY(static_cast<WORD>(request.y));\n            std::string status;\n            const bool ok=map->CreateNewOutdoorMap(request.jolt,request.texture,request.environment,&status);\n            SetMapFileStatus(status.empty()?(ok?\"Map created.\":\"Map creation failed.\"):status.c_str());\n            return;\n        }\n        // NewMap is handled entirely by the ImGui popup before dispatch.\n        case NewMap:return;"
  },
  {
    "path": "MainFrm.cpp",
    "old": "    auto fileAction=[&](UINT id) {\n        auto& page=m_wndMapCtrlBar.m_pageFile;\n        auto* button=page.GetDlgItem(id);\n        if(button)page.SendMessage(WM_COMMAND,MAKEWPARAM(id,BN_CLICKED),reinterpret_cast<LPARAM>(button->GetSafeHwnd()));\n    };",
    "new": "    // File operations now dispatch directly; no hidden MFC file buttons."
  }
];
function patchFiles(sources){const result={...sources};for(const e of edits){if(typeof result[e.path]!=='string')throw Error('Missing input '+e.path);result[e.path]=patchText(result[e.path],e);}return result;}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const paths=[...new Set(edits.map(e=>e.path))];
function editorPath(root,relative){
    if(!paths.includes(relative))throw Error('Unexpected restore path: '+relative);
    const file=fs.realpathSync(path.join(root,'metin2_client','Srcs','Client','WorldEditor',relative));
    const rel=path.relative(root,file);
    if(rel.startsWith('..')||path.isAbsolute(rel))throw Error('Source outside isolated checkout: '+file);
    return file;
}
function writeAll(entries,key,rollbackKey){
    try{for(const entry of entries)fs.writeFileSync(entry.file,entry[key]);}
    catch(error){
        const failures=[];
        for(const entry of entries)try{fs.writeFileSync(entry.file,entry[rollbackKey]);}catch(e){failures.push(entry.file+': '+e.message);}
        if(failures.length)throw Error(error.message+'; rollback errors: '+failures.join('; '));
        throw error;
    }
}
function main(){
    const args=process.argv.slice(2);
    if(!args[0]||args.length>3||args[1]&&!['--check','--restore'].includes(args[1])||
        (args[1]==='--restore'&&!args[2])||(args[2]&&args[1]!=='--restore'))
        throw Error('Usage: node tools/install-imgui-new-map.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-new-map-backup-'))
            throw Error('Use a backup produced by this installer in the checkout root');
        const manifest=JSON.parse(fs.readFileSync(path.join(backup,'restore.json'),'utf8'));
        if(manifest.version!==1||!Array.isArray(manifest.files)||!manifest.files.length||
            manifest.files.length>paths.length||new Set(manifest.files.map(e=>e.path)).size!==manifest.files.length)
            throw Error('Invalid restore manifest');
        const entries=manifest.files.map((e,i)=>{
            const file=editorPath(root,e.path),current=fs.readFileSync(file),original=fs.readFileSync(path.join(backup,i+'.bak'));
            if(sha(current)!==e.after||sha(original)!==e.before)throw Error('Restore refused: changed source or backup '+e.path);
            return {file,current,original};
        });
        writeAll(entries,'original','current');console.log('[OK] Restored '+entries.length+' source files');return;
    }
    const entries=paths.map(p=>({path:p,file:editorPath(root,p)}));
    for(const e of entries)e.original=fs.readFileSync(e.file);
    const sources=Object.fromEntries(entries.map(e=>[e.path,e.original.toString('latin1')]));
    if(!sources['MainFrm.cpp'].includes('auto modernBrushMode=')||
        !sources['ModernUI/ModernUI.cpp'].includes('bool reservedLeaf(')||
        !sources['MainFrm.cpp'].includes('VisitEditorProperties('))
        throw Error('Install W9 ImGui terrain and asset catalogue first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui new map creation already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-new-map-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui new map creation installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
