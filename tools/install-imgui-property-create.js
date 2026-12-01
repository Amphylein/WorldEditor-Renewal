// GPL-3.0. W9 native property creation.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "../GameLib/PropertyManager.h",
    "old": "        // Editor-only read snapshot traversal. No registry mutation in visitor.",
    "new": "        // File-mode editor only: insert a newly parsed property without replacing\n        // another registered CRC or touching the reserved CRC set.\n        bool CanInsertEditorProperty(DWORD crc) const {\n            return m_isFileMode&&crc!=0&&m_PropertyByCRCMap.find(crc)==m_PropertyByCRCMap.end()&&\n                m_ReservedCRCSet.find(crc)==m_ReservedCRCSet.end();\n        }\n        // Ownership transfers only on success. Caller validates the object's CRC.\n        bool InsertNewEditorProperty(DWORD crc,CProperty* property) {\n            return property&&CanInsertEditorProperty(crc)&&m_PropertyByCRCMap.emplace(crc,property).second;\n        }\n\n        // Editor-only read snapshot traversal. No registry mutation in visitor."
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "void SetTexturePaletteStatus(const char* status);",
    "new": "void SetTexturePaletteStatus(const char* status);\ninline constexpr Command CreateEditorProperty=static_cast<Command>(0x5a04);\nstruct EditorPropertyRequest {\n    char folder[MAX_PATH]{},name[65]{},resource[MAX_PATH]{};\n    int kind=0,treeSize=1000,treeVariance=0,playType=2;\n    float interval=10.f,intervalVariance=0.f,maxVolume=100.f;\n    bool shadow=true;\n};\nbool TakeEditorPropertyRequest(EditorPropertyRequest& request);\nvoid SetEditorPropertyStatus(const char* status,bool refresh);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void theme(HWND hwnd) {",
    "new": "// New property requests are values, not pointers into the property registry.\nEditorPropertyRequest propertyDraft,pendingProperty;\nbool propertyPending=false;\nstd::string propertyStatus;\nvoid propertyCreationPanel(bool allowed){\n    ImGui::BeginDisabled(!allowed||propertyPending);\n    if(ImGui::Button(\"Create property...\")){\n        propertyDraft=EditorPropertyRequest{};\n        ImGui::OpenPopup(\"Create editor property\");\n    }\n    ImGui::EndDisabled();\n    if(!propertyStatus.empty())ImGui::TextWrapped(\"%s\",propertyStatus.c_str());\n    if(ImGui::BeginPopupModal(\"Create editor property\",nullptr,ImGuiWindowFlags_AlwaysAutoResize)){\n        panelRect();\n        auto& d=propertyDraft;\n        const char* kinds[]={\"Building (.prb)\",\"Tree (.prt)\",\"Effect (.pre)\",\"Dungeon block (.prd)\",\"Ambience (.pra)\"};\n        ImGui::Combo(\"Type\",&d.kind,kinds,5);\n        ImGui::InputText(\"Existing folder under Property\",d.folder,sizeof(d.folder));\n        ImGui::TextDisabled(\"Empty folder means Property root. Use folder/subfolder.\");\n        ImGui::InputText(\"Property name\",d.name,sizeof(d.name));\n        ImGui::InputText(d.kind==4?\"Sound file path\":\"Resource file path\",d.resource,sizeof(d.resource));\n        if(d.kind==0)ImGui::Checkbox(\"Cast shadow\",&d.shadow);\n        if(d.kind==1){\n            ImGui::SliderInt(\"Tree size\",&d.treeSize,1,3000);\n            ImGui::SliderInt(\"Tree size variation\",&d.treeVariance,0,1000);\n        }\n        if(d.kind==4){\n            const char* modes[]={\"Once\",\"Step\",\"Loop\"};\n            ImGui::Combo(\"Play type\",&d.playType,modes,3);\n            ImGui::DragFloat(\"Interval (s)\",&d.interval,.1f,0.1f,86400.f,\"%.2f\",ImGuiSliderFlags_AlwaysClamp);\n            ImGui::DragFloat(\"Interval variation (s)\",&d.intervalVariance,.1f,0.f,86400.f,\"%.2f\",ImGuiSliderFlags_AlwaysClamp);\n            ImGui::SliderFloat(\"Max-volume area (%)\",&d.maxVolume,0.f,100.f);\n        }\n        ImGui::TextWrapped(\"Creates a new property and unique CRC. Existing files are never replaced. Model and collision files are not copied or generated here.\");\n        ImGui::BeginDisabled(!allowed||propertyPending||!d.name[0]||!d.resource[0]);\n        if(ImGui::Button(\"Create\",ImVec2(130,0))){\n            pendingProperty=d;propertyPending=true;\n            if(host&&::PostMessageW(host,CommandMessage,CreateEditorProperty,0))ImGui::CloseCurrentPopup();\n            else {propertyPending=false;propertyStatus=\"Could not queue property creation.\";}\n        }\n        ImGui::EndDisabled();\n        ImGui::SameLine();\n        if(ImGui::Button(\"Cancel\",ImVec2(130,0)))ImGui::CloseCurrentPopup();\n        ImGui::EndPopup();\n    }\n}\nvoid theme(HWND hwnd) {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool Enabled() {",
    "new": "bool TakeEditorPropertyRequest(EditorPropertyRequest& request){\n    if(!propertyPending)return false;\n    request=pendingProperty;pendingProperty=EditorPropertyRequest{};propertyPending=false;return true;\n}\nvoid SetEditorPropertyStatus(const char* status,bool refresh){\n    propertyStatus=status?status:\"\";\n    if(refresh)assetRefresh=true;\n}\nbool Enabled() {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        if(assetRefresh||ImGui::Button(\"Refresh catalogue\")){frame.ModernCollectAssets(assets);assetRefresh=false;}",
    "new": "        propertyCreationPanel(inMap&&scene&&!scene->PlaytestPreparing());\n        if(assetRefresh||ImGui::Button(\"Refresh catalogue\")){frame.ModernCollectAssets(assets);assetRefresh=false;}"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    palettePending=false;pendingPalette=TexturePaletteRequest{};paletteMap.clear();paletteSet.clear();paletteNames.clear();paletteSelected.fill(false);paletteStatus.clear();",
    "new": "    palettePending=false;pendingPalette=TexturePaletteRequest{};paletteMap.clear();paletteSet.clear();paletteNames.clear();paletteSelected.fill(false);paletteStatus.clear();\n    propertyPending=false;propertyDraft=EditorPropertyRequest{};pendingProperty=EditorPropertyRequest{};propertyStatus.clear();"
  },
  {
    "path": "MainFrm.cpp",
    "old": "#include \"../EterLib/ResourceManager.h\"",
    "new": "#include \"../EterLib/ResourceManager.h\"\n#include \"../GameLib/MapType.h\"\n#include \"DataCtrl/SafeFileOutput.h\"\n#include <memory>\n#include <sstream>\n#include <locale>\n#include <cmath>\n#include <cctype>\n#include <stdexcept>"
  },
  {
    "path": "MainFrm.cpp",
    "old": "void CMainFrame::ModernCollectAssets(std::vector<AmphyUI::Asset>& result)",
    "new": "namespace {\nnamespace PropertyCreation {\nbool validComponent(const std::string& value){\n    if(value.empty()||value.size()>64||value.find_first_not_of(\"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-\")!=std::string::npos)return false;\n    std::string upper=value;\n    std::transform(upper.begin(),upper.end(),upper.begin(),[](unsigned char c){return static_cast<char>(std::toupper(c));});\n    return upper!=\"CON\"&&upper!=\"PRN\"&&upper!=\"AUX\"&&upper!=\"NUL\"&&\n        !(upper.size()==4&&(upper.compare(0,3,\"COM\")==0||upper.compare(0,3,\"LPT\")==0)&&upper[3]>='0'&&upper[3]<='9');\n}\nbool plainDirectory(const std::string& path){\n    const DWORD flags=::GetFileAttributesA(path.c_str());\n    return flags!=INVALID_FILE_ATTRIBUTES&&(flags&FILE_ATTRIBUTE_DIRECTORY)&&!(flags&FILE_ATTRIBUTE_REPARSE_POINT);\n}\nstd::string propertyPath(const AmphyUI::EditorPropertyRequest& r,const char* extension){\n    const std::string name(r.name);\n    if(!validComponent(name))throw std::runtime_error(\"Invalid property name. Use letters, digits, underscore or hyphen.\");\n    std::string folder(r.folder),path=\"property\";\n    std::replace(folder.begin(),folder.end(),'\\\\','/');\n    if(!plainDirectory(path))throw std::runtime_error(\"Property root missing or a reparse point.\");\n    if(!folder.empty()){\n        size_t start=0;\n        for(;;){\n            const size_t slash=folder.find('/',start);\n            const auto part=folder.substr(start,slash==std::string::npos?slash:slash-start);\n            if(!validComponent(part))throw std::runtime_error(\"Invalid property folder component.\");\n            path+=\"/\"+part;\n            if(!plainDirectory(path))throw std::runtime_error(\"Folder must exist under Property and not be a reparse point.\");\n            if(slash==std::string::npos)break;\n            start=slash+1;\n        }\n    }\n    path+=\"/\"+name+extension;\n    if(path.size()>=MAX_PATH)throw std::runtime_error(\"Property path is too long.\");\n    char full[MAX_PATH]{};\n    const DWORD length=::GetFullPathNameA(path.c_str(),MAX_PATH,full,nullptr);\n    if(!length||length>=MAX_PATH)throw std::runtime_error(\"Absolute property path is too long.\");\n    const DWORD flags=::GetFileAttributesA(path.c_str());\n    if(flags!=INVALID_FILE_ATTRIBUTES||::GetLastError()!=ERROR_FILE_NOT_FOUND||\n        CResourceManager::Instance().IsFileExist(path.c_str()))\n        throw std::runtime_error(\"Property already exists, or its destination is unavailable.\");\n    return path;\n}\nstd::string resourcePath(const AmphyUI::EditorPropertyRequest& r){\n    std::string path(r.resource);\n    if(path.empty()||path.size()>=MAX_PATH||path.find('\"')!=std::string::npos||\n        std::any_of(path.begin(),path.end(),[](unsigned char c){return c<32;}))\n        throw std::runtime_error(\"Invalid resource path.\");\n    StringPath(path);\n    const auto ext=std::filesystem::path(path).extension().string();\n    const bool typeOk=r.kind==0||r.kind==3?_stricmp(ext.c_str(),\".gr2\")==0:\n        r.kind==1?_stricmp(ext.c_str(),\".spt\")==0:\n        r.kind==2?_stricmp(ext.c_str(),\".mse\")==0:\n        r.kind==4&&(_stricmp(ext.c_str(),\".wav\")==0||_stricmp(ext.c_str(),\".mp3\")==0);\n    if(!typeOk||!CResourceManager::Instance().IsFileExist(path.c_str()))\n        throw std::runtime_error(\"Resource is missing or has the wrong extension.\");\n    return path;\n}\nbool create(const AmphyUI::EditorPropertyRequest& r,std::string& status){\n    bool published=false;\n    try{\n        const char* types[]={\"Building\",\"Tree\",\"Effect\",\"DungeonBlock\",\"Ambience\"};\n        const char* extensions[]={\".prb\",\".prt\",\".pre\",\".prd\",\".pra\"};\n        const char* keys[]={\"buildingfile\",\"treefile\",\"effectfile\",\"dungeonblockfile\",\"ambiencesoundvector\"};\n        if(r.kind<0||r.kind>=5)throw std::runtime_error(\"Invalid property type.\");\n        if(r.kind==1&&(r.treeSize<1||r.treeSize>3000||r.treeVariance<0||r.treeVariance>1000))\n            throw std::runtime_error(\"Invalid tree parameters.\");\n        if(r.kind==4&&(r.playType<0||r.playType>2||!std::isfinite(r.interval)||!std::isfinite(r.intervalVariance)||\n            !std::isfinite(r.maxVolume)||r.interval<.1f||r.interval>86400.f||r.intervalVariance<0||\n            r.intervalVariance>r.interval||r.maxVolume<0||r.maxVolume>100.f))\n            throw std::runtime_error(\"Invalid ambience parameters (variation cannot exceed interval).\");\n        const auto path=propertyPath(r,extensions[r.kind]),resource=resourcePath(r);\n        auto& registry=CPropertyManager::Instance();\n        DWORD crc=0;\n        // The legacy property parser uses atoi. Choose a positive signed CRC\n        // for new entries, and verify exact round-trip before publishing.\n        for(unsigned i=0;i<64;++i){\n            const auto candidate=registry.GetUniqueCRC((path+\"#\"+std::to_string(i)).c_str());\n            if(candidate>0&&candidate<=0x7ffffffful&&registry.CanInsertEditorProperty(candidate)){crc=candidate;break;}\n        }\n        if(!crc)throw std::runtime_error(\"Could not allocate a unique file-mode property CRC.\");\n        std::ostringstream stream;\n        stream.imbue(std::locale::classic());\n        stream<<\"YPRT\\r\\n\"<<crc<<\"\\r\\n\";\n        auto field=[&](const char* key,const std::string& value){stream<<key<<\"\\t\\t\\\"\"<<value<<\"\\\"\\r\\n\";};\n        auto number=[&](const char* key,float value){\n            std::ostringstream n;n.imbue(std::locale::classic());n<<value;field(key,n.str());\n        };\n        field(\"propertytype\",types[r.kind]);field(\"propertyname\",r.name);field(keys[r.kind],resource);\n        if(r.kind==0)field(\"shadowflag\",r.shadow?\"1\":\"0\");\n        if(r.kind==1){number(\"treesize\",float(r.treeSize));number(\"treevariance\",float(r.treeVariance));}\n        if(r.kind==4){\n            const char* modes[]={\"ONCE\",\"STEP\",\"LOOP\"};\n            field(\"playtype\",modes[r.playType]);number(\"playinterval\",r.interval);\n            number(\"playintervalvariation\",r.intervalVariance);number(\"maxvolumeareapercentage\",r.maxVolume/100.f);\n        }\n        const auto bytes=stream.str();\n        auto property=std::make_unique<CProperty>(path.c_str());\n        if(!property->ReadFromMemory(bytes.data(),static_cast<int>(bytes.size()),path.c_str())||\n            property->GetCRC()!=crc)throw std::runtime_error(\"Native property parser rejected the staged data.\");\n        bool valid=false;\n        if(r.kind==0){prt::TPropertyBuilding d{};valid=prt::PropertyBuildingStringToData(property.get(),&d);}\n        else if(r.kind==1){prt::TPropertyTree d{};valid=prt::PropertyTreeStringToData(property.get(),&d);}\n        else if(r.kind==2){prt::TPropertyEffect d{};valid=prt::PropertyEffectStringToData(property.get(),&d);}\n        else if(r.kind==3){prt::TPropertyDungeonBlock d{};valid=prt::PropertyDungeonBlockStringToData(property.get(),&d);}\n        else {prt::TPropertyAmbience d{};valid=prt::PropertyAmbienceStringToData(property.get(),&d);}\n        if(!valid||!registry.CanInsertEditorProperty(crc))throw std::runtime_error(\"Native property schema or CRC validation failed.\");\n        AmphyEditor::SafeFileOutput out{std::filesystem::path(path)};\n        if(!out.Get()||fwrite(bytes.data(),1,bytes.size(),out.Get())!=bytes.size()||!out.Commit(false))\n            throw std::runtime_error(\"Could not publish property without overwriting an existing file.\");\n        published=true;\n        if(!registry.InsertNewEditorProperty(crc,property.get()))\n            throw std::runtime_error(\"File created but registry insertion refused. Restart before using it.\");\n        property.release();\n        status=\"Created \"+path+\" (CRC \"+std::to_string(crc)+\"). Refresh complete.\";\n        return true;\n    }catch(const std::exception& e){\n        status=(published?\"Property file published; inspect before retrying: \":\"Property creation failed: \")+std::string(e.what());\n        return false;\n    }\n}\n}\n}\nvoid CMainFrame::ModernCollectAssets(std::vector<AmphyUI::Asset>& result)"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case EditTerrainTexture:{",
    "new": "        case CreateEditorProperty:{\n            EditorPropertyRequest r;\n            if(!TakeEditorPropertyRequest(r))return;\n            if(!scene||scene->PlaytestPreparing()||doc->GetActiveMode()!=ID_VIEW_MAP){\n                SetEditorPropertyStatus(\"Property creation canceled: editor state changed.\",false);return;\n            }\n            std::string status;\n            const bool ok=PropertyCreation::create(r,status);\n            SetEditorPropertyStatus(status.c_str(),ok);\n            return;\n        }\n        case EditTerrainTexture:{"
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
        throw Error('Usage: node tools/install-imgui-property-create.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-property-create-backup-'))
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
    if(!sources['MainFrm.cpp'].includes('case PaintTexturePalette:')||
        !sources['ModernUI/ModernUI.cpp'].includes('texturePalette(map,scene);')||
        !sources['../GameLib/PropertyManager.h'].includes('VisitEditorProperties('))
        throw Error('Install W9 ImGui texture palette and previous stages first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui property creation already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-property-create-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui property creation installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
