// GPL-3.0. Incremental W9 file workspace, after asset workspace and modern input.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const edits=[
  {
    "path": "ModernUI/ModernUI.h",
    "old": " };\nstruct Asset { DWORD crc; std::string name; };",
    "new": ", FileExportMdc=0x5a00 };\nstruct Asset { DWORD crc; std::string name; };\n// Deferred file commands carry values, never HWND/control pointers.\nstruct MapFileRequest {\n    Command command=OpenMap;\n    std::string value;\n    unsigned long long generation=0;\n    bool overwrite=false;\n};\nbool TakeMapFileRequest(Command command, MapFileRequest& request);\nbool ValidateMapFileRequest(const MapFileRequest& request,std::string& resolved,std::string& error);\nvoid SetMapFileStatus(const char* status);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void post(Command c,LPARAM value=0) {",
    "new": "// W9 file workspace: no MFC folder picker, no hidden button dispatch.\nbool fileDialogRequested=false, filePending=false;\nCommand fileDialogCommand=OpenMap;\nMapFileRequest pendingFile;\nchar fileInput[MAX_PATH]{};\nbool fileConsent=false, fileOverwrite=false;\nstd::vector<std::string> mapCandidates;\nstd::string fileError, fileStatus;\n\nbool plainMapName(const std::string& name){\n    return !name.empty()&&name.size()<=120&&\n        name.find_first_not_of(\"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-\")==std::string::npos;\n}\nbool regularFileA(const std::string& path){\n    const DWORD attr=::GetFileAttributesA(path.c_str());\n    return attr!=INVALID_FILE_ATTRIBUTES&&!(attr&FILE_ATTRIBUTE_DIRECTORY);\n}\nbool validMapFolder(const std::string& name){\n    if(!plainMapName(name))return false;\n    const DWORD attr=::GetFileAttributesA(name.c_str());\n    return attr!=INVALID_FILE_ATTRIBUTES&&(attr&FILE_ATTRIBUTE_DIRECTORY)&&\n        regularFileA(name+\"\\\\MapProperty.txt\")&&regularFileA(name+\"\\\\Setting.txt\");\n}\nbool reservedLeaf(const std::string& leaf){\n    std::string stem=leaf.substr(0,leaf.find('.'));\n    while(!stem.empty()&&stem.back()==' ')stem.pop_back();\n    std::transform(stem.begin(),stem.end(),stem.begin(),[](unsigned char c){return static_cast<char>(std::toupper(c));});\n    return stem==\"CON\"||stem==\"PRN\"||stem==\"AUX\"||stem==\"NUL\"||\n        (stem.size()==4&&(stem.compare(0,3,\"COM\")==0||stem.compare(0,3,\"LPT\")==0)&&stem[3]>='0'&&stem[3]<='9');\n}\nbool validateFile(const MapFileRequest& request,std::string& resolved,std::string& error){\n    resolved.clear();error.clear();\n    if(request.command==OpenMap){\n        if(!validMapFolder(request.value)){\n            error=\"Choose a map folder in the editor working directory containing MapProperty.txt and Setting.txt.\";\n            return false;\n        }\n        resolved=request.value;return true;\n    }\n    if(request.command!=FileExportMdc){error=\"Unknown file operation.\";return false;}\n    if(request.value.empty()||request.value.size()>=MAX_PATH||\n        request.value.find_first_of(\"<>\\\"|?*\")!=std::string::npos||\n        std::any_of(request.value.begin(),request.value.end(),[](unsigned char c){return c<32;})){\n        error=\"Enter a valid local .mdc file path.\";return false;\n    }\n    char full[MAX_PATH]{};char* leaf=nullptr;\n    const DWORD n=::GetFullPathNameA(request.value.c_str(),MAX_PATH,full,&leaf);\n    if(!n||n>=MAX_PATH||!leaf||n<4||full[1]!=':'||full[2]!='\\\\'){\n        error=\"Use a local drive path (MAX_PATH limit).\";return false;\n    }\n    const std::string name(leaf);\n    if(name.size()<=4||_stricmp(name.c_str()+name.size()-4,\".mdc\")!=0||reservedLeaf(name)||\n        std::string(full+2).find(':')!=std::string::npos){\n        error=\"Use a non-device filename ending in .mdc.\";return false;\n    }\n    std::string dir(full,static_cast<size_t>(leaf-full));\n    while(dir.size()>3&&dir.back()=='\\\\')dir.pop_back();\n    const DWORD parentAttr=::GetFileAttributesA(dir.c_str());\n    if(parentAttr==INVALID_FILE_ATTRIBUTES||!(parentAttr&FILE_ATTRIBUTE_DIRECTORY)){\n        error=\"The output directory must already exist.\";return false;\n    }\n    const DWORD attr=::GetFileAttributesA(full);\n    if(attr!=INVALID_FILE_ATTRIBUTES){\n        if(attr&(FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT)){\n            error=\"Choose a regular output file, not a directory or link.\";return false;\n        }\n        if(!request.overwrite){error=\"File exists. Explicitly enable overwrite or choose another name.\";return false;}\n    }else if(::GetLastError()!=ERROR_FILE_NOT_FOUND){\n        error=\"Cannot safely determine the output file state.\";return false;\n    }\n    resolved=full;return true;\n}\nvoid scanMapCandidates(){\n    mapCandidates.clear();\n    WIN32_FIND_DATAA entry{};\n    const HANDLE search=::FindFirstFileA(\"*\",&entry);\n    if(search==INVALID_HANDLE_VALUE)return;\n    struct CloseFind { HANDLE handle; ~CloseFind(){::FindClose(handle);} } closer{search};\n    unsigned visited=0;\n    do{\n        if((entry.dwFileAttributes&FILE_ATTRIBUTE_DIRECTORY)&&\n            !(entry.dwFileAttributes&FILE_ATTRIBUTE_REPARSE_POINT)&&validMapFolder(entry.cFileName))\n            mapCandidates.emplace_back(entry.cFileName);\n    }while(++visited<20000&&mapCandidates.size()<2000&&::FindNextFileA(search,&entry));\n    std::sort(mapCandidates.begin(),mapCandidates.end());\n}\nvoid mapFileDialog(bool ready,bool busy,unsigned long long generation){\n    if(fileDialogRequested){\n        fileDialogRequested=false;filePending=false;fileError.clear();\n        fileConsent=false;fileOverwrite=false;fileInput[0]=0;\n        if(fileDialogCommand==OpenMap)scanMapCandidates();\n        else strcpy_s(fileInput,sizeof(fileInput),\"collision.mdc\");\n        ImGui::OpenPopup(\"Map file operation\");\n    }\n    if(!ImGui::BeginPopupModal(\"Map file operation\",nullptr,ImGuiWindowFlags_AlwaysAutoResize))return;\n    panelRect();\n    const bool opening=fileDialogCommand==OpenMap;\n    if(opening){\n        ImGui::TextUnformatted(\"Open map\");\n        ImGui::TextWrapped(\"Choose a map in the editor working directory. Opening replaces the current map.\");\n        char cwd[MAX_PATH]{};\n        const DWORD length=::GetCurrentDirectoryA(MAX_PATH,cwd);\n        if(length&&length<MAX_PATH)ImGui::TextDisabled(\"%s\",cwd);\n        if(ImGui::Button(\"Refresh map list\"))scanMapCandidates();\n        if(ImGui::BeginChild(\"##mapfolders\",ImVec2(420,180),ImGuiChildFlags_Borders)){\n            ImGuiListClipper clip;clip.Begin(static_cast<int>(mapCandidates.size()));\n            while(clip.Step())for(int i=clip.DisplayStart;i<clip.DisplayEnd;++i){\n                const auto& name=mapCandidates[static_cast<size_t>(i)];\n                if(ImGui::Selectable(name.c_str(),name==fileInput)){\n                    strcpy_s(fileInput,sizeof(fileInput),name.c_str());fileError.clear();fileConsent=false;\n                }\n            }\n        }\n        ImGui::EndChild();\n        if(ImGui::InputText(\"Map folder\",fileInput,sizeof(fileInput))){fileError.clear();fileConsent=false;}\n        if(ready)ImGui::Checkbox(\"Current work saved, or discard unsaved changes\",&fileConsent);\n    }else{\n        ImGui::TextUnformatted(\"Export legacy collision (.mdc)\");\n        ImGui::TextWrapped(\"Reads saved AreaData. Save the map first. This is the legacy M2CD export, not the Jolt scene package.\");\n        if(ImGui::InputText(\"Output file\",fileInput,sizeof(fileInput))){fileError.clear();fileOverwrite=false;}\n        ImGui::Checkbox(\"Overwrite an existing file\",&fileOverwrite);\n    }\n    if(busy)ImGui::TextDisabled(\"Wait for the current physics preparation to finish, or cancel.\");\n    if(!fileError.empty())ImGui::TextColored(ImVec4(1,.55f,.35f,1),\"%s\",fileError.c_str());\n    ImGui::BeginDisabled(busy||filePending||!fileInput[0]||(opening?(ready&&!fileConsent):!ready));\n    if(ImGui::Button(opening?\"Open\":\"Export\",ImVec2(130,0))){\n        MapFileRequest request{fileDialogCommand,fileInput,generation,fileOverwrite};\n        std::string resolved;\n        if(validateFile(request,resolved,fileError)){\n            // Freeze the resolved output path before dispatch; revalidate in the command handler.\n            request.value=resolved;\n            pendingFile=request;filePending=true;\n            if(host&&::PostMessageW(host,CommandMessage,request.command,0))ImGui::CloseCurrentPopup();\n            else {filePending=false;fileError=\"Could not queue file operation.\";}\n        }\n    }\n    ImGui::EndDisabled();\n    ImGui::SameLine();\n    if(ImGui::Button(\"Cancel\",ImVec2(130,0)))ImGui::CloseCurrentPopup();\n    ImGui::EndPopup();\n}\nvoid post(Command c,LPARAM value=0) {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    if(c==NewMap){newMapRequested=true;return;}",
    "new": "    if(c==NewMap){newMapRequested=true;return;}\n    if(c==OpenMap||c==FileExportMdc){fileDialogCommand=c;fileDialogRequested=true;return;}"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool TakeNewMapRequest(NewMapRequest& request){",
    "new": "bool TakeMapFileRequest(Command command,MapFileRequest& request){\n    if(!filePending||pendingFile.command!=command)return false;\n    request=pendingFile;filePending=false;pendingFile=MapFileRequest{};return true;\n}\nbool ValidateMapFileRequest(const MapFileRequest& request,std::string& resolved,std::string& error){\n    return validateFile(request,resolved,error);\n}\nvoid SetMapFileStatus(const char* status){fileStatus=status?status:\"\";}\nbool TakeNewMapRequest(NewMapRequest& request){"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void Shutdown() {",
    "new": "void Shutdown() {\n    fileDialogRequested=false;filePending=false;pendingFile=MapFileRequest{};mapCandidates.clear();fileError.clear();fileStatus.clear();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "item(\"Save map\",SaveMap,ready);ImGui::EndMenu();",
    "new": "item(\"Save map\",SaveMap,ready);item(\"Export legacy collision (.mdc)\",FileExportMdc,ready);ImGui::EndMenu();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    if(!playing)newMapDialog();",
    "new": "    if(!playing){\n        newMapDialog();\n        mapFileDialog(ready,!scene||scene->PlaytestPreparing(),map?map->GetCollisionOverlayGeneration():0);\n    }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        button(\"File settings\",MapFile);",
    "new": "        button(\"Export legacy collision (.mdc)\",FileExportMdc,ready);\n        if(!fileStatus.empty())ImGui::TextWrapped(\"%s\",fileStatus.c_str());\n        button(\"Remaining legacy file tools\",MapFile);"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case OpenMap:showMapPage(IDC_MAP_TAB_FILE);fileAction(IDC_MAP_FILE_LOAD);hideMapPage();return;\n        case SaveMap:if(ready)fileAction(IDC_MAP_FILE_SAVE);return;",
    "new": "        case OpenMap:\n        case FileExportMdc:{\n            MapFileRequest request;\n            if(!TakeMapFileRequest(static_cast<Command>(command),request))return;\n            if(!map||!scene||scene->PlaytestPreparing()||\n                request.generation!=map->GetCollisionOverlayGeneration()){\n                SetMapFileStatus(\"File operation canceled: map or physics state changed.\");return;\n            }\n            std::string resolved,error;\n            if(!ValidateMapFileRequest(request,resolved,error)){SetMapFileStatus(error.c_str());return;}\n            if(command==FileExportMdc){\n                if(!ready){SetMapFileStatus(\"No map loaded.\");return;}\n                map->SaveCollisionData(resolved.c_str());\n                // Existing backend returns void; do not report success without its result.\n                SetMapFileStatus(\"Legacy collision export returned. Check editor log for result.\");return;\n            }\n            auto* view=static_cast<CWorldEditorView*>(GetActiveView());\n            if(!view){SetMapFileStatus(\"No active editor viewport.\");return;}\n            scene->ModernCancelObjectGesture();\n            if(ready)map->EditingEnd();\n            doc->SetActiveMode(ID_VIEW_MAP);\n            doc->SetEditingMapAttribute(false);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_NONE);\n            // Do not call showMapPage: it briefly exposes legacy MFC UI and steals input.\n            if(!map->LoadMap(resolved)){\n                SetMapFileStatus(\"Map load failed. Check editor log; the previous map may have been cleared.\");\n                return;\n            }\n            const UINT tabs[]={IDC_MAP_TAB_FILE,IDC_MAP_TAB_TERRAIN,IDC_MAP_TAB_OBJECT,IDC_MAP_TAB_ENVIRONMENT,IDC_MAP_TAB_ATTRIBUTE};\n            for(UINT tab:tabs)m_wndMapCtrlBar.m_pageTab.CheckDlgButton(tab,tab==IDC_MAP_TAB_FILE?BST_CHECKED:BST_UNCHECKED);\n            ShowControlBar(&m_wndObjectCtrlBar,FALSE,FALSE);\n            ShowControlBar(&m_wndEffectCtrlBar,FALSE,FALSE);\n            ShowControlBar(&m_wndFlyCtrlBar,FALSE,FALSE);\n            hideMapPage();\n            view->UpdateTargetPosition(0.0f,0.0f);\n            // Keep legacy load notification for the still-retained portal and fallback UI.\n            RunLoadMapEvent();m_wndMapCtrlBar.m_pageFile.UpdateUI();\n            SetMapFileStatus(\"Map loaded.\");\n            // Preserve auto-prepare behavior from install-asset-workspace.\n            if(map->IsMapReady()&&map->IsAbsoluteObjectZ())scene->StartPlaytest(false,false);\n            return;\n        }\n        case SaveMap:{\n            if(!ready||!scene||scene->PlaytestPreparing()){\n                SetMapFileStatus(\"Save unavailable: load a map or finish physics preparation.\");return;\n            }\n            SetMapFileStatus(map->SaveMap()?\"Map saved.\":\"Map save failed. Check editor log.\");\n            return;\n        }"
  }
];
function regexFor(s){return new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&").replace(/\r?\n/g,"\\r?\\n"),"g");}
// install-editor-diagnostics wraps four widgets in the existing ModernUI.cpp.
// Accept exactly the original or that known transformed anchor, never a fuzzy match.
// A wrapped old anchor gets a wrapped replacement; mixed files are supported
// because earlier incremental stages may already have inserted unwrapped widgets.
function diagWidgets(s){return s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');}
function patchText(source,edit){
 const variants=[{old:edit.old,new:edit.new}];
 if(edit.path==='ModernUI/ModernUI.cpp'&&source.includes('AmphyEditorDiagUI::')){
    variants.push({old:diagWidgets(edit.old),new:diagWidgets(edit.new)});
 }
 function matches(key){
    const hits=new Map();
    for(const variant of variants)for(const m of source.matchAll(regexFor(variant[key]))){
        const id=m.index+':'+m[0].length;
        if(!hits.has(id))hits.set(id,{m,replacement:variant.new});
    }
    return [...hits.values()];
 }
 const before=matches('old'),after=matches('new');
 if(after.length===1&&(before.length===0||(before.length===1&&before[0].m.index>=after[0].m.index&&before[0].m.index+before[0].m[0].length<=after[0].m.index+after[0].m[0].length)))return source;
 if(before.length!==1||after.length!==0)throw Error("Missing/ambiguous W9 file anchor in "+edit.path+": "+edit.old.slice(0,100)+" (old matches "+before.length+", new matches "+after.length+")");
 const {m,replacement}=before[0], eol=m[0].includes("\r\n")||(!m[0].includes("\n")&&source.includes("\r\n"))?"\r\n":"\n";
 return source.slice(0,m.index)+replacement.replace(/\r?\n/g,eol)+source.slice(m.index+m[0].length);
}
function patchFiles(sources){const result={...sources};for(const e of edits){if(typeof result[e.path]!=="string")throw Error("Missing input "+e.path);result[e.path]=patchText(result[e.path],e);}return result;}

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
        throw Error('Usage: node tools/install-imgui-map-files.js <AC_work-editor-test> [--check | --restore <backup>]'); 
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    const editor=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-map-files-backup-'))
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
    // Fail closed on older stages; do not replay install-modern-ui over a working checkout.
    const scene=fs.readFileSync(path.join(editor,'Scene','SceneMap.h'),'latin1');
    const legacy=fs.readFileSync(path.join(editor,'DockingBar','MapFilePage.cpp'),'latin1');
    for(const token of ['ModernCancelObjectGesture','PlaytestPreparing','StartPlaytest(bool startAfterBuild'])
        if(!scene.includes(token))throw Error('Missing current prerequisite: '+token);
    if(!legacy.includes('StartPlaytest(false,false)'))throw Error('Missing asset-workspace map load auto-prepare stage');
    const entries=paths.map(p=>({path:p,file:editorPath(root,p)}));
    for(const e of entries)e.original=fs.readFileSync(e.file);
    const patched=patchFiles(Object.fromEntries(entries.map(e=>[e.path,e.original.toString('latin1')])));
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui map file workspace already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-map-files-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui map file workspace installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchText,patchFiles,edits};
if(require.main===module)main();
