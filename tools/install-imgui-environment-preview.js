// GPL-3.0. W9 native environment preview workspace.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "DataCtrl/MapManagerAccessor.h",
    "old": "\t\tvoid\t\t\t\tRefreshEnvironmentData();",
    "new": "\t\tvoid\t\t\t\tRefreshEnvironmentData();\n        // Presentation-only changes: no collision snapshot invalidation.\n        bool ModernReadEnvironmentGroup(unsigned group,float* values) const;\n        bool ModernApplyEnvironmentGroup(unsigned group,const float* original,const float* values);"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "#include \"MapAccessorOutdoor.h\"",
    "new": "#include \"MapAccessorOutdoor.h\"\n#include <algorithm>\n#include <cmath>"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "void CMapManagerAccessor::GetEnvironmentData (const TEnvironmentData** c_ppEnvironmentData)",
    "new": "// Read and validate only the explicitly selected group; do not copy the\n// complete environment (including texture paths or gradient arrays).\nbool CMapManagerAccessor::ModernReadEnvironmentGroup(unsigned group,float* values) const\n{\n    if(!values||group>=6)return false;\n    std::fill_n(values,12,0.f);\n    const auto& d=m_EnvironmentData;\n    auto rgba=[](float* out,const auto& c){out[0]=c.r;out[1]=c.g;out[2]=c.b;out[3]=c.a;};\n    switch(group){\n        case 0:{\n            const auto& light=d.DirLights[ENV_DIRLIGHT_BACKGROUND];\n            values[0]=d.bDirLightsEnable[ENV_DIRLIGHT_BACKGROUND]?1.f:0.f;\n            values[1]=light.Direction.x;values[2]=light.Direction.y;values[3]=light.Direction.z;\n            rgba(values+4,light.Diffuse);rgba(values+8,light.Ambient);break;\n        }\n        case 1:\n            rgba(values,d.Material.Diffuse);rgba(values+4,d.Material.Ambient);rgba(values+8,d.Material.Emissive);break;\n        case 2:\n            values[0]=d.bFogEnable?1.f:0.f;values[1]=d.bDensityFog?1.f:0.f;\n            values[2]=d.m_fFogNearDistance;values[3]=d.m_fFogFarDistance;\n            rgba(values+4,d.FogColor);break;\n        case 3:values[0]=d.bFilteringEnable?1.f:0.f;rgba(values+1,d.FilteringColor);break;\n        case 4:values[0]=d.fWindStrength;values[1]=d.fWindRandom;break;\n        case 5:values[0]=d.bLensFlareEnable?1.f:0.f;rgba(values+1,d.LensFlareBrightnessColor);\n            values[5]=d.fLensFlareMaxBrightness;values[6]=d.bMainFlareEnable?1.f:0.f;values[7]=d.fMainFlareSize;break;\n        default:return false;\n    }\n    return true;\n}\n\nbool CMapManagerAccessor::ModernApplyEnvironmentGroup(unsigned group,const float* original,const float* values)\n{\n    if(!IsMapReady()||!m_pMapAccessor||!original||!values)return false;\n    float current[12]{};\n    if(!ModernReadEnvironmentGroup(group,current))return false;\n    // Reject stale edits and invalid numbers before mutating any field.\n    for(unsigned i=0;i<12;++i)\n        if(current[i]!=original[i]||!std::isfinite(values[i]))return false;\n    auto range=[&](unsigned i,float lo,float hi){return values[i]>=lo&&values[i]<=hi;};\n    auto flag=[&](unsigned i){return values[i]==0.f||values[i]==1.f;};\n    auto color=[&](unsigned i){\n        for(unsigned j=i;j<i+4;++j)if(!range(j,0.f,1.f))return false;\n        return true;\n    };\n    auto rgba=[&](auto& c,unsigned i){c.r=values[i];c.g=values[i+1];c.b=values[i+2];c.a=values[i+3];};\n    auto& d=m_EnvironmentData;\n    switch(group){\n        case 0:{\n            const float length2=values[1]*values[1]+values[2]*values[2]+values[3]*values[3];\n            if(!flag(0)||!range(1,-1.f,1.f)||!range(2,-1.f,1.f)||!range(3,-1.f,1.f)||\n                length2<1.e-6f||!color(4)||!color(8))return false;\n            auto& light=d.DirLights[ENV_DIRLIGHT_BACKGROUND];\n            d.bDirLightsEnable[ENV_DIRLIGHT_BACKGROUND]=values[0]!=0.f;\n            if(values[1]!=current[1]||values[2]!=current[2]||values[3]!=current[3]){\n                const float inv=1.f/std::sqrt(length2);\n                light.Direction.x=values[1]*inv;light.Direction.y=values[2]*inv;light.Direction.z=values[3]*inv;\n            }\n            rgba(light.Diffuse,4);rgba(light.Ambient,8);break;\n        }\n        case 1:\n            if(!color(0)||!color(4)||!color(8))return false;\n            rgba(d.Material.Diffuse,0);rgba(d.Material.Ambient,4);rgba(d.Material.Emissive,8);break;\n        case 2:\n            if(!flag(0)||!flag(1)||!range(2,0.f,100000000.f)||!range(3,0.f,100000000.f)||\n                values[2]>=values[3]||!color(4))return false;\n            d.bFogEnable=values[0]!=0.f;d.bDensityFog=values[1]!=0.f;\n            d.m_fFogNearDistance=values[2];d.m_fFogFarDistance=values[3];rgba(d.FogColor,4);break;\n        case 3:\n            if(!flag(0)||!color(1))return false;\n            d.bFilteringEnable=values[0]!=0.f;rgba(d.FilteringColor,1);break;\n        case 4:\n            if(!range(0,0.f,1.f)||!range(1,0.f,1.f))return false;\n            d.fWindStrength=values[0];d.fWindRandom=values[1];break;\n        case 5:\n            if(!flag(0)||!color(1)||!range(5,0.f,1.f)||!flag(6)||!range(7,0.f,10.f))return false;\n            if(values[6]!=0.f&&d.strMainFlareTextureFileName.empty())return false;\n            d.bLensFlareEnable=values[0]!=0.f;rgba(d.LensFlareBrightnessColor,1);\n            d.fLensFlareMaxBrightness=values[5];d.bMainFlareEnable=values[6]!=0.f;d.fMainFlareSize=values[7];break;\n        default:return false;\n    }\n    RefreshEnvironmentData();\n    if(group==5)RefreshLensFlare();\n    // Lighting/material changes may need the render-patch buffers rebuilt.\n    // Call the render-only outdoor helper, not the manager's physics invalidation.\n    if(group<=1)m_pMapAccessor->SetTerrainModified();\n    return true;\n}\n\nvoid CMapManagerAccessor::GetEnvironmentData (const TEnvironmentData** c_ppEnvironmentData)"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "#include <vector>",
    "new": "#include <vector>\n#include <array>"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "void SetPropertyFolderResult(const std::string& folder,const std::vector<std::string>& children,const std::string& status);",
    "new": "void SetPropertyFolderResult(const std::string& folder,const std::vector<std::string>& children,const std::string& status);\ninline constexpr Command ApplyEnvironmentPreview=static_cast<Command>(0x5a07);\nstruct EnvironmentPreviewRequest {\n    unsigned group=0;\n    unsigned long long generation=0;\n    std::string mapName,environmentName;\n    std::array<float,12> original{},values{};\n};\nbool TakeEnvironmentPreviewRequest(EnvironmentPreviewRequest& request);\nvoid SetEnvironmentPreviewStatus(const char* status);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void theme(HWND hwnd) {",
    "new": "// The Environment workspace is a native ImGui panel, independent of MFC.\nbool environmentOpen=false,environmentFocus=false,environmentPending=false,environmentReload=true;\nstd::string environmentStatus;\nEnvironmentPreviewRequest pendingEnvironment;\nstd::array<EnvironmentPreviewRequest,6> environmentDrafts{};\nvoid environmentEditor(CMapManagerAccessor* map,CSceneMap* scene,bool inMap){\n    if(!environmentOpen)return;\n    if(environmentFocus){ImGui::SetNextWindowFocus();environmentFocus=false;}\n    ImGui::SetNextWindowSize(ImVec2(410,520),ImGuiCond_FirstUseEver);\n    if(ImGui::Begin(\"Environment editor\",&environmentOpen)){\n        panelRect();\n        auto* outdoor=map&&map->IsMapReady()?map->GetMapOutdoorPtr():nullptr;\n        if(!outdoor||!scene){ImGui::TextDisabled(\"Load a map to edit the environment.\");ImGui::End();return;}\n        const auto generation=map->GetCollisionOverlayGeneration();\n        const auto name=outdoor->GetName(),file=outdoor->GetEnvironmentDataName();\n        ImGui::TextWrapped(\"Environment: %s\",file.c_str());\n        ImGui::TextWrapped(\"Live preview only. Changes are not saved to the .msenv file by this panel.\");\n        const bool disabled=!inMap||scene->PlaytestPreparing()||environmentPending;\n        ImGui::BeginDisabled(disabled);\n        if(ImGui::Button(\"Reload controls from scene\"))environmentReload=true;\n        const char* labels[]={\"Background light\",\"Material\",\"Fog\",\"Color filter\",\"Wind\",\"Lens flare\"};\n        for(unsigned group=0;group<environmentDrafts.size();++group){\n            auto& d=environmentDrafts[group];\n            if(environmentReload||d.generation!=generation||d.mapName!=name||d.environmentName!=file){\n                d=EnvironmentPreviewRequest{};\n                d.group=group;d.generation=generation;d.mapName=name;d.environmentName=file;\n                if(map->ModernReadEnvironmentGroup(group,d.original.data()))d.values=d.original;\n            }\n            ImGui::PushID(static_cast<int>(group));\n            if(ImGui::CollapsingHeader(labels[group],group==0?ImGuiTreeNodeFlags_DefaultOpen:0)){\n                auto* v=d.values.data();\n                auto check=[&](const char* label,unsigned index){\n                    bool value=v[index]!=0.f;if(ImGui::Checkbox(label,&value))v[index]=value?1.f:0.f;\n                };\n                auto color=[&](const char* label,unsigned index){ImGui::ColorEdit4(label,v+index);};\n                switch(group){\n                    case 0:\n                        check(\"Enabled\",0);\n                        ImGui::DragFloat3(\"Light direction\",v+1,.01f,-1.f,1.f,\"%.3f\",ImGuiSliderFlags_AlwaysClamp);\n                        color(\"Diffuse\",4);color(\"Ambient\",8);break;\n                    case 1:color(\"Diffuse\",0);color(\"Ambient\",4);color(\"Emissive\",8);break;\n                    case 2:{\n                        check(\"Enabled\",0);check(\"Density fog\",1);\n                        float nearM=v[2]/100.f,farM=v[3]/100.f;\n                        if(ImGui::DragFloat(\"Near distance (m)\",&nearM,1.f,0.f,1000000.f,\"%.1f\",ImGuiSliderFlags_AlwaysClamp))v[2]=nearM*100.f;\n                        if(ImGui::DragFloat(\"Far distance (m)\",&farM,1.f,0.f,1000000.f,\"%.1f\",ImGuiSliderFlags_AlwaysClamp))v[3]=farM*100.f;\n                        color(\"Fog color\",4);break;\n                    }\n                    case 3:check(\"Enabled\",0);color(\"Filter RGBA\",1);ImGui::TextDisabled(\"Existing blend factors are preserved.\");break;\n                    case 4:\n                        ImGui::SliderFloat(\"Strength\",v,0.f,1.f);\n                        ImGui::SliderFloat(\"Random variation\",v+1,0.f,1.f);\n                        ImGui::TextDisabled(\"Wind random is separate from wind strength.\");break;\n                    case 5:\n                        check(\"Enabled\",0);color(\"Brightness color\",1);\n                        ImGui::SliderFloat(\"Maximum brightness\",v+5,0.f,1.f);\n                        check(\"Main flare\",6);ImGui::DragFloat(\"Main flare size\",v+7,.01f,0.f,10.f,\"%.3f\",ImGuiSliderFlags_AlwaysClamp);\n                        ImGui::TextDisabled(\"Existing flare texture is preserved.\");break;\n                }\n                std::array<float,12> current{};\n                const bool valid=map->ModernReadEnvironmentGroup(group,current.data())&&current==d.original;\n                if(!valid)ImGui::TextDisabled(\"Scene changed: reload this group.\");\n                ImGui::BeginDisabled(!valid||d.values==d.original);\n                if(ImGui::Button(\"Apply live preview\")){\n                    pendingEnvironment=d;environmentPending=true;\n                    if(!host||!::PostMessageW(host,CommandMessage,ApplyEnvironmentPreview,0)){\n                        environmentPending=false;environmentStatus=\"Could not queue environment preview.\";\n                    }\n                }\n                ImGui::EndDisabled();\n                ImGui::SameLine();\n                if(ImGui::Button(\"Reload group\")&&map->ModernReadEnvironmentGroup(group,d.original.data()))d.values=d.original;\n            }\n            ImGui::PopID();\n        }\n        environmentReload=false;\n        ImGui::EndDisabled();\n        if(!environmentStatus.empty())ImGui::TextWrapped(\"%s\",environmentStatus.c_str());\n        if(!inMap)ImGui::TextDisabled(\"Switch to Map workspace to edit.\");\n        ImGui::TextDisabled(\"Skybox, cloud textures and script save/load are separate migration stages.\");\n    }\n    ImGui::End();\n}\nvoid theme(HWND hwnd) {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool Enabled() {",
    "new": "bool TakeEnvironmentPreviewRequest(EnvironmentPreviewRequest& request){\n    if(!environmentPending)return false;\n    request=pendingEnvironment;pendingEnvironment=EnvironmentPreviewRequest{};environmentPending=false;return true;\n}\nvoid SetEnvironmentPreviewStatus(const char* status){environmentStatus=status?status:\"\";environmentReload=true;}\nbool Enabled() {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        button(\"Environment\",Environment,ready);button(\"Attributes\",Attributes,ready);",
    "new": "        ImGui::BeginDisabled(!ready||!inMap||!scene||scene->PlaytestPreparing());\n        if(ImGui::Button(\"Environment\")){environmentOpen=true;environmentFocus=true;}\n        ImGui::EndDisabled();\n        button(\"Attributes\",Attributes,ready);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    if(ImGui::Begin(\"Scene hierarchy\")) {",
    "new": "    environmentEditor(map,scene,inMap);\n    if(ImGui::Begin(\"Scene hierarchy\")) {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    folderPending=false;folderInitialized=false;pendingFolder=PropertyFolderRequest{};propertyFolder.clear();folderChildren.clear();folderStatus.clear();folderRemoveConfirmed=false;propertyFolderLeaf[0]=0;",
    "new": "    folderPending=false;folderInitialized=false;pendingFolder=PropertyFolderRequest{};propertyFolder.clear();folderChildren.clear();folderStatus.clear();folderRemoveConfirmed=false;propertyFolderLeaf[0]=0;\n    environmentOpen=false;environmentFocus=false;environmentPending=false;environmentReload=true;pendingEnvironment=EnvironmentPreviewRequest{};environmentDrafts={};environmentStatus.clear();"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case ManagePropertyFolder:{",
    "new": "        case ApplyEnvironmentPreview:{\n            EnvironmentPreviewRequest r;\n            if(!TakeEnvironmentPreviewRequest(r))return;\n            auto* outdoor=ready?map->GetMapOutdoorPtr():nullptr;\n            if(!ready||!scene||scene->PlaytestPreparing()||doc->GetActiveMode()!=ID_VIEW_MAP||!outdoor||\n                r.generation!=map->GetCollisionOverlayGeneration()||r.mapName!=outdoor->GetName()||\n                r.environmentName!=outdoor->GetEnvironmentDataName()){\n                SetEnvironmentPreviewStatus(\"Environment preview expired: map or editor state changed.\");return;\n            }\n            const bool ok=map->ModernApplyEnvironmentGroup(r.group,r.original.data(),r.values.data());\n            SetEnvironmentPreviewStatus(ok?\"Live environment updated (not saved).\":\"Preview refused: invalid values or scene changed.\");\n            return;\n        }\n        case ManagePropertyFolder:{"
  }
];
// The later object explorer replaced the whole Scene hierarchy body with
// a named Begin result. Insert the environment panel immediately before
// that Begin; never restore the older hierarchy implementation.
function patchHierarchy(source,edit){
    const legacy='    if(ImGui::Begin("Scene hierarchy")) {';
    const modern='    const bool hierarchyOpen=ImGui::Begin("Scene hierarchy");';
    const occurrences=needle=>source.split(needle).length-1;
    const countLegacy=occurrences(legacy),countModern=occurrences(modern);
    if(countLegacy+countModern!==1)throw Error('Missing or ambiguous Scene hierarchy Begin; inspect the local ModernUI.cpp');
    if(countLegacy)return patchText(source,edit);
    return patchText(source,{...edit,old:modern,new:'    environmentEditor(map,scene,inMap);\n'+modern});
}
function patchFiles(sources){
    const result={...sources};
    for(const e of edits){
        if(typeof result[e.path]!=='string')throw Error('Missing input '+e.path);
        result[e.path]=e.path==='ModernUI/ModernUI.cpp'&&e.old==='    if(ImGui::Begin("Scene hierarchy")) {'?
            patchHierarchy(result[e.path],e):patchText(result[e.path],e);
    }
    return result;
}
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
        throw Error('Usage: node tools/install-imgui-environment-preview.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-environment-preview-backup-'))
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
    if(!sources['ModernUI/ModernUI.cpp'].includes('propertyFolderPanel(inMap&&scene')||
        !sources['MainFrm.cpp'].includes('case ManagePropertyFolder:'))
        throw Error('Install W9 ImGui property folders and previous stages first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui environment preview already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-environment-preview-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui environment preview installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
