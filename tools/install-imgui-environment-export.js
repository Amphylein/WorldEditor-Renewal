// GPL-3.0. W9 verified non-overwrite MSENV export.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "DataCtrl/MapManagerAccessor.h",
    "old": "        bool ModernApplyEnvironmentTextures(const std::string* original,const std::string* paths);",
    "new": "        bool ModernApplyEnvironmentTextures(const std::string* original,const std::string* paths);\n        bool ModernExportEnvironmentScript(const std::string& leaf,std::string& status);"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "#include \"../../EterLib/ResourceManager.h\"",
    "new": "#include \"../../EterLib/ResourceManager.h\"\n#include \"../../GameLib/MapUtil.h\"\n#include \"SafeFileOutput.h\"\n#include <sstream>\n#include <locale>\n#include <iomanip>\n#include <limits>\n#include <stdexcept>\n#include <cctype>"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "bool CMapManagerAccessor::ModernReadEnvironmentGroup(unsigned group,float* values) const",
    "new": "namespace {\nstd::string ModernEnvironmentScriptBytes(const TEnvironmentData& d)\n{\n    if(!ModernSkyLayoutValid(d,true))throw std::runtime_error(\"Inconsistent sky gradient layout.\");\n    std::ostringstream s;\n    s.imbue(std::locale::classic());\n    s<<std::setprecision(std::numeric_limits<float>::max_digits10);\n    auto scalar=[&](float v){\n        if(!std::isfinite(v))throw std::runtime_error(\"Environment contains a nonfinite value.\");\n        s<<v;\n    };\n    auto flag=[&](const char* name,BOOL value){s<<name<<\" \"<<(value?1:0)<<\"\\n\";};\n    auto number=[&](const char* name,float value){s<<name<<\" \";scalar(value);s<<\"\\n\";};\n    auto vec2=[&](const char* name,const auto& v){s<<name<<\" \";scalar(v.x);s<<\" \";scalar(v.y);s<<\"\\n\";};\n    auto vec3=[&](const char* name,const auto& v){s<<name<<\" \";scalar(v.x);s<<\" \";scalar(v.y);s<<\" \";scalar(v.z);s<<\"\\n\";};\n    auto rgba=[&](const auto& c){scalar(c.r);s<<\" \";scalar(c.g);s<<\" \";scalar(c.b);s<<\" \";scalar(c.a);s<<\"\\n\";};\n    auto color=[&](const char* name,const auto& c){s<<name<<\" \";rgba(c);};\n    auto path=[&](const char* name,const std::string& value){\n        if(value.size()>=MAX_PATH||value.find('\"')!=std::string::npos||\n            std::any_of(value.begin(),value.end(),[](unsigned char c){return c<32;}))\n            throw std::runtime_error(\"Environment contains an unsupported texture path.\");\n        s<<name<<\" \\\"\"<<value<<\"\\\"\\n\";\n    };\n    auto group=[&](const char* name){s<<\"Group \"<<name<<\"\\n{\\n\";};\n    auto close=[&](){s<<\"}\\n\\n\";};\n    s<<\"ScriptType EnvrionmentData\\nScriptVersion 1.0000\\n\";\n    flag(\"Reserved\",d.bReserve);\n    group(\"DirectionalLight\");\n    vec3(\"Direction\",d.DirLights[ENV_DIRLIGHT_BACKGROUND].Direction);\n    for(unsigned i=0;i<ENV_DIRLIGHT_NUM;++i){\n        group(i==ENV_DIRLIGHT_BACKGROUND?\"Background\":\"Character\");\n        flag(\"Enable\",d.bDirLightsEnable[i]);\n        color(\"Diffuse\",d.DirLights[i].Diffuse);color(\"Ambient\",d.DirLights[i].Ambient);\n        close();\n    }\n    close();\n    group(\"Material\");color(\"Diffuse\",d.Material.Diffuse);color(\"Ambient\",d.Material.Ambient);color(\"Emissive\",d.Material.Emissive);close();\n    group(\"Fog\");flag(\"Enable\",d.bFogEnable);flag(\"IsDensity\",d.bDensityFog);\n    number(\"NearDistance\",d.m_fFogNearDistance);number(\"FarDistance\",d.m_fFogFarDistance);color(\"Color\",d.FogColor);close();\n    group(\"Filter\");flag(\"Enable\",d.bFilteringEnable);color(\"Color\",d.FilteringColor);\n    s<<\"AlphaSrc \"<<unsigned(d.byFilteringAlphaSrc)<<\"\\nAlphaDest \"<<unsigned(d.byFilteringAlphaDest)<<\"\\n\";close();\n    // Optional group understood by the companion loader patch. Older clients\n    // ignore it, as they did not load wind values at all.\n    group(\"Wind\");number(\"Strength\",d.fWindStrength);number(\"Random\",d.fWindRandom);close();\n    group(\"SkyBox\");flag(\"bTextureRenderMode\",d.bSkyBoxTextureRenderMode);vec3(\"Scale\",d.v3SkyBoxScale);\n    s<<\"GradientLevelUpper \"<<unsigned(d.bySkyBoxGradientLevelUpper)<<\"\\nGradientLevelLower \"<<unsigned(d.bySkyBoxGradientLevelLower)<<\"\\n\";\n    const char* names[]={\"FrontFaceFileName\",\"BackFaceFileName\",\"LeftFaceFileName\",\"RightFaceFileName\",\"TopFaceFileName\",\"BottomFaceFileName\"};\n    for(unsigned i=0;i<6;++i)path(names[i],d.strSkyBoxFaceFileName[i]);\n    vec2(\"CloudScale\",d.v2CloudScale);number(\"CloudHeight\",d.fCloudHeight);\n    vec2(\"CloudTextureScale\",d.v2CloudTextureScale);vec2(\"CloudSpeed\",d.v2CloudSpeed);\n    path(\"CloudTextureFileName\",d.strCloudTextureFileName);\n    s<<\"List CloudColor\\n{\\n\";rgba(d.CloudGradientColor.m_FirstColor);rgba(d.CloudGradientColor.m_SecondColor);s<<\"}\\n\";\n    if(!d.SkyBoxGradientColorVector.empty()){\n        s<<\"List Gradient\\n{\\n\";\n        for(const auto& item:d.SkyBoxGradientColorVector){rgba(item.m_FirstColor);rgba(item.m_SecondColor);}\n        s<<\"}\\n\";\n    }\n    close();\n    group(\"LensFlare\");flag(\"Enable\",d.bLensFlareEnable);color(\"BrightnessColor\",d.LensFlareBrightnessColor);\n    number(\"MaxBrightness\",d.fLensFlareMaxBrightness);flag(\"MainFlareEnable\",d.bMainFlareEnable);\n    path(\"MainFlareTextureFileName\",d.strMainFlareTextureFileName);number(\"MainFlareSize\",d.fMainFlareSize);close();\n    if(!s)throw std::runtime_error(\"Environment serialization failed.\");\n    return s.str();\n}\nbool ModernEnvironmentLeaf(const std::string& leaf){\n    if(leaf.empty()||leaf.size()>64||leaf.find_first_not_of(\"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-\")!=std::string::npos)return false;\n    std::string upper=leaf;\n    std::transform(upper.begin(),upper.end(),upper.begin(),[](unsigned char c){return static_cast<char>(std::toupper(c));});\n    return upper!=\"CON\"&&upper!=\"PRN\"&&upper!=\"AUX\"&&upper!=\"NUL\"&&\n        !(upper.size()==4&&(upper.compare(0,3,\"COM\")==0||upper.compare(0,3,\"LPT\")==0)&&upper[3]>='0'&&upper[3]<='9');\n}\nbool ModernEnvironmentDirectory(const std::filesystem::path& path){\n    const DWORD flags=::GetFileAttributesW(path.c_str());\n    return flags!=INVALID_FILE_ATTRIBUTES&&(flags&FILE_ATTRIBUTE_DIRECTORY)&&!(flags&FILE_ATTRIBUTE_REPARSE_POINT);\n}\nstruct ModernEnvironmentStage {\n    std::filesystem::path path;\n    bool owned=false;\n    ~ModernEnvironmentStage(){if(owned)::DeleteFileW(path.c_str());}\n};\n}\nbool CMapManagerAccessor::ModernExportEnvironmentScript(const std::string& leaf,std::string& status)\n{\n    try{\n        if(!IsMapReady()||!ModernEnvironmentLeaf(leaf))throw std::runtime_error(\"Load a map and enter a plain filename without extension.\");\n        const std::filesystem::path root=L\"D:/ymir work/environment\";\n        if(!ModernEnvironmentDirectory(root.parent_path())||!ModernEnvironmentDirectory(root))\n            throw std::runtime_error(\"Environment folder missing or a reparse point.\");\n        const auto target=root/(leaf+\".msenv\");\n        if(::GetFileAttributesW(target.c_str())!=INVALID_FILE_ATTRIBUTES||::GetLastError()!=ERROR_FILE_NOT_FOUND)\n            throw std::runtime_error(\"Destination already exists or is unavailable; choose a different name.\");\n        const auto bytes=ModernEnvironmentScriptBytes(m_EnvironmentData);\n        if(bytes.empty()||bytes.size()>1024*1024)throw std::runtime_error(\"Environment script size unsupported.\");\n        // Stage under a fresh filename, round-trip using the native parser, then\n        // publish with a no-replace rename. Original scripts remain untouched.\n        ModernEnvironmentStage stage;\n        stage.path=root/(\"amphy-preview-\"+std::to_string(::GetCurrentProcessId())+\"-\"+std::to_string(::GetTickCount64())+\".msenv\");\n        AmphyEditor::SafeFileOutput output(stage.path);\n        if(!output.Get()||fwrite(bytes.data(),1,bytes.size(),output.Get())!=bytes.size()||!output.Commit(false))\n            throw std::runtime_error(\"Could not write staging environment.\");\n        stage.owned=true;\n        TEnvironmentData verified{};\n        Environment_Init(verified);\n        const auto stageName=stage.path.string();\n        if(!LoadEnvironmentData(stageName.c_str(),&verified)||ModernEnvironmentScriptBytes(verified)!=bytes)\n            throw std::runtime_error(\"Native MSENV round-trip failed; original and destination untouched.\");\n        if(!::MoveFileExW(stage.path.c_str(),target.c_str(),MOVEFILE_WRITE_THROUGH))\n            throw std::runtime_error(\"Could not publish new environment without overwriting.\");\n        stage.owned=false;\n        status=\"Exported \"+target.string();\n        return true;\n    }catch(const std::exception& e){status=std::string(\"Environment export failed: \")+e.what();return false;}\n}\n\nbool CMapManagerAccessor::ModernReadEnvironmentGroup(unsigned group,float* values) const"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "    if(sky&&!ModernSkyLayoutValid(d,d.bSkyBoxTextureRenderMode!=0))return false;",
    "new": "    // Permit staging six face paths for a zero-gradient diffuse sky.\n    if(sky&&!ModernSkyLayoutValid(d,true))return false;"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "    if(sky)RefreshSkyBox();",
    "new": "    if(sky&&ModernSkyLayoutValid(d,d.bSkyBoxTextureRenderMode!=0))RefreshSkyBox();"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "void CMapManagerAccessor::InitializeEnvironmentData()\n{",
    "new": "void CMapManagerAccessor::InitializeEnvironmentData()\n{\n    // Initialize every native field (including character light and Reserved).\n    m_EnvironmentData=TEnvironmentData{};\n    Environment_Init(m_EnvironmentData);"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "\t\tconst std::string& strEnvName = m_pMapAccessor->GetEnvironmentDataName();",
    "new": "        // Each map starts with its own defaults, not the previous map's environment.\n        InitializeEnvironmentData();\n\t\tconst std::string& strEnvName = m_pMapAccessor->GetEnvironmentDataName();"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "\tLoadEnvironmentData (c_szFileName, &m_EnvironmentData);",
    "new": "    // Parse into a fresh environment; do not partly mutate the live state on failure.\n    TEnvironmentData candidate{};\n    Environment_Init(candidate);\n    try{\n        if(LoadEnvironmentData(c_szFileName,&candidate)&&ModernSkyLayoutValid(candidate,true))\n            m_EnvironmentData=std::move(candidate);\n        else TraceError(\"Environment load refused: %s\",c_szFileName);\n    }catch(const std::exception& e){TraceError(\"Environment load failed: %s (%s)\",c_szFileName,e.what());}"
  },
  {
    "path": "../GameLib/MapUtil.cpp",
    "old": "\tif (textLoader.SetChildNode(\"skybox\"))",
    "new": "    // Optional wind group emitted by the modern editor; absent in legacy files.\n    if (textLoader.SetChildNode(\"wind\"))\n    {\n        textLoader.GetTokenFloat(\"strength\", &envData.fWindStrength);\n        textLoader.GetTokenFloat(\"random\", &envData.fWindRandom);\n        textLoader.SetParentNode();\n    }\n\n\tif (textLoader.SetChildNode(\"skybox\"))"
  },
  {
    "path": "../GameLib/MapUtil.cpp",
    "old": "\t\tif ( 0 == pTokenVectorCloudColor->size()%8)",
    "new": "\t\tif (pTokenVectorCloudColor->size()==8)"
  },
  {
    "path": "../GameLib/MapUtil.cpp",
    "old": "\t\tD3DVECTOR v3Dir;\n\t\ttextLoader.GetTokenDirection(\"direction\", &v3Dir);",
    "new": "\t\tD3DVECTOR v3Dir=envData.DirLights[ENV_DIRLIGHT_BACKGROUND].Direction;\n\t\ttextLoader.GetTokenDirection(\"direction\", &v3Dir);"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "void SetEnvironmentTextureStatus(const char* status);",
    "new": "void SetEnvironmentTextureStatus(const char* status);\ninline constexpr Command ExportEnvironmentScript=static_cast<Command>(0x5a09);\nstruct EnvironmentExportRequest {\n    unsigned long long generation=0;\n    std::string mapName,environmentName,newName;\n    bool assign=false;\n};\nbool TakeEnvironmentExportRequest(EnvironmentExportRequest& request);\nvoid SetEnvironmentExportStatus(const char* status);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void environmentEditor(CMapManagerAccessor* map,CSceneMap* scene,bool inMap){",
    "new": "EnvironmentExportRequest pendingEnvironmentExport;\nbool environmentExportPending=false,environmentAssignExport=false;\nchar environmentExportName[65]{};\nstd::string environmentExportStatus;\nvoid environmentExportPanel(unsigned long long generation,const std::string& mapName,const std::string& environmentName,bool disabled,bool draftChanges){\n    if(!ImGui::CollapsingHeader(\"Save environment as...\",ImGuiTreeNodeFlags_DefaultOpen))return;\n    ImGui::TextWrapped(\"Exports a new MSENV in D:/ymir work/environment. Original scripts are never replaced.\");\n    ImGui::InputText(\"New filename (without .msenv)\",environmentExportName,sizeof(environmentExportName));\n    ImGui::Checkbox(\"Assign new environment to current map\",&environmentAssignExport);\n    if(environmentAssignExport)ImGui::TextDisabled(\"Save Map afterwards to persist the new reference.\");\n    ImGui::TextDisabled(\"Only applied preview values are exported. Apply or reload other drafts first.\");\n    if(draftChanges)ImGui::TextWrapped(\"Unapplied or stale drafts exist.\");\n    ImGui::BeginDisabled(disabled||environmentExportPending||draftChanges||!environmentExportName[0]);\n    if(ImGui::Button(\"Export verified MSENV\")){\n        pendingEnvironmentExport={generation,mapName,environmentName,environmentExportName,environmentAssignExport};\n        environmentExportPending=true;\n        if(!host||!::PostMessageW(host,CommandMessage,ExportEnvironmentScript,0)){\n            environmentExportPending=false;environmentExportStatus=\"Could not queue environment export.\";\n        }\n    }\n    ImGui::EndDisabled();\n    if(!environmentExportStatus.empty())ImGui::TextWrapped(\"%s\",environmentExportStatus.c_str());\n}\nvoid environmentEditor(CMapManagerAccessor* map,CSceneMap* scene,bool inMap){"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::TextWrapped(\"Live preview only. Changes are not saved to the .msenv file by this panel.\");",
    "new": "        ImGui::TextWrapped(\"Apply live previews, then export a verified new MSENV. The original script is not overwritten.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        environmentTextureEditor(map,generation,name,file,disabled);\n        ImGui::EndDisabled();",
    "new": "        environmentTextureEditor(map,generation,name,file,disabled);\n        bool unapplied=false;\n        for(const auto& draft:environmentDrafts){\n            std::array<float,12> current{};\n            if(draft.values!=draft.original||!map->ModernReadEnvironmentGroup(draft.group,current.data())||current!=draft.original)unapplied=true;\n        }\n        std::array<std::string,8> currentPaths{};\n        if(!map->ModernReadEnvironmentTextures(currentPaths.data())||\n            currentPaths!=textureEnvironmentDraft.original||textureEnvironmentDraft.values!=textureEnvironmentDraft.original)unapplied=true;\n        environmentExportPanel(generation,name,file,disabled||environmentTexturesPending,unapplied);\n        ImGui::EndDisabled();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::TextDisabled(\"Sky gradient stops and script save/load are separate migration stages.\");",
    "new": "        ImGui::TextDisabled(\"Sky gradient stops and loading a different environment are still pending.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool Enabled() {",
    "new": "bool TakeEnvironmentExportRequest(EnvironmentExportRequest& request){\n    if(!environmentExportPending)return false;\n    request=pendingEnvironmentExport;pendingEnvironmentExport=EnvironmentExportRequest{};environmentExportPending=false;return true;\n}\nvoid SetEnvironmentExportStatus(const char* status){environmentExportStatus=status?status:\"\";}\nbool Enabled() {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    environmentTexturesPending=false;environmentTexturesReload=true;textureEnvironmentDraft={};pendingEnvironmentTextures={};environmentTexturePaths={};environmentTexturesStatus.clear();",
    "new": "    environmentTexturesPending=false;environmentTexturesReload=true;textureEnvironmentDraft={};pendingEnvironmentTextures={};environmentTexturePaths={};environmentTexturesStatus.clear();\n    environmentExportPending=false;environmentAssignExport=false;pendingEnvironmentExport={};environmentExportName[0]=0;environmentExportStatus.clear();"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case ApplyEnvironmentTextures:{",
    "new": "        case ExportEnvironmentScript:{\n            EnvironmentExportRequest r;\n            if(!TakeEnvironmentExportRequest(r))return;\n            auto* outdoor=ready?map->GetMapOutdoorPtr():nullptr;\n            if(!ready||!scene||scene->PlaytestPreparing()||doc->GetActiveMode()!=ID_VIEW_MAP||!outdoor||\n                r.generation!=map->GetCollisionOverlayGeneration()||r.mapName!=outdoor->GetName()||\n                r.environmentName!=outdoor->GetEnvironmentDataName()){\n                SetEnvironmentExportStatus(\"Environment export canceled: map or editor state changed.\");return;\n            }\n            std::string status;\n            if(map->ModernExportEnvironmentScript(r.newName,status)&&r.assign){\n                outdoor->SetEnvironmentDataName(r.newName+\".msenv\");\n                status+=\". Assigned to current map; Save Map to persist the reference.\";\n            }\n            SetEnvironmentExportStatus(status.c_str());return;\n        }\n        case ApplyEnvironmentTextures:{"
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
        throw Error('Usage: node tools/install-imgui-environment-export.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-environment-export-backup-'))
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
    if(!sources['ModernUI/ModernUI.cpp'].includes('environmentTextureEditor(map,generation,name,file,disabled);')||
        !sources['MainFrm.cpp'].includes('case ApplyEnvironmentTextures:'))
        throw Error('Install W9 ImGui environment sky and previous stages first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui environment export already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-environment-export-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui environment export installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
