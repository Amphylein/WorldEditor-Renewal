// GPL-3.0. W9 safe sky gradient editing and independent environment drafts.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "DataCtrl/MapManagerAccessor.h",
    "old": "#include \"../../GameLib/MonsterAreaInfo.h\"",
    "new": "#include \"../../GameLib/MonsterAreaInfo.h\"\n#include <array>"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.h",
    "old": "        bool ModernExportEnvironmentScript(const std::string& leaf,std::string& status);",
    "new": "        bool ModernExportEnvironmentScript(const std::string& leaf,std::string& status);\n        bool ModernReadEnvironmentGradient(unsigned& upper,unsigned& lower,std::vector<std::array<float,8>>& colors) const;\n        bool ModernApplyEnvironmentGradient(unsigned oldUpper,unsigned oldLower,const std::vector<std::array<float,8>>& oldColors,\n            unsigned upper,unsigned lower,const std::vector<std::array<float,8>>& colors);"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "bool CMapManagerAccessor::ModernReadEnvironmentGroup(unsigned group,float* values) const",
    "new": "bool CMapManagerAccessor::ModernReadEnvironmentGradient(unsigned& upper,unsigned& lower,std::vector<std::array<float,8>>& colors) const\n{\n    const auto& d=m_EnvironmentData;\n    if(!ModernSkyLayoutValid(d,true))return false;\n    upper=d.bySkyBoxGradientLevelUpper;lower=d.bySkyBoxGradientLevelLower;\n    colors.clear();colors.reserve(d.SkyBoxGradientColorVector.size());\n    for(const auto& item:d.SkyBoxGradientColorVector){\n        const auto& a=item.m_FirstColor;const auto& b=item.m_SecondColor;\n        colors.push_back({a.r,a.g,a.b,a.a,b.r,b.g,b.b,b.a});\n    }\n    return true;\n}\nbool CMapManagerAccessor::ModernApplyEnvironmentGradient(unsigned oldUpper,unsigned oldLower,\n    const std::vector<std::array<float,8>>& oldColors,unsigned upper,unsigned lower,const std::vector<std::array<float,8>>& colors)\n{\n    if(!IsMapReady()||!m_pMapAccessor||upper>255||lower>255||upper+lower>255||\n        colors.empty()||colors.size()!=upper+lower)return false;\n    unsigned a=0,b=0;std::vector<std::array<float,8>> current;\n    if(!ModernReadEnvironmentGradient(a,b,current)||a!=oldUpper||b!=oldLower||current!=oldColors)return false;\n    for(const auto& row:colors)for(float value:row)\n        if(!std::isfinite(value)||value<0.f||value>1.f)return false;\n    auto& d=m_EnvironmentData;\n    if(d.bSkyBoxTextureRenderMode)\n        for(const auto& path:d.strSkyBoxFaceFileName)if(!ModernEnvironmentImage(path))return false;\n    std::vector<TGradientColor> staged(colors.size());\n    for(size_t i=0;i<colors.size();++i){\n        auto& first=staged[i].m_FirstColor;auto& second=staged[i].m_SecondColor;const auto& c=colors[i];\n        first.r=c[0];first.g=c[1];first.b=c[2];first.a=c[3];\n        second.r=c[4];second.g=c[5];second.b=c[6];second.a=c[7];\n    }\n    // Allocate and validate first; never use the legacy out-of-bounds insert routines.\n    d.SkyBoxGradientColorVector.swap(staged);\n    d.bySkyBoxGradientLevelUpper=static_cast<BYTE>(upper);\n    d.bySkyBoxGradientLevelLower=static_cast<BYTE>(lower);\n    RefreshEnvironmentData();RefreshSkyBox();return true;\n}\n\nbool CMapManagerAccessor::ModernReadEnvironmentGroup(unsigned group,float* values) const"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "void SetEnvironmentExportStatus(const char* status);",
    "new": "void SetEnvironmentExportStatus(const char* status);\ninline constexpr Command ApplyEnvironmentGradient=static_cast<Command>(0x5a0a);\nstruct EnvironmentGradientRequest {\n    unsigned long long generation=0;\n    std::string mapName,environmentName;\n    unsigned originalUpper=0,originalLower=0,upper=0,lower=0;\n    std::vector<std::array<float,8>> original,colors;\n};\nbool TakeEnvironmentGradientRequest(EnvironmentGradientRequest& request);\nvoid SetEnvironmentGradientStatus(const char* status,bool refresh=false);"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "void SetEnvironmentPreviewStatus(const char* status);",
    "new": "void SetEnvironmentPreviewStatus(const char* status,bool refresh=false);"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "void SetEnvironmentTextureStatus(const char* status);",
    "new": "void SetEnvironmentTextureStatus(const char* status,bool refresh=false);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "std::array<EnvironmentPreviewRequest,10> environmentDrafts{};",
    "new": "std::array<EnvironmentPreviewRequest,10> environmentDrafts{};\nint environmentRefreshGroup=-1,environmentLastGroup=-1;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void environmentEditor(CMapManagerAccessor* map,CSceneMap* scene,bool inMap){",
    "new": "EnvironmentGradientRequest environmentGradientDraft,pendingEnvironmentGradient;\nbool environmentGradientPending=false,environmentGradientReload=true,environmentGradientValid=false;\nint environmentGradientSelected=0;\nstd::string environmentGradientStatus;\nbool environmentGradientEditor(CMapManagerAccessor* map,unsigned long long generation,const std::string& name,const std::string& file,bool disabled){\n    auto& d=environmentGradientDraft;\n    auto reload=[&](){\n        d=EnvironmentGradientRequest{};d.generation=generation;d.mapName=name;d.environmentName=file;\n        environmentGradientValid=map->ModernReadEnvironmentGradient(d.originalUpper,d.originalLower,d.original);\n        d.upper=d.originalUpper;d.lower=d.originalLower;d.colors=d.original;\n        environmentGradientSelected=0;environmentGradientReload=false;\n    };\n    if(environmentGradientReload||d.generation!=generation||d.mapName!=name||d.environmentName!=file)reload();\n    unsigned upper=0,lower=0;std::vector<std::array<float,8>> current;\n    const bool same=environmentGradientValid&&map->ModernReadEnvironmentGradient(upper,lower,current)&&\n        upper==d.originalUpper&&lower==d.originalLower&&current==d.original;\n    auto changed=[&](){return d.upper!=d.originalUpper||d.lower!=d.originalLower||d.colors!=d.original;};\n    if(!ImGui::CollapsingHeader(\"Sky gradient bands\"))return !same||changed();\n    if(!environmentGradientValid)ImGui::TextDisabled(\"Invalid source layout. Reload a valid environment.\");\n    ImGui::Text(\"Upper: %u | Lower: %u | Total: %zu / 255\",d.upper,d.lower,d.colors.size());\n    ImGui::BeginDisabled(disabled||!same||environmentGradientPending);\n    auto add=[&](bool upperBand){\n        const size_t index=upperBand?d.upper:d.colors.size();\n        const std::array<float,8> initial={.4f,.65f,.9f,1.f,.75f,.85f,.95f,1.f};\n        const auto color=d.colors.empty()?initial:d.colors[index?index-1:0];\n        d.colors.insert(d.colors.begin()+index,color);\n        if(upperBand)++d.upper;else ++d.lower;\n        environmentGradientSelected=static_cast<int>(index);\n    };\n    ImGui::BeginDisabled(d.colors.size()>=255);\n    if(ImGui::Button(\"Add upper band\"))add(true);\n    ImGui::SameLine();\n    if(ImGui::Button(\"Add lower band\"))add(false);\n    ImGui::EndDisabled();\n    if(!d.colors.empty()){\n        environmentGradientSelected=(std::max)(0,(std::min)(environmentGradientSelected,static_cast<int>(d.colors.size())-1));\n        const auto index=static_cast<unsigned>(environmentGradientSelected);\n        const auto caption=std::string(index<d.upper?\"Upper \":\"Lower \")+std::to_string(index<d.upper?index+1:index-d.upper+1);\n        if(ImGui::BeginCombo(\"Band\",caption.c_str())){\n            for(unsigned i=0;i<d.colors.size();++i){\n                const auto label=std::string(i<d.upper?\"Upper \":\"Lower \")+std::to_string(i<d.upper?i+1:i-d.upper+1);\n                ImGui::PushID(static_cast<int>(i));\n                if(ImGui::Selectable(label.c_str(),environmentGradientSelected==static_cast<int>(i)))environmentGradientSelected=static_cast<int>(i);\n                ImGui::PopID();\n            }\n            ImGui::EndCombo();\n        }\n        auto& color=d.colors[static_cast<size_t>(environmentGradientSelected)];\n        ImGui::ColorEdit4(\"First color\",color.data());\n        ImGui::ColorEdit4(\"Second color\",color.data()+4);\n        ImGui::BeginDisabled(d.colors.size()<=1);\n        if(ImGui::Button(\"Remove selected band\")){\n            const auto selected=static_cast<unsigned>(environmentGradientSelected);\n            if(selected<d.upper)--d.upper;else --d.lower;\n            d.colors.erase(d.colors.begin()+selected);\n            environmentGradientSelected=(std::min)(environmentGradientSelected,static_cast<int>(d.colors.size())-1);\n        }\n        ImGui::EndDisabled();\n    }else ImGui::TextDisabled(\"Add a band to create a diffuse sky.\");\n    ImGui::BeginDisabled(!changed()||d.colors.empty());\n    if(ImGui::Button(\"Apply gradient preview\")){\n        pendingEnvironmentGradient=d;environmentGradientPending=true;\n        if(!host||!::PostMessageW(host,CommandMessage,ApplyEnvironmentGradient,0)){\n            environmentGradientPending=false;environmentGradientStatus=\"Could not queue gradient preview.\";\n        }\n    }\n    ImGui::EndDisabled();ImGui::EndDisabled();\n    ImGui::SameLine();\n    if(ImGui::Button(\"Reload gradient\"))reload();\n    if(!same)ImGui::TextDisabled(\"Scene changed: reload gradient.\");\n    if(!environmentGradientStatus.empty())ImGui::TextWrapped(\"%s\",environmentGradientStatus.c_str());\n    return !same||changed();\n}\nvoid environmentEditor(CMapManagerAccessor* map,CSceneMap* scene,bool inMap){"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        const bool disabled=!inMap||scene->PlaytestPreparing()||environmentPending;",
    "new": "        const bool disabled=!inMap||scene->PlaytestPreparing()||environmentPending||environmentTexturesPending||environmentGradientPending||environmentExportPending;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        if(ImGui::Button(\"Reload controls from scene\"))environmentReload=true;",
    "new": "        if(ImGui::Button(\"Reload controls from scene\")){environmentReload=true;environmentTexturesReload=true;environmentGradientReload=true;}"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            if(environmentReload||d.generation!=generation||d.mapName!=name||d.environmentName!=file){",
    "new": "            if(environmentReload||environmentRefreshGroup==static_cast<int>(group)||d.generation!=generation||d.mapName!=name||d.environmentName!=file){"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        environmentReload=false;",
    "new": "        environmentReload=false;environmentRefreshGroup=-1;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        bool unapplied=false;",
    "new": "        bool unapplied=environmentGradientEditor(map,generation,name,file,disabled);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::TextDisabled(\"Sky gradient stops and loading a different environment are still pending.\");",
    "new": "        ImGui::TextDisabled(\"Loading a different environment is still pending.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    request=pendingEnvironment;pendingEnvironment=EnvironmentPreviewRequest{};environmentPending=false;return true;",
    "new": "    request=pendingEnvironment;environmentLastGroup=static_cast<int>(request.group);pendingEnvironment=EnvironmentPreviewRequest{};environmentPending=false;return true;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void SetEnvironmentPreviewStatus(const char* status){environmentStatus=status?status:\"\";environmentReload=true;}",
    "new": "void SetEnvironmentPreviewStatus(const char* status,bool refresh){environmentStatus=status?status:\"\";if(refresh)environmentRefreshGroup=environmentLastGroup;}"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void SetEnvironmentTextureStatus(const char* status){environmentTexturesStatus=status?status:\"\";environmentTexturesReload=true;}",
    "new": "void SetEnvironmentTextureStatus(const char* status,bool refresh){environmentTexturesStatus=status?status:\"\";if(refresh)environmentTexturesReload=true;}"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool Enabled() {",
    "new": "bool TakeEnvironmentGradientRequest(EnvironmentGradientRequest& request){\n    if(!environmentGradientPending)return false;\n    request=pendingEnvironmentGradient;pendingEnvironmentGradient=EnvironmentGradientRequest{};environmentGradientPending=false;return true;\n}\nvoid SetEnvironmentGradientStatus(const char* status,bool refresh){\n    environmentGradientStatus=status?status:\"\";if(refresh)environmentGradientReload=true;\n}\nbool Enabled() {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    environmentExportPending=false;environmentAssignExport=false;pendingEnvironmentExport={};environmentExportName[0]=0;environmentExportStatus.clear();",
    "new": "    environmentExportPending=false;environmentAssignExport=false;pendingEnvironmentExport={};environmentExportName[0]=0;environmentExportStatus.clear();\n    environmentRefreshGroup=-1;environmentLastGroup=-1;environmentGradientDraft={};pendingEnvironmentGradient={};environmentGradientPending=false;environmentGradientReload=true;environmentGradientValid=false;environmentGradientSelected=0;environmentGradientStatus.clear();"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case ExportEnvironmentScript:{",
    "new": "        case ApplyEnvironmentGradient:{\n            EnvironmentGradientRequest r;\n            if(!TakeEnvironmentGradientRequest(r))return;\n            auto* outdoor=ready?map->GetMapOutdoorPtr():nullptr;\n            if(!ready||!scene||scene->PlaytestPreparing()||doc->GetActiveMode()!=ID_VIEW_MAP||!outdoor||\n                r.generation!=map->GetCollisionOverlayGeneration()||r.mapName!=outdoor->GetName()||\n                r.environmentName!=outdoor->GetEnvironmentDataName()){\n                SetEnvironmentGradientStatus(\"Gradient preview expired: map or editor state changed.\");return;\n            }\n            const bool ok=map->ModernApplyEnvironmentGradient(r.originalUpper,r.originalLower,r.original,r.upper,r.lower,r.colors);\n            SetEnvironmentGradientStatus(ok?\"Sky gradient updated (not saved).\":\"Gradient refused: invalid layout, color or stale state.\",ok);\n            return;\n        }\n        case ExportEnvironmentScript:{"
  },
  {
    "path": "MainFrm.cpp",
    "old": "            SetEnvironmentPreviewStatus(ok?\"Live environment updated (not saved).\":\"Preview refused: invalid values or scene changed.\");",
    "new": "            SetEnvironmentPreviewStatus(ok?\"Live environment updated (not saved).\":\"Preview refused: invalid values or scene changed.\",ok);"
  },
  {
    "path": "MainFrm.cpp",
    "old": "            SetEnvironmentTextureStatus(ok?\"Environment textures updated (not saved).\":\"Preview refused: missing image, invalid sky layout or stale state.\");",
    "new": "            SetEnvironmentTextureStatus(ok?\"Environment textures updated (not saved).\":\"Preview refused: missing image, invalid sky layout or stale state.\",ok);"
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
        throw Error('Usage: node tools/install-imgui-environment-gradient.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-environment-gradient-backup-'))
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
    if(!sources['ModernUI/ModernUI.cpp'].includes('environmentExportPanel(generation,name,file,')||
        !sources['MainFrm.cpp'].includes('case ExportEnvironmentScript:'))
        throw Error('Install W9 ImGui environment export and previous stages first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui environment gradient already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-environment-gradient-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui environment gradient installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
