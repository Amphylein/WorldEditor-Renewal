// GPL-3.0. W9 property folder management.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "ModernUI/ModernUI.h",
    "old": "void SetEditorPropertyEditStatus(const char* status,bool refresh);",
    "new": "void SetEditorPropertyEditStatus(const char* status,bool refresh);\ninline constexpr Command ManagePropertyFolder=static_cast<Command>(0x5a06);\nstruct PropertyFolderRequest {\n    enum Action { Browse, Create, RemoveEmpty } action=Browse;\n    std::string folder,leaf;\n};\nbool TakePropertyFolderRequest(PropertyFolderRequest& request);\nvoid SetPropertyFolderResult(const std::string& folder,const std::vector<std::string>& children,const std::string& status);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void propertyCreationPanel(bool allowed){",
    "new": "// Relative directory names only. Disk I/O is deferred to the frame dispatcher.\nPropertyFolderRequest pendingFolder;\nbool folderPending=false,folderInitialized=false;\nstd::string propertyFolder,folderStatus;\nstd::vector<std::string> folderChildren;\nchar propertyFolderLeaf[65]{};\nbool folderRemoveConfirmed=false;\nvoid copyPropertyFolder(char* buffer,size_t length){\n    if(propertyFolder.size()<length)strcpy_s(buffer,length,propertyFolder.c_str());\n}\nvoid propertyFolderPanel(bool allowed){\n    if(!ImGui::CollapsingHeader(\"Property folders\"))return;\n    auto queue=[&](PropertyFolderRequest::Action action,const std::string& folder,const std::string& leaf){\n        pendingFolder={action,folder,leaf};folderPending=true;\n        folderRemoveConfirmed=false;\n        if(!host||!::PostMessageW(host,CommandMessage,ManagePropertyFolder,0)){\n            folderPending=false;folderStatus=\"Could not queue folder operation.\";\n        }\n    };\n    if(allowed&&!folderInitialized&&!folderPending){\n        folderInitialized=true;queue(PropertyFolderRequest::Browse,\"\",\"\");\n    }\n    ImGui::TextWrapped(\"Property/%s\",propertyFolder.c_str());\n    ImGui::BeginDisabled(!allowed||folderPending);\n    if(ImGui::Button(\"Refresh folders\"))queue(PropertyFolderRequest::Browse,propertyFolder,\"\");\n    ImGui::SameLine();\n    ImGui::BeginDisabled(propertyFolder.empty());\n    if(ImGui::Button(\"Parent folder\")){\n        const auto slash=propertyFolder.find_last_of('/');\n        queue(PropertyFolderRequest::Browse,slash==std::string::npos?\"\":propertyFolder.substr(0,slash),\"\");\n    }\n    ImGui::EndDisabled();\n    if(ImGui::BeginChild(\"##propertyFolders\",ImVec2(0,112),ImGuiChildFlags_Borders)){\n        for(const auto& child:folderChildren){\n            ImGui::PushID(child.c_str());\n            if(ImGui::Selectable(child.c_str(),false))queue(PropertyFolderRequest::Browse,propertyFolder.empty()?child:propertyFolder+\"/\"+child,\"\");\n            ImGui::PopID();\n        }\n    }\n    ImGui::EndChild();\n    ImGui::InputText(\"New subfolder\",propertyFolderLeaf,sizeof(propertyFolderLeaf));\n    ImGui::BeginDisabled(!propertyFolderLeaf[0]);\n    if(ImGui::Button(\"Create subfolder\"))queue(PropertyFolderRequest::Create,propertyFolder,propertyFolderLeaf);\n    ImGui::EndDisabled();\n    ImGui::BeginDisabled(propertyFolder.empty());\n    ImGui::Checkbox(\"Confirm removal of current empty folder\",&folderRemoveConfirmed);\n    ImGui::BeginDisabled(!folderRemoveConfirmed);\n    if(ImGui::Button(\"Remove empty folder\"))queue(PropertyFolderRequest::RemoveEmpty,propertyFolder,\"\");\n    ImGui::EndDisabled();\n    ImGui::EndDisabled();\n    ImGui::EndDisabled();\n    ImGui::TextDisabled(\"New properties and variants default to this folder.\");\n    if(!folderStatus.empty())ImGui::TextWrapped(\"%s\",folderStatus.c_str());\n}\nvoid propertyCreationPanel(bool allowed){"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        propertyDraft=EditorPropertyRequest{};",
    "new": "        propertyDraft=EditorPropertyRequest{};\n        copyPropertyFolder(propertyDraft.folder,sizeof(propertyDraft.folder));"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    propertyEditDraft=std::move(r);",
    "new": "    if(duplicate)copyPropertyFolder(r.folder,sizeof(r.folder));\n    propertyEditDraft=std::move(r);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        propertyCreationPanel(inMap&&scene&&!scene->PlaytestPreparing());",
    "new": "        propertyFolderPanel(inMap&&scene&&!scene->PlaytestPreparing());\n        propertyCreationPanel(inMap&&scene&&!scene->PlaytestPreparing());"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool Enabled() {",
    "new": "bool TakePropertyFolderRequest(PropertyFolderRequest& request){\n    if(!folderPending)return false;\n    request=pendingFolder;pendingFolder=PropertyFolderRequest{};folderPending=false;return true;\n}\nvoid SetPropertyFolderResult(const std::string& folder,const std::vector<std::string>& children,const std::string& status){\n    propertyFolder=folder;folderChildren=children;folderStatus=status;folderRemoveConfirmed=false;\n}\nbool Enabled() {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    propertyEditPending=false;propertyEditDraft=EditorPropertyEditRequest{};pendingPropertyEdit=EditorPropertyEditRequest{};propertyEditStatus.clear();",
    "new": "    propertyEditPending=false;propertyEditDraft=EditorPropertyEditRequest{};pendingPropertyEdit=EditorPropertyEditRequest{};propertyEditStatus.clear();\n    folderPending=false;folderInitialized=false;pendingFolder=PropertyFolderRequest{};propertyFolder.clear();folderChildren.clear();folderStatus.clear();folderRemoveConfirmed=false;propertyFolderLeaf[0]=0;"
  },
  {
    "path": "MainFrm.cpp",
    "old": "void CMainFrame::ModernCollectAssets(std::vector<AmphyUI::Asset>& result)",
    "new": "namespace {\nnamespace PropertyFolders {\nstd::string resolve(const std::string& folder){\n    std::string full=\"property\";\n    if(!PropertyCreation::plainDirectory(full))throw std::runtime_error(\"Property root missing or reparse point.\");\n    if(folder.size()>=MAX_PATH-16)throw std::runtime_error(\"Folder path too long.\");\n    if(folder.empty())return full;\n    size_t start=0;\n    for(;;){\n        const auto slash=folder.find('/',start);\n        const auto part=folder.substr(start,slash==std::string::npos?slash:slash-start);\n        if(!PropertyCreation::validComponent(part))throw std::runtime_error(\"Unsupported folder component.\");\n        full+=\"/\"+part;\n        if(!PropertyCreation::plainDirectory(full))throw std::runtime_error(\"Folder missing or reparse point.\");\n        if(slash==std::string::npos)break;\n        start=slash+1;\n    }\n    return full;\n}\nvoid browse(const std::string& folder,const std::string& message){\n    const auto full=resolve(folder);\n    std::vector<std::string> children;\n    std::error_code ec;\n    std::filesystem::directory_iterator it(full,ec),end;\n    unsigned scanned=0;\n    for(;!ec&&it!=end&&scanned<20000;it.increment(ec),++scanned){\n        const auto leaf=it->path().filename().string();\n        if(PropertyCreation::validComponent(leaf)&&PropertyCreation::plainDirectory(full+\"/\"+leaf))\n            children.push_back(leaf);\n        if(children.size()>=2000)break;\n    }\n    if(ec)throw std::runtime_error(\"Folder enumeration failed: \"+ec.message());\n    std::sort(children.begin(),children.end());\n    AmphyUI::SetPropertyFolderResult(folder,children,message+(scanned>=20000||children.size()>=2000?\" (display limit reached)\":\"\"));\n}\nvoid run(const AmphyUI::PropertyFolderRequest& request){\n    std::string folder=request.folder;\n    try{\n        const auto full=resolve(folder);\n        if(request.action==AmphyUI::PropertyFolderRequest::Create){\n            if(!PropertyCreation::validComponent(request.leaf))throw std::runtime_error(\"Invalid subfolder name.\");\n            const auto target=full+\"/\"+request.leaf;\n            if(target.size()>=MAX_PATH||!::CreateDirectoryA(target.c_str(),nullptr))\n                throw std::runtime_error(\"Could not create subfolder (already exists or unavailable).\");\n            browse(folder,\"Created \"+target);\n        }else if(request.action==AmphyUI::PropertyFolderRequest::RemoveEmpty){\n            if(folder.empty())throw std::runtime_error(\"Property root cannot be removed.\");\n            // RemoveDirectory refuses non-empty folders; no recursive deletion.\n            if(!::RemoveDirectoryA(full.c_str()))throw std::runtime_error(\"Folder is not empty or cannot be removed.\");\n            const auto slash=folder.find_last_of('/');\n            folder=slash==std::string::npos?\"\":folder.substr(0,slash);\n            browse(folder,\"Removed empty folder.\");\n        }else if(request.action==AmphyUI::PropertyFolderRequest::Browse)browse(folder,\"\");\n        else throw std::runtime_error(\"Unknown folder operation.\");\n    }catch(const std::exception& e){\n        const std::string status=e.what();\n        try{browse(folder,status);}\n        catch(...){try{browse(\"\",status);}catch(...){AmphyUI::SetPropertyFolderResult(\"\",{},status);}}\n    }\n}\n}\n}\nvoid CMainFrame::ModernCollectAssets(std::vector<AmphyUI::Asset>& result)"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case SaveEditorPropertyEdit:{",
    "new": "        case ManagePropertyFolder:{\n            PropertyFolderRequest request;\n            if(!TakePropertyFolderRequest(request))return;\n            if(!scene||scene->PlaytestPreparing()||doc->GetActiveMode()!=ID_VIEW_MAP){\n                SetPropertyFolderResult(\"\",{},\"Folder operation canceled: editor state changed.\");return;\n            }\n            PropertyFolders::run(request);return;\n        }\n        case SaveEditorPropertyEdit:{"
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
        throw Error('Usage: node tools/install-imgui-property-folders.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-property-folders-backup-'))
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
    if(!sources['ModernUI/ModernUI.cpp'].includes('propertyInspector(inMap&&scene')||
        !sources['MainFrm.cpp'].includes('case SaveEditorPropertyEdit:'))
        throw Error('Install W9 ImGui property edit and previous stages first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui property folders already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-property-folders-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui property folders installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
